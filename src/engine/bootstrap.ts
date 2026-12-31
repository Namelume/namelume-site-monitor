import type { Network } from './types.ts';

export const BOOTSTRAP_URL = 'https://data.iana.org/rdap/dns.json';
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Registries that run a public RDAP server but are missing from the official IANA list
 * (checked December 2026). The official list is always used first.
 */
const EXTRA_SERVERS: Record<string, string> = {
  io: 'https://rdap.identitydigital.services/rdap/',
  co: 'https://rdap.registry.co/co/',
};

export interface CachedList {
  savedAt: number;
  servers: Record<string, string>;
}

export interface ListCache {
  read(): Promise<CachedList | undefined>;
  write(list: CachedList): Promise<void>;
}

/** Reads IANA's file into a simple "ending -> server address" list. */
export function parseBootstrap(json: unknown): Record<string, string> {
  const servers: Record<string, string> = {};
  const services = (json as { services?: unknown } | null)?.services;
  if (!Array.isArray(services)) throw new Error('Unexpected IANA file');
  for (const service of services as unknown[]) {
    if (!Array.isArray(service)) continue;
    const [endings, urls] = service as unknown[];
    if (!Array.isArray(endings) || !Array.isArray(urls)) continue;
    const texts = urls.filter((u): u is string => typeof u === 'string');
    const url = texts.find((u) => u.startsWith('https://')) ?? texts[0];
    if (!url) continue;
    for (const ending of endings as unknown[]) {
      if (typeof ending === 'string') {
        servers[ending.toLowerCase()] = url.endsWith('/') ? url : `${url}/`;
      }
    }
  }
  if (Object.keys(servers).length === 0) throw new Error('Empty IANA file');
  return servers;
}

/** Finds the registry server for a domain, keeping IANA's list for 7 days. */
export class RegistryDirectory {
  readonly #network: Network;
  readonly #cache: ListCache;
  #loading: Promise<CachedList> | undefined;

  constructor(network: Network, cache: ListCache) {
    this.#network = network;
    this.#cache = cache;
  }

  /** Returns the server address, or undefined when the registry has no public server. */
  async serverFor(domain: string): Promise<string | undefined> {
    const labels = domain.split('.');
    let servers: Record<string, string> = {};
    let listError: Error | undefined;
    try {
      servers = (await this.#list()).servers;
    } catch (error) {
      listError = error instanceof Error ? error : new Error(String(error));
    }
    // Try the longest ending first: co.in, then in.
    for (const list of [servers, EXTRA_SERVERS]) {
      for (let i = 1; i < labels.length; i++) {
        const ending = labels.slice(i).join('.');
        if (Object.hasOwn(list, ending)) return list[ending];
      }
    }
    if (listError) throw listError;
    return undefined;
  }

  async #list(): Promise<CachedList> {
    if (this.#loading) {
      const list = await this.#loading;
      if (this.#isFresh(list)) return list;
    }
    // Shared, so checking many sites at once downloads the file only once.
    const loading = this.#load();
    this.#loading = loading;
    loading.catch(() => {
      if (this.#loading === loading) this.#loading = undefined;
    });
    return loading;
  }

  #isFresh(list: CachedList): boolean {
    const age = this.#network.now().getTime() - list.savedAt;
    return age >= 0 && age < MAX_AGE_MS;
  }

  async #load(): Promise<CachedList> {
    const saved = await this.#cache.read();
    if (saved && this.#isFresh(saved)) return saved;
    try {
      const reply = await this.#network.getJson(BOOTSTRAP_URL, 15_000);
      if (reply.status !== 200) throw new Error(`IANA answered ${reply.status}`);
      const list = { savedAt: this.#network.now().getTime(), servers: parseBootstrap(reply.json) };
      // Not being able to save the copy is not a reason to fail the check.
      await this.#cache.write(list).catch(() => undefined);
      return list;
    } catch (error) {
      if (saved) return saved; // An old list is better than none.
      throw error;
    }
  }
}
