import { domainToASCII } from 'node:url';
import { parse } from 'tldts';
import type { Site } from './types.ts';

export type ParseResult = { ok: true; site: Site } | { ok: false; reason: string };

const LABEL = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;

const fail = (reason: string): ParseResult => ({ ok: false, reason });

/** Cleans what the user typed (a domain or a web address) and checks that it is a real domain name. */
export function parseSite(input: string): ParseResult {
  let text = input.trim();
  if (text === '') return fail('Nothing was typed.');
  if (text.length > 2048) return fail('This is too long to be a web address.');

  const scheme = /^([a-z][a-z0-9+.-]*):\/\//i.exec(text);
  if (scheme) {
    if (!/^https?$/i.test(scheme[1] ?? '')) return fail('Only http and https addresses work here.');
    text = text.slice(scheme[0].length);
  }

  const rawHost = text.split(/[/?#]/, 1)[0] ?? '';
  if (rawHost.includes('@')) return fail('This looks like an email address, not a website.');
  if (rawHost.includes(':'))
    return fail('Addresses with a port number (like :8080) are not supported.');
  if (/[\s%\\_]/.test(rawHost)) return fail('This contains characters a domain name cannot have.');

  // Turns names in other scripts (for example Tamil) into the form the internet uses (punycode).
  const ascii = domainToASCII(rawHost).toLowerCase().replace(/\.$/, '');
  if (ascii === '') return fail('This is not a valid domain name.');
  if (ascii.length > 253) return fail('This is too long to be a domain name.');

  const labels = ascii.split('.');
  if (labels.length < 2) return fail('A domain needs an ending, for example example.com.');
  if (!labels.every((label) => LABEL.test(label))) return fail('This is not a valid domain name.');

  const info = parse(ascii);
  if (info.isIp || /^\d+$/.test(labels.at(-1) ?? '')) {
    return fail('This is a number address (IP address), not a domain name.');
  }
  if (!info.domain) return fail('This is only a domain ending, not a full domain name.');

  // Drop "www." from the stored name, unless "www" is itself the registered name (www.com).
  const typedWww = ascii.startsWith('www.') && ascii !== info.domain;
  return {
    ok: true,
    site: {
      domain: typedWww ? ascii.slice(4) : ascii,
      host: ascii,
      registeredDomain: info.domain,
    },
  };
}
