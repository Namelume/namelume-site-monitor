import { describe, expect, it } from 'vitest';
import { formatResult } from '../src/cli/format.ts';
import { checkSite } from '../src/engine/checkSite.ts';
import type { Script } from './fakeNetwork.ts';
import { directoryFor, failWith, fakeNetwork, rdapReply } from './fakeNetwork.ts';

const site = { domain: 'example.com', host: 'example.com', registeredDomain: 'example.com' };
function run(changes: Partial<Script> = {}) {
  const { network } = fakeNetwork(changes);
  return checkSite(site, network, directoryFor(network));
}

describe('all four checks together', () => {
  it('is green when everything is fine', async () => {
    const result = await run();
    expect(result.status).toBe('green');
    expect(formatResult(result)).toContain('example.com: GREEN (all fine)');
  });

  it('is grey when one check could not be done', async () => {
    const url = 'https://rdap.verisign.com/com/v1/domain/example.com';
    expect((await run({ json: { [url]: rdapReply(undefined) } })).status).toBe('grey');
  });

  it('is red when the site is down', async () => {
    const down = failWith('ECONNREFUSED');
    const pages = { 'https://example.com/': down, 'http://example.com/': down };
    expect((await run({ pages })).status).toBe('red');
  });

  it('is grey, not red, when this computer could not look up the site', async () => {
    // Seen on the first real run: the lookup failed for a moment and the site was called "down".
    const result = await run({
      v4: { 'example.com': failWith('ETIMEOUT') },
      pages: {},
      certificate: failWith('ENOTFOUND'),
    });
    expect(result.dns.status).toBe('grey');
    expect(result.web).toMatchObject({ status: 'grey' });
    expect(result.web.up).toBeUndefined();
    expect(result.status).toBe('grey');
  });

  it('removes hidden control characters from printed text', async () => {
    const result = await run({ ns: { 'example.com': ['bad\u001b[31m.example'] } });
    expect(formatResult(result)).not.toContain('\u001b');
  });
});
