// v2 plan 3 fixes: while the phone knows it is offline, a request fails at once instead of waiting for the network to time
// out (about 25 s), so screens fall back to what is saved on the phone straight away. No imports, so Vitest can load it.
//
// The error is named "AbortError" on purpose: the Supabase library retries a failed GET after 1, 2 and 4 seconds (7 s per
// read, on this phone about 100 s for a whole cold start) unless the error is an abort, which it never retries.
//
// v2 plan 3b: a read started the moment the network comes back can hang for about 25 s (React Native's fetch has no
// timeout). Database and sign-in requests now give up after `timeoutMs` and the screen falls back to its saved copy.
// Edge functions and file storage are not timed here: the plate check and photo uploads have their own, longer limits.

const urlOf = (input: RequestInfo | URL): string => (typeof input === 'string' ? input : input instanceof URL ? input.href : (input as Request).url);

const untimed = (url: string): boolean => url.includes('/functions/v1/') || url.includes('/storage/v1/');

export function offlineFetch(realFetch: typeof fetch, isOffline: () => boolean, timeoutMs = 15_000): typeof fetch {
  return ((input: RequestInfo | URL, init?: RequestInit) => {
    if (isOffline()) {
      const error = new Error('Network request failed');
      error.name = 'AbortError';
      return Promise.reject(error);
    }
    if (untimed(urlOf(input))) return realFetch(input, init);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const callers = init?.signal;
    if (callers) {
      if (callers.aborted) controller.abort();
      else callers.addEventListener('abort', () => controller.abort(), { once: true });
    }
    return realFetch(input, { ...init, signal: controller.signal }).finally(() => clearTimeout(timer));
  }) as typeof fetch;
}
