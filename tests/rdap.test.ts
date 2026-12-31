import { describe, expect, it } from 'vitest';
import { BOOTSTRAP_URL, RegistryDirectory } from '../src/engine/bootstrap.ts';
import { checkDomainExpiry, NO_EXPIRY_REASON } from '../src/engine/rdap.ts';
import type { Script } from './fakeNetwork.ts';
import {
  directoryFor,
  failWith,
  fakeNetwork,
  inDays,
  memoryCache,
  NOW,
  rdapReply,
} from './fakeNetwork.ts';

const COM = 'https://rdap.verisign.com/com/v1/domain/example.com';

async function run(domain: string, json: Script['json']) {
  const fake = fakeNetwork({ json });
  const result = await checkDomainExpiry(domain, fake.network, directoryFor(fake.network));
  return { result, ...fake };
}

describe('domain expiry', () => {
  it('reads the dates and registrar, but no personal details', async () => {
    const { result } = await run('example.com', { [COM]: rdapReply(inDays(200)) });
    expect(result).toMatchObject({ status: 'green', daysLeft: 200, registrar: 'Test Registrar' });
    expect(result.createdAt?.toISOString()).toBe('2020-01-15T10:00:00.000Z');
    expect(JSON.stringify(result)).not.toContain('Private Person');
  });

  it('is yellow at 30 days and red at 7 days', async () => {
    const soon = await run('example.com', { [COM]: rdapReply(inDays(30)) });
    const now = await run('example.com', { [COM]: rdapReply(inDays(7)) });
    expect(soon.result.status).toBe('yellow');
    expect(now.result.status).toBe('red');
  });

  it('is red for an expired domain', async () => {
    const { result } = await run('example.com', { [COM]: rdapReply(inDays(-3)) });
    expect(result).toMatchObject({ status: 'red', daysLeft: -3 });
    expect(result.reason).toContain('ended 3 days ago');
  });

  it('is grey when the registry gives no expiry date', async () => {
    const { result } = await run('example.com', { [COM]: rdapReply(undefined) });
    expect(result).toMatchObject({ status: 'grey', reason: NO_EXPIRY_REASON });
  });

  it('is grey when the expiry date makes no sense', async () => {
    const { result } = await run('example.com', {
      [COM]: {
        status: 200,
        json: { events: [{ eventAction: 'expiration', eventDate: 'soon' }] },
      },
    });
    expect(result.status).toBe('grey');
  });

  it('is grey when the ending has no public server', async () => {
    const { result } = await run('example.zz', {});
    expect(result).toMatchObject({ status: 'grey', reason: NO_EXPIRY_REASON });
  });

  it('asks the .in registry about .co.in domains', async () => {
    const url = 'https://rdap.nixiregistry.in/rdap/domain/example.co.in';
    const { result, calls } = await run('example.co.in', { [url]: rdapReply(inDays(90)) });
    expect(calls).toEqual([BOOTSTRAP_URL, url]);
    expect(result.status).toBe('green');
  });

  it.each([
    ['io', 'https://rdap.identitydigital.services/rdap/domain/example.io'],
    ['co', 'https://rdap.registry.co/co/domain/example.co'],
  ])('uses the backup list for .%s', async (ending, url) => {
    const { result } = await run(`example.${ending}`, { [url]: rdapReply(inDays(90)) });
    expect(result.status).toBe('green');
  });

  it('warns when the registry added a year by itself', async () => {
    const { result } = await run('example.com', {
      [COM]: rdapReply(inDays(360), { status: ['auto renew period'] }),
    });
    expect(result.reason).toContain('Confirm with your domain provider');
  });

  it('is red when the domain has lapsed, even if the date is in the future', async () => {
    const { result } = await run('example.com', {
      [COM]: rdapReply(inDays(360), { status: ['redemption period'] }),
    });
    expect(result.status).toBe('red');
  });

  it('waits and tries once more when the registry is busy', async () => {
    const busy = { status: 429, retryAfter: '3', json: null };
    const ok = await run('example.com', { [COM]: [busy, rdapReply(inDays(90))] });
    expect(ok.result.status).toBe('green');
    expect(ok.sleeps).toEqual([3000]);

    const stillBusy = await run('example.com', { [COM]: [busy, busy] });
    expect(stillBusy.result.status).toBe('grey');
    expect(stillBusy.result.reason).toContain('busy');
  });

  it('tries again when the registry does not answer the first time', async () => {
    const { result } = await run('example.com', {
      [COM]: [failWith('ETIMEDOUT'), rdapReply(inDays(90))],
    });
    expect(result.status).toBe('green');
  });

  it.each([
    ['not found', { status: 404, json: {} }, 'no record'],
    ['server error', { status: 500, json: null }, 'usable answer'],
    ['reply that is not JSON', { status: 200, json: null }, 'usable answer'],
    ['timeout', failWith('ETIMEDOUT'), 'timed out'],
  ])('is grey on %s', async (_name, answer, words) => {
    const { result } = await run('example.com', { [COM]: answer });
    expect(result.status).toBe('grey');
    expect(result.reason).toContain(words);
  });
});

describe("IANA's list", () => {
  const day = 24 * 60 * 60 * 1000;
  const saved = (ageDays: number) => ({
    savedAt: NOW.getTime() - ageDays * day,
    servers: { com: 'https://saved.example/' },
  });

  it('is reused for 7 days, then downloaded again', async () => {
    const recent = fakeNetwork();
    const fresh = new RegistryDirectory(recent.network, memoryCache(saved(6)));
    expect(await fresh.serverFor('example.com')).toBe('https://saved.example/');
    expect(recent.calls).toEqual([]);

    const old = fakeNetwork();
    const stale = new RegistryDirectory(old.network, memoryCache(saved(8)));
    expect(await stale.serverFor('example.com')).toBe('https://rdap.verisign.com/com/v1/');
  });

  it('falls back to an old copy when the download fails', async () => {
    const { network } = fakeNetwork({ json: { [BOOTSTRAP_URL]: failWith('ETIMEDOUT') } });
    const directory = new RegistryDirectory(network, memoryCache(saved(8)));
    expect(await directory.serverFor('example.com')).toBe('https://saved.example/');
  });

  it('is downloaded once when many sites are checked together', async () => {
    const { network, calls } = fakeNetwork();
    const directory = directoryFor(network);
    await Promise.all(['a.com', 'b.com', 'c.in'].map((d) => directory.serverFor(d)));
    expect(calls).toEqual([BOOTSTRAP_URL]);
  });

  it('can recover after a failed download', async () => {
    const { network } = fakeNetwork({
      json: {
        [BOOTSTRAP_URL]: [
          failWith('ETIMEDOUT'),
          { status: 200, json: { services: [[['com'], ['https://x.example']]] } },
        ],
      },
    });
    const directory = directoryFor(network);
    await expect(directory.serverFor('a.com')).rejects.toThrow();
    expect(await directory.serverFor('a.com')).toBe('https://x.example/');
  });
});
