import { beforeEach, describe, expect, it, vi } from 'vitest';

// Plan 6 task 1: the full food list is saved on the phone and ready before the first search.
const store: Record<string, string> = {};
let fetches = 0;
let fail = false;
let gate: Promise<void> = Promise.resolve();
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: async (k: string) => store[k] ?? null, setItem: async (k: string, v: string) => { store[k] = v; }, removeItem: async (k: string) => { delete store[k]; } },
}));
vi.mock('@react-native-community/netinfo', () => ({ default: { fetch: async () => ({ isConnected: true }) } }));
vi.mock('./supabase', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        order: () => ({
          range: async (from: number) => {
            await gate;
            if (from === 0) fetches++;
            if (fail) return { data: null, error: { message: 'offline' } };
            return { data: from === 0 ? [{ id: 1, name: 'Fresh dal', aliases: [], kind: 'dish', cuisine: null, diet: 'veg', jain_ok: false, kcal_100g: 100, protein_100g: 5, carbs_100g: 10, fat_100g: 2, reviewed_by: null, retired: false, food_units: [] }] : [], error: null };
          },
        }),
      }),
    }),
  },
}));

const savedFood = { id: 9, name: 'Saved paneer', aliases: [], kind: 'dish', cuisine: null, diet: 'veg', jainOk: false, kcal100g: 1, protein100g: 1, carbs100g: 1, fat100g: 1, fibre100g: null, ironMg100g: null, calciumMg100g: null, vitcMg100g: null, b12Ug100g: null, sodiumMg100g: null, sugar100g: null, costInr100g: null, units: [], reviewed: false };

describe('preloadFoods', () => {
  beforeEach(() => { for (const k of Object.keys(store)) delete store[k]; fetches = 0; fail = false; gate = Promise.resolve(); vi.resetModules(); });
  it('two calls start one load', async () => {
    const { preloadFoods, foodsStatus } = await import('./foodDb');
    expect(foodsStatus()).toBe('idle');
    await Promise.all([preloadFoods(), preloadFoods()]);
    expect(fetches).toBe(1);
    expect(foodsStatus()).toBe('ready');
  });
  it('a saved copy is used at once and replaced when the fresh load finishes', async () => {
    store['claww.foodList.v2'] = JSON.stringify({ at: 1, foods: [savedFood] });
    let open!: () => void;
    gate = new Promise<void>((r) => { open = r; });
    const { preloadFoods, foodsStatus, loadFoods } = await import('./foodDb');
    const p = preloadFoods();
    await new Promise((r) => setTimeout(r, 20));
    expect(foodsStatus()).toBe('ready');
    expect((await loadFoods()).map((f) => f.name)).toEqual(['Saved paneer']);
    open();
    await p;
    expect((await loadFoods()).map((f) => f.name)).toEqual(['Fresh dal']);
    expect(JSON.parse(store['claww.foodList.v2']).foods[0].name).toBe('Fresh dal');
  });
  it('a failed load keeps the saved copy', async () => {
    store['claww.foodList.v2'] = JSON.stringify({ at: 1, foods: [savedFood] });
    fail = true;
    const { preloadFoods, foodsStatus, loadFoods } = await import('./foodDb');
    await preloadFoods();
    expect(foodsStatus()).toBe('ready');
    expect((await loadFoods()).map((f) => f.name)).toEqual(['Saved paneer']);
  });
  it('a failed load with nothing saved is an error', async () => {
    fail = true;
    const { preloadFoods, foodsStatus } = await import('./foodDb');
    await preloadFoods();
    expect(foodsStatus()).toBe('error');
  });
});
