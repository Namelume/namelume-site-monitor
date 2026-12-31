import { errorCode, plainError } from './errors.ts';
import { tryTwice } from './retry.ts';
import type { DnsResult, Network, Site } from './types.ts';

const TIMEOUT_MS = 10_000;
/** The direct question and the Windows backup share the 10 seconds. */
const HALF_MS = TIMEOUT_MS / 2;

/** DNS answers that mean "there is no such record", as opposed to "the lookup failed". */
const NO_RECORD = new Set(['ENODATA', 'ENOTFOUND']);

type Lookup = { records: string[]; error?: unknown };

async function lookup(network: Network, ask: () => Promise<string[]>): Promise<Lookup> {
  try {
    const records = await tryTwice(network, async () => {
      try {
        return await ask();
      } catch (error) {
        if (NO_RECORD.has(errorCode(error))) return []; // A real answer, so no second try.
        throw error;
      }
    });
    return { records };
  } catch (error) {
    return { records: [], error };
  }
}

/** Asks the DNS service directly. If that gets no answer, asks Windows, as a browser would. */
async function addresses(network: Network, name: string, family: 4 | 6): Promise<string[]> {
  try {
    return await (family === 4 ? network.resolve4(name, HALF_MS) : network.resolve6(name, HALF_MS));
  } catch (error) {
    if (NO_RECORD.has(errorCode(error))) throw error;
    try {
      return await network.systemLookup(name, family, HALF_MS);
    } catch {
      // Windows says "not found" even when the connection is bad, so do not treat that as proof.
      throw error;
    }
  }
}

export async function checkDns(site: Site, network: Network): Promise<DnsResult> {
  const names = [...new Set([site.domain, site.host])];
  const [perName, ns] = await Promise.all([
    Promise.all(
      names.map(async (name) => {
        const [v4, v6] = await Promise.all([
          lookup(network, () => addresses(network, name, 4)),
          lookup(network, () => addresses(network, name, 6)),
        ]);
        return { name, records: [...v4.records, ...v6.records], error: v4.error ?? v6.error };
      }),
    ),
    lookup(network, () => network.resolveNs(site.registeredDomain, TIMEOUT_MS)),
  ]);

  const found = [...new Set(perName.flatMap((entry) => entry.records))];
  const nameservers = [...ns.records].sort();
  const base = { addresses: found, nameservers };

  const missing = perName.filter((entry) => entry.records.length === 0);
  const noAddress = missing.filter((entry) => !entry.error).map((entry) => entry.name);
  if (noAddress.length > 0) {
    return {
      ...base,
      status: 'red',
      reason: `No address found for ${noAddress.join(' and ')}. The domain does not point to any server.`,
    };
  }
  const failed = missing[0];
  if (failed) {
    return {
      ...base,
      status: 'grey',
      reason: `Could not look up ${failed.name}, because ${plainError(failed.error)}.`,
    };
  }
  return { ...base, status: 'green', reason: 'The domain points to a server.' };
}
