export class FetchTimeoutError extends Error {
  constructor(message = 'Délai dépassé (serveur lent ou indisponible)') {
    super(message);
    this.name = 'FetchTimeoutError';
  }
}

export interface FetchWithTimeoutOptions {
  signal?: AbortSignal;
  timeoutMs: number;
}

export async function fetchWithTimeout(
  input: string,
  { signal, timeoutMs }: FetchWithTimeoutOptions
): Promise<Response> {
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  const controller = new AbortController();
  let timedOut = false;

  const onParentAbort = () => {
    controller.abort();
  };

  if (signal) {
    signal.addEventListener('abort', onParentAbort, { once: true });
  }

  const timerId = globalThis.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    return await fetch(input, { signal: controller.signal });
  } catch (err) {
    if (signal?.aborted) {
      throw err instanceof DOMException && err.name === 'AbortError'
        ? err
        : new DOMException('Aborted', 'AbortError');
    }
    if (timedOut) {
      throw new FetchTimeoutError();
    }
    throw err;
  } finally {
    globalThis.clearTimeout(timerId);
    if (signal) {
      signal.removeEventListener('abort', onParentAbort);
    }
  }
}
