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
    expect(real).toHaveBeenCalledWith('https://x.supabase.co/rest/v1/profiles', { method: 'GET' });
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
