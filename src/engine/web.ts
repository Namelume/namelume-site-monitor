import { errorCode, plainError, timeoutError } from './errors.ts';
import type { Network, WebResult } from './types.ts';

const TIMEOUT_MS = 15_000;
const MAX_REDIRECTS = 5;
/** The site is there, but does not want to answer us. That does not prove it is down. */
const BLOCKED = new Set([401, 403, 429]);
const REDIRECTS = new Set([301, 302, 303, 307, 308]);
/** A well-known name, used only to tell "the site is down" from "this computer is offline". */
const ONLINE_TEST_NAME = 'data.iana.org';

class RedirectLoop extends Error {}

/** Opens an address and follows up to 5 redirects, within 15 seconds in total. */
async function open(
  startUrl: string,
  network: Network,
): Promise<{ statusCode: number; finalUrl: string; responseTimeMs: number }> {
  const start = network.now().getTime();
  let url = startUrl;
  for (let redirects = 0; ; redirects++) {
    const remaining = TIMEOUT_MS - (network.now().getTime() - start);
    if (remaining <= 0) throw timeoutError();
    const reply = await network.getPage(url, remaining);
    const next =
      REDIRECTS.has(reply.status) && reply.location && URL.canParse(reply.location, url)
        ? new URL(reply.location, url)
        : undefined;
    if (!next || !/^https?:$/.test(next.protocol)) {
      const responseTimeMs = network.now().getTime() - start;
      return { statusCode: reply.status, finalUrl: url, responseTimeMs };
    }
    if (redirects === MAX_REDIRECTS) throw new RedirectLoop();
    url = next.href;
  }
}

function describeCode(code: number): string {
  if (code === 404) return 'The server answered, but the home page was not found (code 404).';
  if (code >= 500) return `The server answered with an error of its own (code ${code}).`;
  return `The server answered with an error (code ${code}).`;
}

async function computerIsOffline(network: Network): Promise<boolean> {
  try {
    await network.resolve4(ONLINE_TEST_NAME, 5_000);
    return false;
  } catch {
    return true;
  }
}

/** Checks a site, and checks once more before saying that it does not open. */
export async function checkWeb(host: string, network: Network): Promise<WebResult> {
  const result = await checkOnce(host, network);
  if (result.status === 'green' || result.statusCode !== undefined) return result;
  await network.sleep(3_000);
  return checkOnce(host, network);
}

async function checkOnce(host: string, network: Network): Promise<WebResult> {
  let failure: unknown;
  for (const scheme of ['https', 'http']) {
    try {
      const page = await open(`${scheme}://${host}/`, network);
      if (BLOCKED.has(page.statusCode)) {
        return {
          ...page,
          status: 'grey',
          reason: `The site answered, but refused our check (code ${page.statusCode}). It may be blocking automatic checks, so open it in your browser to be sure.`,
        };
      }
      const up = page.statusCode < 400;
      return {
        ...page,
        up,
        status: up ? 'green' : 'red',
        reason: up ? 'The website opens.' : describeCode(page.statusCode),
      };
    } catch (error) {
      // Keep the https problem: it is the more useful one to show.
      failure ??= error;
      if (error instanceof RedirectLoop) {
        failure = error;
        break;
      }
    }
  }

  if (failure instanceof RedirectLoop) {
    return {
      up: false,
      status: 'red',
      reason: `The website keeps sending visitors from one address to another (more than ${MAX_REDIRECTS} times) and never opens.`,
    };
  }
  if (await computerIsOffline(network)) {
    return {
      status: 'grey',
      reason: 'Could not check, because this computer seems to be offline.',
    };
  }
  const why =
    errorCode(failure) === 'ETIMEDOUT'
      ? 'it did not answer within 15 seconds'
      : plainError(failure);
  return { up: false, status: 'red', reason: `The website does not open, because ${why}.` };
}
