import { beforeEach, describe, expect, it } from 'vitest';
import { clearProfileCache, invalidateProfile, PROFILE_TTL_MS, profileVersion, readProfileCache, subscribeProfile, writeProfileCache } from './profileStore';

describe('profileStore', () => {
  beforeEach(() => clearProfileCache());

  it('returns the cached row for the same user only', () => {
    writeProfileCache('u1', { age: 21 }, 1000);
    expect(readProfileCache<{ age: number }>('u1', 1000)).toEqual({ value: { age: 21 }, fresh: true });
    expect(readProfileCache('u2', 1000)).toBeNull();
  });

  it('goes stale after the TTL but keeps the value to show meanwhile', () => {
    writeProfileCache('u1', { age: 21 }, 1000);
    expect(readProfileCache('u1', 1000 + PROFILE_TTL_MS + 1)?.fresh).toBe(false);
    expect(readProfileCache('u1', 1000 + PROFILE_TTL_MS + 1)?.value).toEqual({ age: 21 });
  });

  it('invalidate marks it stale and tells every listener', () => {
    let calls = 0;
    const off = subscribeProfile(() => calls++);
    writeProfileCache('u1', { age: 21 }, 1000);
    const v = profileVersion();
    invalidateProfile();
    expect(readProfileCache('u1', 1001)?.fresh).toBe(false);
    expect(profileVersion()).toBe(v + 1);
    expect(calls).toBe(2);
    off();
    invalidateProfile();
    expect(calls).toBe(2);
  });

  it('clear forgets the last account', () => {
    writeProfileCache('u1', { age: 21 });
    clearProfileCache();
    expect(readProfileCache('u1')).toBeNull();
  });
});

// v2 plan 3 (R80): the last good profile is kept on the phone for offline use.
import { clearPersistedProfile, loadPersistedProfile, persistProfile, resolveProfile, type KeyValueStore } from './profileStore';

function memoryKv(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: async (k) => data.get(k) ?? null,
    setItem: async (k, v) => void data.set(k, v),
    removeItem: async (k) => void data.delete(k),
  };
}

describe('persisted profile (offline)', () => {
  it('returns the saved profile when the fetch fails', async () => {
    const kv = memoryKv();
    await persistProfile(kv, 'u1', { name: 'Kash', weight: 68 });
    const got = await resolveProfile(kv, 'u1', { data: null, error: new Error('Network request failed') });
    expect(got).toEqual({ name: 'Kash', weight: 68 });
  });

  it('a successful fetch overwrites the saved copy', async () => {
    const kv = memoryKv();
    await persistProfile(kv, 'u1', { weight: 68 });
    const got = await resolveProfile(kv, 'u1', { data: { weight: 70 }, error: null });
    expect(got).toEqual({ weight: 70 });
    expect(await loadPersistedProfile(kv, 'u1')).toEqual({ weight: 70 });
  });

  it('a missing row with no error stays missing (not the old copy)', async () => {
    const kv = memoryKv();
    await persistProfile(kv, 'u1', { weight: 68 });
    expect(await resolveProfile(kv, 'u1', { data: null, error: null })).toBeNull();
  });

  it('never returns another account\'s copy, and sign-out clears it', async () => {
    const kv = memoryKv();
    await persistProfile(kv, 'u1', { weight: 68 });
    expect(await loadPersistedProfile(kv, 'u2')).toBeNull();
    await clearPersistedProfile(kv, 'u1');
    expect(await loadPersistedProfile(kv, 'u1')).toBeNull();
  });

  it('a broken saved copy reads as nothing saved', async () => {
    const kv = memoryKv();
    kv.data.set('claww.profile.u1', '{not json');
    expect(await loadPersistedProfile(kv, 'u1')).toBeNull();
  });
});
