// v2 plan 3 fixes: while the phone knows it is offline, a request fails at once instead of waiting for the network to time
// out (about 25 s), so screens fall back to what is saved on the phone straight away. No imports, so Vitest can load it.

export function offlineFetch(realFetch: typeof fetch, isOffline: () => boolean): typeof fetch {
  return ((input: RequestInfo | URL, init?: RequestInit) => {
    if (isOffline()) return Promise.reject(new TypeError('Network request failed'));
    return realFetch(input, init);
  }) as typeof fetch;
}
