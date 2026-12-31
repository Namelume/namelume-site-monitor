import { describe, expect, it } from 'vitest';
import { parseSite } from '../src/engine/domain.ts';

describe('cleaning what the user typed', () => {
  it.each([
    ['example.com', 'example.com', 'example.com', 'example.com'],
    ['  EXAMPLE.com. ', 'example.com', 'example.com', 'example.com'],
    ['www.example.com', 'example.com', 'www.example.com', 'example.com'],
    ['https://example.com/page?a=b#c', 'example.com', 'example.com', 'example.com'],
    ['https://www.example.co.in/x', 'example.co.in', 'www.example.co.in', 'example.co.in'],
    ['shop.example.co.in', 'shop.example.co.in', 'shop.example.co.in', 'example.co.in'],
    ['www.com', 'www.com', 'www.com', 'www.com'],
    ['münchen.de', 'xn--mnchen-3ya.de', 'xn--mnchen-3ya.de', 'xn--mnchen-3ya.de'],
  ])('accepts %s', (input, domain, host, registeredDomain) => {
    expect(parseSite(input)).toEqual({ ok: true, site: { domain, host, registeredDomain } });
  });

  it.each([
    '',
    'example',
    'co.in',
    'exa mple.com',
    'info@example.com',
    'example.com:8080',
    'ftp://example.com',
    '192.168.1.1',
    '[::1]',
    '-bad.com',
    'bad-.com',
    'a..com',
    'exam_ple.com',
    '%65xample.com',
    'example.com;calc',
    '$(whoami).com',
    `${'a'.repeat(64)}.com`,
    `${'a.'.repeat(130)}com`,
  ])('refuses %j with a reason', (input) => {
    const result = parseSite(input);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).not.toBe('');
  });
});
