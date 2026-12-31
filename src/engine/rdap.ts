import type { RegistryDirectory } from './bootstrap.ts';
import { plainError } from './errors.ts';
import { tryTwice } from './retry.ts';
import { daysBetween, describeEnd, statusForDaysLeft } from './status.ts';
import type { DomainExpiryResult, JsonReply, Network } from './types.ts';

const TIMEOUT_MS = 15_000;
const DEFAULT_WAIT_MS = 5_000;
const MAX_WAIT_MS = 30_000;

export const NO_EXPIRY_REASON =
  'This registry does not publish the expiry date. Check it with your domain provider.';

interface RdapDomain {
  events?: unknown;
  entities?: unknown;
  status?: unknown;
}

const list = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value)
    ? value.filter((v): v is Record<string, unknown> => typeof v === 'object' && v !== null)
    : [];

function eventDate(reply: RdapDomain, action: string): Date | undefined {
  for (const event of list(reply.events)) {
    if (String(event.eventAction).toLowerCase() !== action) continue;
    const date = new Date(String(event.eventDate));
    if (!Number.isNaN(date.getTime())) return date;
  }
  return undefined;
}

/** Reads only the registrar's company name. Contact details of people are never read. */
function registrarName(reply: RdapDomain): string | undefined {
  for (const entity of list(reply.entities)) {
    if (!Array.isArray(entity.roles) || !entity.roles.includes('registrar')) continue;
    const card = Array.isArray(entity.vcardArray) ? (entity.vcardArray[1] as unknown) : undefined;
    if (!Array.isArray(card)) continue;
    for (const line of card as unknown[]) {
      if (Array.isArray(line) && line[0] === 'fn' && typeof line[3] === 'string' && line[3]) {
        return line[3];
      }
    }
  }
  return undefined;
}

function waitTime(retryAfter: string | undefined, now: Date): number {
  if (!retryAfter) return DEFAULT_WAIT_MS;
  const seconds = Number(retryAfter);
  const ms = Number.isNaN(seconds) ? Date.parse(retryAfter) - now.getTime() : seconds * 1000;
  if (Number.isNaN(ms)) return DEFAULT_WAIT_MS;
  return Math.min(Math.max(ms, 1_000), MAX_WAIT_MS);
}

export async function checkDomainExpiry(
  registeredDomain: string,
  network: Network,
  directory: RegistryDirectory,
): Promise<DomainExpiryResult> {
  const grey = (reason: string): DomainExpiryResult => ({
    status: 'grey',
    reason,
    registeredDomain,
  });

  let reply: JsonReply;
  try {
    const server = await tryTwice(network, () => directory.serverFor(registeredDomain));
    if (!server) return grey(NO_EXPIRY_REASON);
    const url = `${server}domain/${registeredDomain}`;
    reply = await tryTwice(network, () => network.getJson(url, TIMEOUT_MS));
    if (reply.status === 429) {
      await network.sleep(waitTime(reply.retryAfter, network.now()));
      reply = await network.getJson(url, TIMEOUT_MS);
    }
  } catch (error) {
    return grey(`Could not ask the domain registry, because ${plainError(error)}.`);
  }

  if (reply.status === 429) {
    return grey('The domain registry is busy and asked us to slow down. Try again later.');
  }
  if (reply.status === 404) {
    return grey(
      'The domain registry has no record of this domain. Check the spelling, or it may not be registered.',
    );
  }
  if (reply.status !== 200 || typeof reply.json !== 'object' || reply.json === null) {
    return grey(`The domain registry did not give a usable answer (code ${reply.status}).`);
  }

  const data = reply.json as RdapDomain;
  const expiresAt = eventDate(data, 'expiration');
  const createdAt = eventDate(data, 'registration');
  const registrar = registrarName(data);
  const flags = (Array.isArray(data.status) ? data.status : []).map((s) =>
    String(s).toLowerCase().replace(/\s+/g, ''),
  );
  return judgeExpiry(
    {
      registeredDomain,
      ...(expiresAt && { expiresAt }),
      ...(createdAt && { createdAt }),
      ...(registrar && { registrar }),
      ...(flags.some((f) => f === 'redemptionperiod' || f === 'pendingdelete') && { lapsed: true }),
      ...(flags.includes('autorenewperiod') && { autoRenewed: true }),
    },
    network.now(),
  );
}

type ExpiryFacts = Omit<DomainExpiryResult, 'status' | 'reason' | 'daysLeft'>;

/** Turns the registry's facts into a colour, a number of days and a reason. */
export function judgeExpiry(facts: ExpiryFacts, now: Date): DomainExpiryResult {
  const { expiresAt, lapsed, autoRenewed } = facts;
  const daysLeft = expiresAt && daysBetween(now, expiresAt);
  const base = { ...facts, ...(daysLeft !== undefined && { daysLeft }) };
  if (lapsed) {
    return {
      ...base,
      status: 'red',
      reason:
        'The registration has lapsed and the registry is about to delete this domain. Contact your domain provider now.',
    };
  }
  if (!expiresAt || daysLeft === undefined) {
    return { ...base, status: 'grey', reason: NO_EXPIRY_REASON };
  }
  let reason = `The domain registration ${describeEnd(expiresAt, now, 'ends', 'ended')}.`;
  if (autoRenewed) {
    // Many registries add a year on the expiry day, before anyone has paid.
    reason +=
      ' The registry extended it automatically a short time ago. Confirm with your domain provider that the renewal is paid.';
  }
  return { ...base, status: statusForDaysLeft(daysLeft), reason };
}
