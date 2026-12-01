import { describe, expect, it } from 'vitest';
import { keysToForget, lastGoodKey, settleLastGood, staleKeys } from './lastGood';
import type { KeyValueStore } from './profileStore';

function memoryKv(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: async (k) => data.get(k) ?? null, setItem: async (k, v) => void data.set(k, v), removeItem: async (k) => void data.delete(k) };
}

describe('settleLastGood (v2 plan 3 fixes: a failed fetch is never "no plan")', () => {
  const key = lastGoodKey('plan', 'u1');

  it('a good fetch is returned and saved', async () => {
    const kv = memoryKv();
    const r = await settleLastGood(kv, key, { ok: true, value: { id: 'w1' } });
    expect(r).toEqual({ value: { id: 'w1' }, source: 'server' });
    expect((await settleLastGood(kv, key, { ok: false })).value).toEqual({ id: 'w1' });
  });

  it('a failed fetch returns the saved copy, marked as saved', async () => {
    const kv = memoryKv();
    await settleLastGood(kv, key, { ok: true, value: { id: 'w1' } });
    expect(await settleLastGood(kv, key, { ok: false })).toEqual({ value: { id: 'w1' }, source: 'saved' });
  });

  it('a failed fetch with nothing saved is "none", never an empty answer', async () => {
    expect(await settleLastGood(memoryKv(), key, { ok: false })).toEqual({ value: null, source: 'none' });
  });

  it('the server saying "no plan" is real and replaces the saved plan', async () => {
    const kv = memoryKv();
    await settleLastGood(kv, key, { ok: true, value: { id: 'w1' } });
    expect(await settleLastGood(kv, key, { ok: true, value: null })).toEqual({ value: null, source: 'server' });
    expect(await settleLastGood(kv, key, { ok: false })).toEqual({ value: null, source: 'saved' });
  });

  it('a broken saved copy reads as nothing saved', async () => {
    const kv = memoryKv();
    kv.data.set(key, '{nope');
    expect(await settleLastGood(kv, key, { ok: false })).toEqual({ value: null, source: 'none' });
  });

  it('keeps each day and each user apart', async () => {
    expect(lastGoodKey('meals', 'u1', '2026-12-01')).not.toBe(lastGoodKey('meals', 'u1', '2026-12-02'));
    expect(lastGoodKey('meals', 'u1', '2026-12-01')).not.toBe(lastGoodKey('meals', 'u2', '2026-12-01'));
  });
});

describe('cleaning up', () => {
  const all = [
    lastGoodKey('plan', 'u1'),
    lastGoodKey('meals', 'u1', '2026-11-30'),
    lastGoodKey('meals', 'u1', '2026-12-01'),
    lastGoodKey('meals', 'u2', '2026-12-01'),
    'claww.pendingSets.v1',
  ];
  it('sign-out forgets only this user\'s saved copies', () => {
    expect(keysToForget(all, 'u1').sort()).toEqual([lastGoodKey('plan', 'u1'), lastGoodKey('meals', 'u1', '2026-11-30'), lastGoodKey('meals', 'u1', '2026-12-01')].sort());
  });
  it('an older day of the same kind is stale, today and other kinds are not', () => {
    expect(staleKeys(all, 'meals', 'u1', '2026-12-01')).toEqual([lastGoodKey('meals', 'u1', '2026-11-30')]);
  });
});
