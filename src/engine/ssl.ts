import { errorCode, plainError } from './errors.ts';
import { tryTwice } from './retry.ts';
import { daysBetween, describeEnd, statusForDaysLeft } from './status.ts';
import type { CertificateInfo, Network, SslResult } from './types.ts';

const TIMEOUT_MS = 15_000;

/** True when one of the certificate's names covers the host. `*.example.com` covers one level only. */
export function certificateCovers(names: string[], host: string): boolean {
  const wanted = host.toLowerCase();
  return names.some((raw) => {
    const name = raw.toLowerCase();
    if (name === wanted) return true;
    return name.startsWith('*.') && wanted.slice(wanted.indexOf('.')) === name.slice(1);
  });
}

export async function checkSsl(host: string, network: Network): Promise<SslResult> {
  let certificate: CertificateInfo;
  try {
    certificate = await tryTwice(network, () => network.readCertificate(host, TIMEOUT_MS));
  } catch (error) {
    const hint =
      errorCode(error) === 'ECONNREFUSED' ? ' The site probably does not offer https at all.' : '';
    return {
      status: 'grey',
      reason: `Could not read the SSL certificate, because ${plainError(error)}.${hint}`,
    };
  }

  const { validTo, issuer, names, trusted } = certificate;
  return judgeSsl(
    { expiresAt: validTo, issuer, coveredNames: names, trusted },
    host,
    network.now(),
  );
}

type SslFacts = Omit<
  SslResult,
  'status' | 'reason' | 'daysLeft' | 'matchesDomain' | 'expiresAt'
> & {
  expiresAt: Date;
};

/** Turns the certificate's facts into a colour, a number of days and a reason. */
export function judgeSsl(facts: SslFacts, host: string, now: Date): SslResult {
  const daysLeft = daysBetween(now, facts.expiresAt);
  const matchesDomain = certificateCovers(facts.coveredNames ?? [], host);
  const base = { ...facts, daysLeft, matchesDomain };
  const ending = `The certificate ${describeEnd(facts.expiresAt, now, 'ends', 'ended')}.`;

  if (!matchesDomain) {
    return {
      ...base,
      status: 'red',
      reason: `The certificate does not match this domain (${host}). Visitors will see a security warning. ${ending}`,
    };
  }
  const status = statusForDaysLeft(daysLeft);
  if (!facts.trusted && status !== 'red') {
    return {
      ...base,
      status: 'yellow',
      reason: `This computer could not confirm who issued the certificate. Visitors may see a security warning. ${ending}`,
    };
  }
  return { ...base, status, reason: ending };
}
