/** Red = act now, yellow = act soon, green = fine, grey = could not check. */
export type Status = 'red' | 'yellow' | 'green' | 'grey';

/** One website, as cleaned by `parseSite`. */
export interface Site {
  /** The clean name that is stored and shown, for example `example.com`. */
  domain: string;
  /** The name used for the up/down and SSL checks. Has `www.` only if the user typed it. */
  host: string;
  /** The name that is registered and renewed, for example `example.com` for `shop.example.com`. */
  registeredDomain: string;
}

interface CheckBase {
  status: Status;
  /** Why the check has this status, in plain English. */
  reason: string;
}

export interface DomainExpiryResult extends CheckBase {
  registeredDomain: string;
  expiresAt?: Date;
  createdAt?: Date;
  daysLeft?: number;
  registrar?: string;
  /** The registry says the domain was not renewed and is about to be deleted. */
  lapsed?: boolean;
  /** The registry recently added time by itself, perhaps before anyone paid. */
  autoRenewed?: boolean;
}

export interface SslResult extends CheckBase {
  expiresAt?: Date;
  daysLeft?: number;
  issuer?: string;
  coveredNames?: string[];
  matchesDomain?: boolean;
  trusted?: boolean;
}

export interface DnsResult extends CheckBase {
  addresses: string[];
  nameservers: string[];
}

export interface WebResult extends CheckBase {
  up?: boolean;
  statusCode?: number;
  responseTimeMs?: number;
  finalUrl?: string;
}

export interface SiteResult {
  site: Site;
  status: Status;
  checkedAt: Date;
  domainExpiry: DomainExpiryResult;
  ssl: SslResult;
  dns: DnsResult;
  web: WebResult;
}

export interface CertificateInfo {
  validTo: Date;
  issuer: string;
  names: string[];
  trusted: boolean;
}

export interface JsonReply {
  status: number;
  retryAfter?: string;
  json: unknown;
}

export interface PageReply {
  status: number;
  location?: string;
}

/**
 * Everything the engine needs from the outside world.
 * Tests replace this with a pretend version, so they never use the internet.
 */
export interface Network {
  getJson(url: string, timeoutMs: number): Promise<JsonReply>;
  /** Asks for a page and returns its first answer. Does not follow redirects or read the page. */
  getPage(url: string, timeoutMs: number): Promise<PageReply>;
  readCertificate(host: string, timeoutMs: number): Promise<CertificateInfo>;
  resolve4(name: string, timeoutMs: number): Promise<string[]>;
  resolve6(name: string, timeoutMs: number): Promise<string[]>;
  /** Asks the operating system (Windows) for addresses, the way a browser does. */
  systemLookup(name: string, family: 4 | 6, timeoutMs: number): Promise<string[]>;
  resolveNs(name: string, timeoutMs: number): Promise<string[]>;
  now(): Date;
  sleep(ms: number): Promise<void>;
}
