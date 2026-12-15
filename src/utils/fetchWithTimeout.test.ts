import { afterEach, describe, expect, it, vi } from 'vitest';
import { FetchTimeoutError, fetchWithTimeout } from './fetchWithTimeout';

describe('fetchWithTimeout', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('returns response when fetch resolves before timeout', async () => {
    const fakeResponse = new Response(JSON.stringify({ ok: true }), { status: 200 });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(fakeResponse));

    const res = await fetchWithTimeout('https://example.test/api', { timeoutMs: 2000 });
    expect(res.ok).toBe(true);
  });

  it('throws FetchTimeoutError when fetch exceeds timeoutMs', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) => {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        });
      })
    );

    const pending = fetchWithTimeout('https://example.test/slow', { timeoutMs: 1500 });
    const rejection = expect(pending).rejects.toThrow(FetchTimeoutError);
    await vi.advanceTimersByTimeAsync(1600);
    await rejection;
  });

  it('preserves caller AbortError rather than wrapping as FetchTimeoutError', async () => {
    const callerController = new AbortController();
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) => {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        });
      })
    );

    const pending = fetchWithTimeout('https://example.test/cancel', {
      signal: callerController.signal,
      timeoutMs: 5000,
    });
    callerController.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });
});
