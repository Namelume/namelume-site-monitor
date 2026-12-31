/** Finds the short error code (like ECONNREFUSED), even when it is wrapped in another error. */
export function errorCode(error: unknown): string {
  if (typeof error !== 'object' || error === null) return 'UNKNOWN';
  const e = error as { code?: unknown; name?: unknown; cause?: unknown; errors?: unknown };
  if (typeof e.code === 'string') return e.code;
  if (e.name === 'TimeoutError' || e.name === 'AbortError') return 'ETIMEDOUT';
  if (Array.isArray(e.errors) && e.errors.length > 0) return errorCode(e.errors[0]);
  if (e.cause !== undefined) return errorCode(e.cause);
  return 'UNKNOWN';
}

export function timeoutError(): Error {
  return Object.assign(new Error('Timed out'), { code: 'ETIMEDOUT' });
}

/** Turns an error into a short plain-English phrase that fits after "because". */
export function plainError(error: unknown): string {
  const code = errorCode(error);
  switch (code) {
    case 'ETIMEDOUT':
    case 'ETIMEOUT':
    case 'UND_ERR_CONNECT_TIMEOUT':
      return 'it took too long to answer (timed out)';
    case 'ECONNREFUSED':
      return 'the server refused the connection';
    case 'ECONNRESET':
    case 'EPIPE':
    case 'UND_ERR_SOCKET':
      return 'the server closed the connection without answering';
    case 'ENOTFOUND':
    case 'ENODATA':
    case 'EAI_AGAIN':
      return 'the name could not be turned into a server address';
    case 'EHOSTUNREACH':
    case 'ENETUNREACH':
      return 'the server could not be reached';
    default:
      if (code === 'EPROTO' || code.startsWith('ERR_SSL') || code.startsWith('ERR_TLS')) {
        return 'the server did not offer a working secure (https) connection';
      }
      return `of an unexpected problem (${code})`;
  }
}
