import type { CachedList, ListCache } from '../src/engine/bootstrap.ts';
import { BOOTSTRAP_URL, RegistryDirectory } from '../src/engine/bootstrap.ts';
import type { CertificateInfo, JsonReply, Network, PageReply } from '../src/engine/types.ts';

export const NOW = new Date(2026, 11, 29, 12, 0, 0);

export const inDays = (days: number) =>
  new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() + days, 18, 0, 0);

export const failWith = (code: string) => Object.assign(new Error(code), { code });

export const BOOTSTRAP = {
  version: '1.0',
  services: [
    [['com'], ['https://rdap.verisign.com/com/v1/']],
    [['in'], ['https://rdap.nixiregistry.in/rdap/']],
  ],
};

export const rdapReply = (expires: Date | undefined, extra: object = {}): JsonReply => ({
  status: 200,
  json: {
    objectClassName: 'domain',
    events: [
      { eventAction: 'registration', eventDate: '2020-01-15T10:00:00Z' },
      ...(expires ? [{ eventAction: 'expiration', eventDate: expires.toISOString() }] : []),
    ],
    entities: [
      {
        roles: ['registrar'],
        vcardArray: [
          'vcard',
          [
            ['version', {}, 'text', '4.0'],
            ['fn', {}, 'text', 'Test Registrar'],
          ],
        ],
      },
      {
        roles: ['registrant'],
        vcardArray: ['vcard', [['fn', {}, 'text', 'Private Person']]],
      },
    ],
    ...extra,
  },
});

type Answer<T> = T | Error;

export interface Script {
  /** Replies per address. A list is used up one by one. */
  json: Record<string, Answer<JsonReply> | Answer<JsonReply>[]>;
  pages: Record<string, Answer<PageReply>>;
  certificate: Answer<CertificateInfo>;
  v4: Record<string, Answer<string[]>>;
  v6: Record<string, Answer<string[]>>;
  ns: Record<string, Answer<string[]>>;
  system: Record<string, Answer<string[]>>;
}

/** A pretend internet where example.com is healthy. Tests change only what they need. */
export function fakeNetwork(changes: Partial<Script> = {}) {
  const script: Script = {
    json: {
      'https://rdap.verisign.com/com/v1/domain/example.com': rdapReply(inDays(200)),
    },
    pages: { 'https://example.com/': { status: 200 } },
    certificate: {
      validTo: inDays(60),
      issuer: 'Test Issuer',
      names: ['example.com', 'www.example.com'],
      trusted: true,
    },
    v4: { 'example.com': ['192.0.2.1'] },
    v6: {},
    ns: { 'example.com': ['ns1.example.net'] },
    system: {},
    ...changes,
  };
  const calls: string[] = [];
  const sleeps: number[] = [];
  const give = <T>(answer: Answer<T> | undefined): Promise<T> => {
    if (answer === undefined) return Promise.reject(failWith('ENOTFOUND'));
    return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
  };
  const network: Network = {
    getJson(url) {
      calls.push(url);
      const planned = script.json[url];
      if (Array.isArray(planned)) return give(planned.shift());
      if (planned === undefined && url === BOOTSTRAP_URL) {
        return give<JsonReply>({ status: 200, json: BOOTSTRAP });
      }
      return give(planned);
    },
    getPage(url) {
      calls.push(url);
      return give(script.pages[url]);
    },
    readCertificate: () => give(script.certificate),
    resolve4: (name) =>
      give(script.v4[name] ?? (name === 'data.iana.org' ? ['192.0.2.9'] : undefined)),
    resolve6: (name) => give(script.v6[name]),
    systemLookup: (name) => give(script.system[name]),
    resolveNs: (name) => give(script.ns[name]),
    now: () => NOW,
    sleep(ms) {
      sleeps.push(ms);
      return Promise.resolve();
    },
  };
  return { network, calls, sleeps };
}

export function memoryCache(saved?: CachedList) {
  const cache: ListCache & { saved: CachedList | undefined } = {
    saved,
    read: () => Promise.resolve(cache.saved),
    write(list) {
      cache.saved = list;
      return Promise.resolve();
    },
  };
  return cache;
}

export const directoryFor = (network: Network) => new RegistryDirectory(network, memoryCache());
