import { describe, expect, it } from 'vitest';
import { fetchAllPages } from './paging';

// A mock table that, like Supabase, never returns more than 1,000 rows per request.
const table = (n: number) => {
  const calls: [number, number][] = [];
  const page = async (from: number, to: number) => {
    calls.push([from, to]);
    const rows = Array.from({ length: n }, (_, i) => ({ id: i })).slice(from, Math.min(to, from + 999) + 1);
    return { data: rows, error: null };
  };
  return { page, calls };
};

describe('fetchAllPages', () => {
  it('3,900 rows arrive in 4 pages', async () => {
    const t = table(3900);
    const { data, error } = await fetchAllPages(t.page);
    expect(error).toBeNull();
    expect(data).toHaveLength(3900);
    expect(t.calls).toEqual([[0, 999], [1000, 1999], [2000, 2999], [3000, 3999]]);
    expect(new Set(data.map((r) => r.id)).size).toBe(3900);
  });
  it('exactly 2,000 rows asks once more and stops on the empty page', async () => {
    const t = table(2000);
    expect((await fetchAllPages(t.page)).data).toHaveLength(2000);
    expect(t.calls).toHaveLength(3);
  });
  it('a small table is one request', async () => {
    const t = table(12);
    expect((await fetchAllPages(t.page)).data).toHaveLength(12);
    expect(t.calls).toHaveLength(1);
  });
  it('an error keeps the rows read so far and reports it', async () => {
    let n = 0;
    const r = await fetchAllPages(async () => (++n === 1 ? { data: Array.from({ length: 1000 }, (_, i) => ({ i })), error: null } : { data: null, error: new Error('x') }));
    expect(r.data).toHaveLength(1000);
    expect(r.error).toBeTruthy();
  });
});
