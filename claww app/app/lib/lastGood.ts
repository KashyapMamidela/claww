// v2 plan 3 fixes: the last good answer for the things Home and Food are built from (the plan, today's meals, water,
// sets, day events), kept on the phone. A fetch that fails is NOT an answer: it falls back to the saved copy, and when
// nothing is saved the caller is told "none" so it can say "no connection" instead of "you have no plan".
// The storage is passed in (AsyncStorage in the app, a Map in tests). No native imports.
import type { KeyValueStore } from './profileStore';

const PREFIX = 'claww.last.';

export type Fetched<T> = { ok: true; value: T } | { ok: false };
export interface Settled<T> {
  value: T | null;
  /** server: it answered. saved: it failed and the last good copy answered. none: it failed and nothing was saved. */
  source: 'server' | 'saved' | 'none';
}

/** `claww.last.<kind>.<userId>[.<day>]`; day-scoped kinds never show yesterday as today. */
export const lastGoodKey = (kind: string, userId: string, day?: string): string => `${PREFIX}${kind}.${userId}${day ? `.${day}` : ''}`;

export async function settleLastGood<T>(kv: KeyValueStore, key: string, fetched: Fetched<T>): Promise<Settled<T>> {
  if (fetched.ok) {
    try {
      await kv.setItem(key, JSON.stringify({ v: fetched.value }));
    } catch {
      // the copy is a convenience; a good answer is still an answer
    }
    return { value: fetched.value, source: 'server' };
  }
  try {
    const raw = await kv.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as { v?: T };
      if (parsed && 'v' in parsed) return { value: (parsed.v ?? null) as T | null, source: 'saved' };
    }
  } catch {
    // a broken copy reads as nothing saved
  }
  return { value: null, source: 'none' };
}

/** Every saved copy of this user's, for sign-out. */
export function keysToForget(allKeys: readonly string[], userId: string): string[] {
  return allKeys.filter((k) => k.startsWith(PREFIX) && k.split('.').includes(userId));
}

/** Older days of one kind, so a day-scoped copy doesn't pile up. */
export function staleKeys(allKeys: readonly string[], kind: string, userId: string, today: string): string[] {
  const base = `${PREFIX}${kind}.${userId}.`;
  return allKeys.filter((k) => k.startsWith(base) && k.slice(base.length) !== today);
}
