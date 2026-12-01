// v2 plan 2 (R12, R7): one shared read cache under the hot loaders in lib/data.ts, so a cold start or a finished
// workout stops firing the same request from every screen. No imports, so data.ts and auth.ts can both use it.

type Entry = { value?: unknown; at: number; inflight?: Promise<unknown>; gen: number };

const entries = new Map<string, Entry>();
const listeners = new Set<(prefix: string) => void>();

export const TTL = { profile: 5 * 60_000, day: 30_000, plan: 60_000 } as const;

/** The cached value while fresh; one shared load for concurrent callers; a failed load is never cached. */
export function cachedRead<T>(key: string, ttlMs: number, load: () => Promise<T>, now: number = Date.now()): Promise<T> {
  const e = entries.get(key);
  if (e?.inflight) return e.inflight as Promise<T>;
  if (e && 'value' in e && now - e.at <= ttlMs) return Promise.resolve(e.value as T);

  const gen = (e?.gen ?? 0) + 1;
  const entry: Entry = { at: Number.NEGATIVE_INFINITY, gen };
  const p = load().then(
    (value) => {
      // Invalidated while loading: hand this caller the value, but don't keep it.
      if (entries.get(key) === entry && entry.gen === gen) entries.set(key, { value, at: now, gen });
      return value;
    },
    (err) => {
      if (entries.get(key) === entry) entries.delete(key);
      throw err;
    }
  );
  entry.inflight = p;
  entries.set(key, entry);
  return p;
}

/** Marks every key starting with `prefix` stale and tells subscribers. */
export function invalidate(prefix: string): void {
  for (const [key, e] of entries) {
    if (key.startsWith(prefix)) entries.set(key, { at: Number.NEGATIVE_INFINITY, gen: e.gen + 1 });
  }
  listeners.forEach((l) => l(prefix));
}

/** Drops everything (sign-out), so the next account never sees the last one's rows. */
export function clearRequestCache(): void {
  entries.clear();
  listeners.forEach((l) => l(''));
}

export function subscribeRequestCache(listener: (prefix: string) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

class Uncached<R> {
  constructor(readonly result: R) {}
}

/** cachedRead for Supabase-style `{ data, error }` results: an error result is returned to the caller but never cached. */
export async function cachedQuery<R extends { error: unknown }>(key: string, ttlMs: number, run: () => PromiseLike<R>, now: number = Date.now()): Promise<R> {
  try {
    return await cachedRead(key, ttlMs, async () => {
      const r = await run();
      if (r.error) throw new Uncached(r);
      return r;
    }, now);
  } catch (e) {
    if (e instanceof Uncached) return e.result as R;
    throw e;
  }
}

/** Whether an invalidated prefix touches any watched table prefix ('' is a full clear). */
export function affects(prefix: string, watched: string[]): boolean {
  return prefix === '' || watched.some((w) => prefix.startsWith(w) || w.startsWith(prefix));
}
