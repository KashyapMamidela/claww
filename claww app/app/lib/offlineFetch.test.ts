import { describe, expect, it, vi } from 'vitest';
import { offlineFetch } from './offlineFetch';

describe('offlineFetch (v2 plan 3 fixes: no 25 s wait when the phone is offline)', () => {
  it('rejects at once when offline, without touching the network', async () => {
    const real = vi.fn();
    const f = offlineFetch(real as unknown as typeof fetch, () => true);
    await expect(f('https://x.supabase.co/rest/v1/profiles')).rejects.toThrow(/Network request failed/);
    expect(real).not.toHaveBeenCalled();
  });

  it('passes the request through when online', async () => {
    const real = vi.fn(async () => ({ ok: true }) as Response);
    const f = offlineFetch(real as unknown as typeof fetch, () => false);
    const res = await f('https://x.supabase.co/rest/v1/profiles', { method: 'GET' });
    expect(res.ok).toBe(true);
    expect(real).toHaveBeenCalledWith('https://x.supabase.co/rest/v1/profiles', expect.objectContaining({ method: 'GET' }));
  });

  it('asks about the network on every request, not once', async () => {
    let offline = true;
    const real = vi.fn(async () => ({ ok: true }) as Response);
    const f = offlineFetch(real as unknown as typeof fetch, () => offline);
    await expect(f('u')).rejects.toBeTruthy();
    offline = false;
    await expect(f('u')).resolves.toBeTruthy();
  });
});

describe('offlineFetch errors are not retried by the Supabase library', () => {
  it('rejects with an AbortError, which postgrest-js never retries (a plain network error cost 1 + 2 + 4 s on every read)', async () => {
    const f = offlineFetch(vi.fn() as unknown as typeof fetch, () => true);
    await expect(f('u')).rejects.toMatchObject({ name: 'AbortError' });
    await expect(f('u')).rejects.toThrow(/Network request failed/);
  });
});

describe('offlineFetch read timeout (plan 3b task 1)', () => {
  // A fetch that never answers, but honours an abort like the real one.
  const hanging = () =>
    vi.fn(
      (_url: unknown, init?: RequestInit) =>
        new Promise<Response>((_res, rej) => {
          init?.signal?.addEventListener('abort', () => {
            const e = new Error('aborted');
            e.name = 'AbortError';
            rej(e);
          });
        })
    );

  it('a database read that never answers gives up after the timeout with an AbortError', async () => {
    vi.useFakeTimers();
    try {
      const f = offlineFetch(hanging() as unknown as typeof fetch, () => false, 15_000);
      const p = f('https://x.supabase.co/rest/v1/profiles');
      const caught = p.catch((e) => e);
      await vi.advanceTimersByTimeAsync(15_000);
      expect(await caught).toMatchObject({ name: 'AbortError' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('a read that answers in time is not cut off', async () => {
    vi.useFakeTimers();
    try {
      const real = vi.fn(() => new Promise<Response>((res) => setTimeout(() => res({ ok: true } as Response), 5_000)));
      const f = offlineFetch(real as unknown as typeof fetch, () => false, 15_000);
      const p = f('https://x.supabase.co/rest/v1/profiles');
      await vi.advanceTimersByTimeAsync(5_000);
      expect((await p).ok).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('edge functions and file storage are never timed here (the plate check and photo uploads have their own limits)', async () => {
    vi.useFakeTimers();
    try {
      const real = vi.fn(() => new Promise<Response>((res) => setTimeout(() => res({ ok: true } as Response), 40_000)));
      const f = offlineFetch(real as unknown as typeof fetch, () => false, 15_000);
      const fn = f('https://x.supabase.co/functions/v1/scan-plate', { method: 'POST' });
      const up = f('https://x.supabase.co/storage/v1/object/meal-photos/a.jpg', { method: 'POST' });
      await vi.advanceTimersByTimeAsync(40_000);
      expect((await fn).ok).toBe(true);
      expect((await up).ok).toBe(true);
      expect(real).toHaveBeenCalledWith('https://x.supabase.co/functions/v1/scan-plate', { method: 'POST' });
    } finally {
      vi.useRealTimers();
    }
  });

  it("a caller's own signal still aborts the request", async () => {
    const f = offlineFetch(hanging() as unknown as typeof fetch, () => false, 15_000);
    const own = new AbortController();
    const caught = f('https://x.supabase.co/rest/v1/profiles', { signal: own.signal }).catch((e) => e);
    own.abort();
    expect(await caught).toMatchObject({ name: 'AbortError' });
  });
});
