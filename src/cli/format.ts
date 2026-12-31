import type { SiteResult, Status } from '../engine/types.ts';

const WORDS: Record<Status, string> = {
  red: 'RED (act now)',
  yellow: 'YELLOW (act soon)',
  green: 'GREEN (all fine)',
  grey: 'GREY (could not check)',
};

const MAX_NAMES = 5;

const date = (value: Date) =>
  value.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

const days = (n: number) => (Math.abs(n) === 1 ? `${n} day` : `${n} days`);

function some(items: string[]): string {
  const extra = items.length - MAX_NAMES;
  const shown = items.slice(0, MAX_NAMES).join(', ');
  return extra > 0 ? `${shown} and ${extra} more` : shown;
}

/** Prints one site's results in plain words. */
export function formatResult(result: SiteResult): string {
  const { site, domainExpiry: expiry, ssl, dns, web } = result;
  const lines: string[] = [];
  const section = (title: string, status: Status, reason: string) =>
    lines.push('', `  ${title}: ${WORDS[status]}`, `    ${reason}`);
  const detail = (name: string, value: string | undefined) => {
    if (value) lines.push(`    ${name}: ${value}`);
  };
  const end = (at: Date | undefined, left: number | undefined) =>
    at && left !== undefined ? `${date(at)} (days left: ${days(left)})` : undefined;

  lines.push(`${site.host}: ${WORDS[result.status]}`);

  section('Domain expiry', expiry.status, expiry.reason);
  if (expiry.registeredDomain !== site.domain) detail('Registered name', expiry.registeredDomain);
  detail('Ends on', end(expiry.expiresAt, expiry.daysLeft));
  detail('Registered on', expiry.createdAt && date(expiry.createdAt));
  detail('Registrar', expiry.registrar);

  section('SSL certificate', ssl.status, ssl.reason);
  detail('Ends on', end(ssl.expiresAt, ssl.daysLeft));
  detail('Issued by', ssl.issuer);
  detail('Covers', ssl.coveredNames && some(ssl.coveredNames));

  section('DNS', dns.status, dns.reason);
  detail('Addresses', some(dns.addresses));
  detail('Nameservers', some(dns.nameservers));

  section('Up / down', web.status, web.reason);
  detail('Answer code', web.statusCode?.toString());
  detail(
    'Response time',
    web.responseTimeMs === undefined
      ? undefined
      : `${(web.responseTimeMs / 1000).toFixed(2)} seconds`,
  );
  detail('Opened address', web.finalUrl);

  // Text from other servers could contain hidden control characters. Remove them.
  // eslint-disable-next-line no-control-regex
  return lines.map((line) => line.replace(/[\u0000-\u001f\u007f-\u009f]/g, '')).join('\n');
}
