// v2 plan 3 fixes: while the phone knows it is offline, a request fails at once instead of waiting for the network to time
// out (about 25 s), so screens fall back to what is saved on the phone straight away. No imports, so Vitest can load it.
//
// The error is named "AbortError" on purpose: the Supabase library retries a failed GET after 1, 2 and 4 seconds (7 s per
// read, on this phone about 100 s for a whole cold start) unless the error is an abort, which it never retries.

export function offlineFetch(realFetch: typeof fetch, isOffline: () => boolean): typeof fetch {
  return ((input: RequestInfo | URL, init?: RequestInit) => {
    if (isOffline()) {
      const error = new Error('Network request failed');
      error.name = 'AbortError';
      return Promise.reject(error);
    }
    return realFetch(input, init);
  }) as typeof fetch;
}
