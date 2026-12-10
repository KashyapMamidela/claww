import { beforeEach, describe, expect, it, vi } from 'vitest';

// Plan 5b: Supabase caps a request at 1,000 rows, so loadFoods reads the foods table in pages.
const calls: [number, number][] = [];
let total = 3900;
let hasRetired = true;
vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} } }));
vi.mock('@react-native-community/netinfo', () => ({ default: { fetch: async () => ({ isConnected: true }) } }));
vi.mock('./supabase', () => ({
  supabase: {
    from: () => ({
      select: (cols: string) => ({
        order: () => ({
          range: async (from: number, to: number) => {
            if (cols.includes('retired') && !hasRetired) return { data: null, error: { message: 'column foods.retired does not exist' } };
            calls.push([from, to]);
            const rows = Array.from({ length: total }, (_, i) => ({
              id: i + 1, name: `Food ${String(i).padStart(4, '0')}`, aliases: [], kind: 'dish', cuisine: null, diet: 'veg', jain_ok: false, kcal_100g: 100, protein_100g: 5,
              carbs_100g: 10, fat_100g: 2, reviewed_by: null, ...(hasRetired ? { retired: i % 100 === 0 } : {}), food_units: [],
            })).slice(from, Math.min(to, from + 999) + 1);
            return { data: rows, error: null };
          },
        }),
      }),
    }),
  },
}));

describe('loadFoods', () => {
  beforeEach(() => { calls.length = 0; });
  it('reads 3,900 foods in 4 pages and hides the retired ones', async () => {
    vi.resetModules();
    const { loadFoods } = await import('./foodDb');
    const foods = await loadFoods();
    expect(calls).toEqual([[0, 999], [1000, 1999], [2000, 2999], [3000, 3999]]);
    expect(foods).toHaveLength(3900 - 39);
    expect(foods.some((f) => f.name === 'Food 0000')).toBe(false);
    expect(foods.some((f) => f.name === 'Food 3899')).toBe(true);
  });
  it('an older database without the retired column still loads everything, in pages', async () => {
    vi.resetModules();
    hasRetired = false;
    const { loadFoods } = await import('./foodDb');
    const foods = await loadFoods();
    expect(foods).toHaveLength(3900);
    hasRetired = true;
  });
});
