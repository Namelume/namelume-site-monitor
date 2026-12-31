import { describe, expect, it } from 'vitest';
import { certificateCovers, checkSsl } from '../src/engine/ssl.ts';
import { failWith, fakeNetwork, inDays } from './fakeNetwork.ts';

const certificate = (changes: object = {}) => ({
  validTo: inDays(60),
  issuer: 'Test Issuer',
  names: ['example.com'],
  trusted: true,
  ...changes,
});
const check = (answer: ReturnType<typeof certificate> | Error, host = 'example.com') =>
  checkSsl(host, fakeNetwork({ certificate: answer }).network);

describe('SSL certificate', () => {
  it('is green when fine', async () => {
    expect(await check(certificate())).toMatchObject({ status: 'green', daysLeft: 60 });
  });

  it('is red when it ends in 5 days', async () => {
    const result = await check(certificate({ validTo: inDays(5) }));
    expect(result).toMatchObject({ status: 'red', daysLeft: 5 });
    expect(result.reason).toContain('in 5 days');
  });

  it('is red when it does not match the domain', async () => {
    const result = await check(certificate({ names: ['other.com'] }));
    expect(result).toMatchObject({ status: 'red', matchesDomain: false });
  });

  it('is yellow when the issuer is not trusted', async () => {
    expect((await check(certificate({ trusted: false }))).status).toBe('yellow');
  });

  it.each([
    ['ECONNREFUSED', 'refused'],
    ['ETIMEDOUT', 'timed out'],
    ['EPROTO', 'secure (https)'],
  ])('is grey with a plain reason on %s', async (code, words) => {
    const result = await check(failWith(code));
    expect(result.status).toBe('grey');
    expect(result.reason).toContain(words);
  });

  it('understands wildcard names', () => {
    expect(certificateCovers(['*.example.com'], 'www.example.com')).toBe(true);
    expect(certificateCovers(['*.example.com'], 'example.com')).toBe(false);
    expect(certificateCovers(['*.example.com'], 'a.b.example.com')).toBe(false);
    expect(certificateCovers(['*.example.com'], 'www.badexample.com')).toBe(false);
  });
});
