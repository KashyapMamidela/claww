import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cachedQuery, cachedRead, clearRequestCache, invalidate, subscribeRequestCache } from './requestCache';

beforeEach(() => clearRequestCache());

describe('cachedRead', () => {
  it('shares one in-flight load between concurrent callers', async () => {
    const load = vi.fn(async () => 1);
    await Promise.all([cachedRead('a', 1000, load, 0), cachedRead('a', 1000, load, 0)]);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('serves a fresh value without loading again', async () => {
    const load = vi.fn(async () => 1);
    await cachedRead('a', 1000, load, 0);
    expect(await cachedRead('a', 1000, load, 500)).toBe(1);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('loads again after the TTL', async () => {
    const load = vi.fn(async () => 1);
    await cachedRead('a', 1000, load, 0);
    await cachedRead('a', 1000, load, 1001);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('does not cache a failed load', async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(2);
    await expect(cachedRead('a', 1000, load, 0)).rejects.toThrow('offline');
    expect(await cachedRead('a', 1000, load, 1)).toBe(2);
  });
});

describe('invalidate and clear', () => {
  it('reloads only keys under the prefix', async () => {
    const p = vi.fn(async () => 'p');
    const w = vi.fn(async () => 'w');
    await cachedRead('profile:u1', 1000, p, 0);
    await cachedRead('day:u1:2026-12-01:water', 1000, w, 0);
    invalidate('profile:');
    await cachedRead('profile:u1', 1000, p, 1);
    await cachedRead('day:u1:2026-12-01:water', 1000, w, 1);
    expect(p).toHaveBeenCalledTimes(2);
    expect(w).toHaveBeenCalledTimes(1);
  });

  it('does not keep a value whose load was invalidated mid-flight', async () => {
    let resolve!: (v: string) => void;
    const slow = vi.fn(() => new Promise<string>((r) => (resolve = r)));
    const pending = cachedRead('day:u1:x', 1000, slow, 0);
    invalidate('day:');
    resolve('old');
    expect(await pending).toBe('old');
    const fresh = vi.fn(async () => 'new');
    expect(await cachedRead('day:u1:x', 1000, fresh, 1)).toBe('new');
  });

  it('clear makes every key reload (sign-out)', async () => {
    const load = vi.fn(async () => 1);
    await cachedRead('profile:u1', 1000, load, 0);
    clearRequestCache();
    await cachedRead('profile:u1', 1000, load, 1);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('tells subscribers which prefix changed', () => {
    const seen: string[] = [];
    const stop = subscribeRequestCache((prefix) => seen.push(prefix));
    invalidate('day:');
    stop();
    invalidate('plan:');
    expect(seen).toEqual(['day:']);
  });
});

describe('cachedQuery (Supabase-style results)', () => {
  it('caches a result without an error', async () => {
    const run = vi.fn(async () => ({ data: [1], error: null }));
    await cachedQuery('t:a', 1000, run, 0);
    const r = await cachedQuery('t:a', 1000, run, 1);
    expect(r.data).toEqual([1]);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('returns an error result but never caches it', async () => {
    const run = vi.fn<() => Promise<{ data: number[] | null; error: { message: string } | null }>>()
      .mockResolvedValueOnce({ data: null, error: { message: 'offline' } })
      .mockResolvedValueOnce({ data: [2], error: null });
    expect((await cachedQuery('t:b', 1000, run, 0)).error).toEqual({ message: 'offline' });
    expect((await cachedQuery('t:b', 1000, run, 1)).data).toEqual([2]);
    expect(run).toHaveBeenCalledTimes(2);
  });
});
