import { lookup, Resolver } from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import tls from 'node:tls';
import { setTimeout as wait } from 'node:timers/promises';
import app from '../../package.json' with { type: 'json' };
import { timeoutError } from './errors.ts';
import type { CertificateInfo, JsonReply, Network, PageReply } from './types.ts';

export const USER_AGENT = `Mozilla/5.0 (compatible; NamelumeSiteMonitor/${app.version}; +https://namelume.in)`;
const MAX_JSON_BYTES = 5 * 1024 * 1024;

// Node gives each server address only a quarter of a second by default.
// That is too short for slow or far-away servers and would cause false alarms.
net.setDefaultAutoSelectFamilyAttemptTimeout(3_000);

let trustedIssuers: string[] | undefined;

/** Node's own list of trusted issuers plus the ones Windows trusts. */
function issuers(): string[] {
  if (!trustedIssuers) {
    trustedIssuers = [...tls.rootCertificates];
    try {
      trustedIssuers.push(...tls.getCACertificates('system'));
    } catch {
      // Not available everywhere; Node's own list is enough.
    }
  }
  return trustedIssuers;
}

async function getJson(url: string, timeoutMs: number): Promise<JsonReply> {
  const reply = await fetch(url, {
    headers: { accept: 'application/rdap+json, application/json', 'user-agent': USER_AGENT },
    signal: AbortSignal.timeout(timeoutMs),
  });
  const retryAfter = reply.headers.get('retry-after');
  let text = '';
  let bytes = 0;
  const decoder = new TextDecoder();
  if (reply.body) {
    for await (const chunk of reply.body as AsyncIterable<Uint8Array>) {
      bytes += chunk.byteLength;
      if (bytes > MAX_JSON_BYTES) throw new Error('The reply is too large');
      text += decoder.decode(chunk, { stream: true });
    }
  }
  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {
    // Error pages are often not JSON. The caller looks at the status code.
  }
  return { status: reply.status, json, ...(retryAfter && { retryAfter }) };
}

function getPage(url: string, timeoutMs: number): Promise<PageReply> {
  return new Promise((resolve, reject) => {
    const options = {
      method: 'GET',
      agent: false as const,
      headers: { 'user-agent': USER_AGENT, accept: 'text/html,*/*;q=0.8' },
    };
    const onReply = (reply: http.IncomingMessage) => {
      clearTimeout(timer);
      const { location } = reply.headers;
      resolve({ status: reply.statusCode ?? 0, ...(location && { location }) });
      // The first answer is all we need, so the page itself is never downloaded.
      request.destroy();
    };
    // Certificate problems are reported by the SSL check. Here we only ask "does it open?",
    // and nothing private is sent, so a bad certificate must not look like a site that is down.
    const request = url.startsWith('https:')
      ? https.request(url, { ...options, rejectUnauthorized: false }, onReply)
      : http.request(url, options, onReply);
    const timer = setTimeout(() => request.destroy(timeoutError()), timeoutMs);
    request.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    request.end();
  });
}

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** Reads a site's certificate. `connectTo` and `port` exist only so this can be tested locally. */
export function readCertificate(
  host: string,
  timeoutMs: number,
  connectTo = host,
  port = 443,
): Promise<CertificateInfo> {
  return new Promise((resolve, reject) => {
    // Accept any certificate here, so expired and wrong ones can be read and explained.
    const socket = tls.connect(
      { host: connectTo, port, servername: host, rejectUnauthorized: false, ca: issuers() },
      () => {
        clearTimeout(timer);
        const certificate = socket.getPeerCertificate();
        // Expiry and name problems are judged separately, so they do not count as "not trusted".
        const problem = socket.authorizationError as unknown as string | Error | null | undefined;
        const code =
          problem instanceof Error ? (problem as NodeJS.ErrnoException).code : (problem ?? '');
        socket.destroy();
        const validTo = new Date(certificate.valid_to);
        if (Number.isNaN(validTo.getTime())) {
          reject(Object.assign(new Error('No certificate'), { code: 'ERR_SSL_NO_CERTIFICATE' }));
          return;
        }
        resolve({
          validTo,
          issuer: first(certificate.issuer.O) ?? first(certificate.issuer.CN) ?? 'Unknown',
          names: (certificate.subjectaltname ?? '')
            .split(', ')
            .filter((entry) => entry.startsWith('DNS:'))
            .map((entry) => entry.slice(4)),
          trusted: ['', 'CERT_HAS_EXPIRED', 'ERR_TLS_CERT_ALTNAME_INVALID'].includes(code ?? ''),
        });
      },
    );
    const timer = setTimeout(() => socket.destroy(timeoutError()), timeoutMs);
    socket.on('error', (error: Error) => {
      clearTimeout(timer);
      reject(error);
    });
    socket.on('close', () => {
      clearTimeout(timer);
      // Does nothing if we already have an answer.
      reject(Object.assign(new Error('Connection closed'), { code: 'ECONNRESET' }));
    });
  });
}

async function resolveWith<T>(timeoutMs: number, ask: (r: Resolver) => Promise<T>): Promise<T> {
  const resolver = new Resolver();
  const timer = new AbortController();
  try {
    return await Promise.race([
      ask(resolver),
      wait(timeoutMs, undefined, { signal: timer.signal }).then(() => {
        throw timeoutError();
      }),
    ]);
  } finally {
    timer.abort();
    resolver.cancel();
  }
}

/** The real internet. */
export const realNetwork: Network = {
  getJson,
  getPage,
  readCertificate: (host, timeoutMs) => readCertificate(host, timeoutMs),
  resolve4: (name, ms) => resolveWith(ms, (r) => r.resolve4(name)),
  resolve6: (name, ms) => resolveWith(ms, (r) => r.resolve6(name)),
  systemLookup: (name, family, ms) =>
    resolveWith(ms, async () =>
      (await lookup(name, { family, all: true })).map((entry) => entry.address),
    ),
  resolveNs: (name, ms) => resolveWith(ms, (r) => r.resolveNs(name)),
  now: () => new Date(),
  sleep: (ms) => wait(ms),
};
