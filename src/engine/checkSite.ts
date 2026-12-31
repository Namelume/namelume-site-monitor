import type { RegistryDirectory } from './bootstrap.ts';
import { checkDns } from './dns.ts';
import { checkDomainExpiry, judgeExpiry } from './rdap.ts';
import { checkSsl, judgeSsl } from './ssl.ts';
import { worstStatus } from './status.ts';
import type { DnsResult, Network, Site, SiteResult, WebResult } from './types.ts';
import { checkWeb } from './web.ts';

/**
 * When this computer could not look up the site's address, a page that does not open proves
 * nothing about the site itself. Say "could not check" instead of blaming the site.
 */
function doubtWeb(web: WebResult, dns: DnsResult): WebResult {
  if (web.status !== 'red' || web.statusCode !== undefined || dns.status !== 'grey') return web;
  return {
    status: 'grey',
    reason:
      'Could not check, because this computer could not look up the address of the site. Try again in a few minutes.',
  };
}

/** Runs the four checks for one site. */
export async function checkSite(
  site: Site,
  network: Network,
  directory: RegistryDirectory,
): Promise<SiteResult> {
  const [domainExpiry, ssl, dns, webResult] = await Promise.all([
    checkDomainExpiry(site.registeredDomain, network, directory),
    checkSsl(site.host, network),
    checkDns(site, network),
    checkWeb(site.host, network),
  ]);
  const web = doubtWeb(webResult, dns);
  return {
    site,
    status: worstStatus([domainExpiry.status, ssl.status, dns.status, web.status]),
    checkedAt: network.now(),
    domainExpiry,
    ssl,
    dns,
    web,
  };
}

/** Works out "days left" and the colours again for today, using the dates from the last check. */
export function refreshResult(result: SiteResult, now: Date): SiteResult {
  const { site, dns, web } = result;
  const domainExpiry = result.domainExpiry.expiresAt
    ? judgeExpiry(result.domainExpiry, now)
    : result.domainExpiry;
  const ssl = result.ssl.expiresAt
    ? judgeSsl({ ...result.ssl, expiresAt: result.ssl.expiresAt }, site.host, now)
    : result.ssl;
  return {
    ...result,
    domainExpiry,
    ssl,
    status: worstStatus([domainExpiry.status, ssl.status, dns.status, web.status]),
  };
}
