// NG PHASE 2: the one cached copy of the signed-in user's profile row. No imports, so
// lib/data.ts can invalidate it after every write without a circular import; the
// `useProfile()` hook in lib/profile.ts reads through it.

import { invalidate } from './requestCache';

type Listener = () => void;

let cached: { userId: string; value: unknown; at: number } | null = null;
let version = 0;
const listeners = new Set<Listener>();

/** How long a fetched profile counts as fresh before the hook reloads it in the background. */
export const PROFILE_TTL_MS = 5 * 60 * 1000;

export function readProfileCache<T>(userId: string, now = Date.now()): { value: T; fresh: boolean } | null {
  if (!cached || cached.userId !== userId) return null;
  return { value: cached.value as T, fresh: now - cached.at < PROFILE_TTL_MS };
}

export function writeProfileCache(userId: string, value: unknown, now = Date.now()): void {
  cached = { userId, value, at: now };
  version += 1;
  listeners.forEach((l) => l());
}

/** Call after any write to `profiles`: every `useProfile()` reloads. */
export function invalidateProfile(): void {
  invalidate('profile:'); // v2 plan 2: the shared read cache too
  if (cached) cached = { ...cached, at: Number.NEGATIVE_INFINITY };
  version += 1;
  listeners.forEach((l) => l());
}

/** On sign-out, so the next account never sees the last one's profile. */
export function clearProfileCache(): void {
  cached = null;
  version += 1;
  listeners.forEach((l) => l());
}

export function profileVersion(): number {
  return version;
}

export function subscribeProfile(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// ─── v2 plan 3 (R80): the last good profile on the phone ──────────────────────────────────────────────────────
// Targets and the meal plan are built from the profile, so keeping it makes Food and Home work with no signal.
// The storage is passed in (AsyncStorage in the app, a Map in tests), so this file stays free of native imports.

export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export const persistedProfileKey = (userId: string): string => `claww.profile.${userId}`;

export async function persistProfile(kv: KeyValueStore, userId: string, value: unknown): Promise<void> {
  try {
    await kv.setItem(persistedProfileKey(userId), JSON.stringify(value));
  } catch {
    // the saved copy is a convenience; losing it must never break a good fetch
  }
}

export async function loadPersistedProfile<T>(kv: KeyValueStore, userId: string): Promise<T | null> {
  try {
    const raw = await kv.getItem(persistedProfileKey(userId));
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export async function clearPersistedProfile(kv: KeyValueStore, userId: string): Promise<void> {
  try {
    await kv.removeItem(persistedProfileKey(userId));
  } catch {
    // nothing to clear
  }
}

/** A good fetch is saved and returned; a failed fetch falls back to the saved copy; no row and no error stays "no row". */
export async function resolveProfile<T>(kv: KeyValueStore, userId: string, res: { data: T | null; error: unknown }): Promise<T | null> {
  if (res.error) return loadPersistedProfile<T>(kv, userId);
  if (res.data) await persistProfile(kv, userId, res.data);
  return res.data;
}
