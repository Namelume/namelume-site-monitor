import { describe, expect, it } from 'vitest';
import { checkDns } from '../src/engine/dns.ts';
import type { Script } from './fakeNetwork.ts';
import { failWith, fakeNetwork } from './fakeNetwork.ts';

const site = { domain: 'example.com', host: 'example.com', registeredDomain: 'example.com' };
const check = (changes: Partial<Script>, host = 'example.com') =>
  checkDns({ ...site, host }, fakeNetwork(changes).network);

describe('DNS', () => {
  it('lists addresses and nameservers', async () => {
    expect(await check({})).toMatchObject({
      status: 'green',
      addresses: ['192.0.2.1'],
      nameservers: ['ns1.example.net'],
    });
  });

  it('accepts a domain that has only an IPv6 address', async () => {
    const result = await check({ v4: {}, v6: { 'example.com': ['2001:db8::1'] } });
    expect(result.status).toBe('green');
  });

  it('is red when there is no address', async () => {
    const result = await check({ v4: {} });
    expect(result.status).toBe('red');
    expect(result.reason).toContain('No address found');
  });

  it('also checks www when the user typed it', async () => {
    const result = await check({}, 'www.example.com');
    expect(result.status).toBe('red');
    expect(result.reason).toContain('www.example.com');
  });

  it('uses the Windows lookup when the direct one gets no answer', async () => {
    // Seen on the second real run: the site opened, but the direct lookup timed out.
    const result = await check({
      v4: { 'example.com': failWith('ETIMEOUT') },
      system: { 'example.com': ['192.0.2.7'] },
    });
    expect(result).toMatchObject({ status: 'green', addresses: ['192.0.2.7'] });
  });

  it('is grey, not red, when the lookup itself fails', async () => {
    const result = await check({ v4: { 'example.com': failWith('ETIMEOUT') } });
    expect(result.status).toBe('grey');
    expect(result.reason).toContain('timed out');
  });
});
