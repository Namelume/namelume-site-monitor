import { describe, expect, it } from 'vitest';
import { checkWeb } from '../src/engine/web.ts';
import type { Script } from './fakeNetwork.ts';
import { failWith, fakeNetwork } from './fakeNetwork.ts';

const HTTPS = 'https://example.com/';
const HTTP = 'http://example.com/';

async function run(pages: Script['pages'], more: Partial<Script> = {}) {
  const fake = fakeNetwork({ pages, ...more });
  return { result: await checkWeb('example.com', fake.network), calls: fake.calls };
}

describe('up / down', () => {
  it('is up when the page opens', async () => {
    const { result, calls } = await run({ [HTTPS]: { status: 200 } });
    expect(result).toMatchObject({ status: 'green', up: true, statusCode: 200 });
    expect(calls).toEqual([HTTPS]);
  });

  it('follows redirects, including short ones', async () => {
    const { result } = await run({
      [HTTPS]: { status: 301, location: '/home' },
      'https://example.com/home': { status: 200 },
    });
    expect(result).toMatchObject({ up: true, finalUrl: 'https://example.com/home' });
  });

  it('follows 5 redirects but not 6', async () => {
    const chain = (length: number) => {
      const pages: Script['pages'] = { [HTTPS]: { status: 302, location: '/1' } };
      for (let i = 1; i < length; i++) {
        pages[`${HTTPS}${i}`] = { status: 302, location: `/${i + 1}` };
      }
      pages[`${HTTPS}${length}`] = { status: 200 };
      return pages;
    };
    expect((await run(chain(5))).result.up).toBe(true);
    expect((await run(chain(6))).result.up).toBe(false);
  });

  it('is down on a redirect loop', async () => {
    const { result } = await run({ [HTTPS]: { status: 302, location: HTTPS } });
    expect(result.status).toBe('red');
    expect(result.reason).toContain('keeps sending visitors');
  });

  it('tries http when https cannot connect', async () => {
    const { result, calls } = await run({
      [HTTPS]: failWith('ECONNREFUSED'),
      [HTTP]: { status: 200 },
    });
    expect(result.up).toBe(true);
    expect(calls).toEqual([HTTPS, HTTP]);
  });

  it('is down when nothing answers', async () => {
    const refused = failWith('ECONNREFUSED');
    const { result } = await run({ [HTTPS]: refused, [HTTP]: refused });
    expect(result).toMatchObject({ status: 'red', up: false });
  });

  it('is down on a timeout, with a plain reason', async () => {
    const slow = failWith('ETIMEDOUT');
    const { result } = await run({ [HTTPS]: slow, [HTTP]: slow });
    expect(result.status).toBe('red');
    expect(result.reason).toContain('15 seconds');
  });

  it('checks again before saying a site is down', async () => {
    const { network } = fakeNetwork();
    let tries = 0;
    network.getPage = () =>
      ++tries <= 2 ? Promise.reject(failWith('ENOTFOUND')) : Promise.resolve({ status: 200 });
    expect((await checkWeb('example.com', network)).up).toBe(true);
    expect(tries).toBe(3);
  });

  it.each([401, 403, 429])('is grey when the site blocks our check (code %i)', async (status) => {
    const { result } = await run({ [HTTPS]: { status } });
    expect(result).toMatchObject({ status: 'grey', statusCode: status });
    expect(result.up).toBeUndefined();
  });

  it.each([404, 500])('is down on code %i', async (status) => {
    const { result } = await run({ [HTTPS]: { status } });
    expect(result).toMatchObject({ status: 'red', up: false, statusCode: status });
  });

  it('is grey, not red, when this computer is offline', async () => {
    const { result } = await run({}, { v4: { 'data.iana.org': failWith('ECONNREFUSED') } });
    expect(result.status).toBe('grey');
    expect(result.reason).toContain('offline');
  });
});
