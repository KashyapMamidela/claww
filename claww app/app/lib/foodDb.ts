// NG PHASE 4: the food database in the app. Loads foods and their units from Supabase (read-only for
// signed-in users), keeps the 200 most-used on the phone so search works offline, and counts uses so the
// favourites stay in that set. The search, units and nutrient maths are in lib/foodLookup.ts.

import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { supabase } from './supabase';
import { fetchAllPages } from './paging';
import { withoutRetired } from './retired';
import { chooseFoodList, pickCacheSet, resolveFood, searchFoods, type Food, type Resolved } from './foodLookup';

const CACHE_KEY = 'claww.foodCache.v1';
const USE_KEY = 'claww.foodUses.v1';
const CACHE_SIZE = 200;
const LIST_KEY = 'claww.foodList.v2';

interface CacheShape {
  at: number;
  foods: Food[];
}

let memory: Food[] | null = null;
let uses: Record<number, number> | null = null;

async function readUses(): Promise<Record<number, number>> {
  if (uses) return uses;
  try {
    const raw = await AsyncStorage.getItem(USE_KEY);
    uses = raw ? (JSON.parse(raw) as Record<number, number>) : {};
  } catch {
    uses = {};
  }
  return uses;
}

/** Count one use of a food (when a meal is logged from it), so it stays in the on-phone set. */
export async function recordFoodUse(foodId: number): Promise<void> {
  const counts = await readUses();
  counts[foodId] = (counts[foodId] ?? 0) + 1;
  try {
    await AsyncStorage.setItem(USE_KEY, JSON.stringify(counts));
  } catch {
    // The count is a nicety; losing one is fine.
  }
}

interface FoodRow {
  id: number; name: string; aliases: string[] | null; kind: 'ingredient' | 'dish'; cuisine: string | null;
  diet: Food['diet']; jain_ok: boolean | null; kcal_100g: number; protein_100g: number; carbs_100g: number; fat_100g: number;
  fibre_100g: number | null; iron_mg_100g: number | null; calcium_mg_100g: number | null; vitc_mg_100g: number | null;
  b12_ug_100g: number | null; sodium_mg_100g: number | null; sugar_100g: number | null; cost_inr_100g: number | null;
  reviewed_by: string | null;
  retired?: boolean | null;
  food_units: { unit: string; grams: number; is_default: boolean | null }[] | null;
}

const COLUMNS =
  'id, name, aliases, kind, cuisine, diet, jain_ok, kcal_100g, protein_100g, carbs_100g, fat_100g, fibre_100g, iron_mg_100g, ' +
  'calcium_mg_100g, vitc_mg_100g, b12_ug_100g, sodium_mg_100g, sugar_100g, cost_inr_100g, reviewed_by, food_units(unit, grams, is_default)';

function toFood(r: FoodRow): Food {
  return {
    id: r.id, name: r.name, aliases: r.aliases ?? [], kind: r.kind, cuisine: r.cuisine, diet: r.diet, jainOk: !!r.jain_ok,
    kcal100g: Number(r.kcal_100g), protein100g: Number(r.protein_100g), carbs100g: Number(r.carbs_100g), fat100g: Number(r.fat_100g),
    fibre100g: nz(r.fibre_100g), ironMg100g: nz(r.iron_mg_100g), calciumMg100g: nz(r.calcium_mg_100g), vitcMg100g: nz(r.vitc_mg_100g),
    b12Ug100g: nz(r.b12_ug_100g), sodiumMg100g: nz(r.sodium_mg_100g), sugar100g: nz(r.sugar_100g), costInr100g: nz(r.cost_inr_100g),
    units: (r.food_units ?? []).map((u) => ({ unit: u.unit, grams: Number(u.grams), isDefault: !!u.is_default })),
    reviewed: r.reviewed_by !== null,
  };
}

const nz = (v: number | null): number | null => (v === null || v === undefined ? null : Number(v));

async function readCache(): Promise<CacheShape | null> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as CacheShape) : null;
  } catch {
    return null;
  }
}

/**
 * v2 plan 3 (R55): every food when online, fetched fresh whenever the in-memory list is empty (the table is small). The 200
 * most-used foods kept on the phone are only the offline fallback; using them while online hid everything else after a restart.
 * An empty table is a normal answer until the seed is applied, not an error.
 */
let fallback: { foods: Food[]; at: number } | null = null;
const RETRY_AFTER_MS = 30_000;

export async function loadFoods(): Promise<Food[]> {
  if (memory) return memory;
  // Offline: don't hammer the network on every keystroke; try the full list again after a short pause.
  if (fallback && Date.now() - fallback.at < RETRY_AFTER_MS) return fallback.foods;
  return (await fetchFoods()).foods;
}

/** Reads the whole table from Supabase (or the offline fallback). `online` says whether the fresh read worked. */
async function fetchFoods(): Promise<{ foods: Food[]; online: boolean }> {
  // Retired rows (junk combinations, merged duplicates) stay in the table but are hidden here. An older database has no column yet.
  // Supabase returns 1,000 rows per request at most, so the table is read in pages (name is unique, so the order is stable).
  const readAll = (cols: string) => fetchAllPages<FoodRow>((from, to) => supabase.from('foods').select(cols).order('name').range(from, to) as unknown as PromiseLike<{ data: FoodRow[] | null; error: unknown }>);
  let res = await readAll(COLUMNS + ', retired');
  if (res.error) res = await readAll(COLUMNS);
  const { data, error } = res;
  const online = !error && data ? withoutRetired(data as unknown as FoodRow[]).map(toFood) : null;
  const cached = online ? null : (await readCache())?.foods ?? null;
  const foods = chooseFoodList({ online, cached });
  if (!online) {
    fallback = { foods, at: Date.now() };
    return { foods, online: false };
  }
  fallback = null;
  memory = online;
  try {
    const keep = pickCacheSet(online, await readUses(), CACHE_SIZE);
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), foods: keep } satisfies CacheShape));
  } catch {
    // No cache is fine; the next start fetches again.
  }
  return { foods: online, online: true };
}

// Plan 6 task 1: the full list is saved too, so the first search after a cold start has every food at once.
// shortcut: one AsyncStorage value of about 1-2 MB; if Android refuses to read it back, the load just runs fresh.
let status: 'idle' | 'loading' | 'ready' | 'error' = 'idle';
let started: Promise<void> | null = null;

export function foodsStatus(): typeof status {
  return status;
}

export function preloadFoods(): Promise<void> {
  if (started) return started;
  status = 'loading';
  started = (async () => {
    try {
      const raw = await AsyncStorage.getItem(LIST_KEY);
      const saved = raw ? (JSON.parse(raw) as CacheShape).foods : null;
      if (saved?.length && !memory) {
        memory = saved;
        status = 'ready';
      }
    } catch {
      // An unreadable saved copy is the same as none.
    }
    const had = memory;
    memory = had; // the saved copy answers searches until the fresh read replaces it
    const fresh = await fetchFoods().catch(() => ({ foods: [] as Food[], online: false }));
    if (fresh.online) {
      status = 'ready';
      try {
        await AsyncStorage.setItem(LIST_KEY, JSON.stringify({ at: Date.now(), foods: fresh.foods } satisfies CacheShape));
      } catch {
        // Too big or storage full: the next start loads fresh.
      }
    } else if (had) {
      memory = had; // a failed load keeps the saved copy
      status = 'ready';
    } else {
      status = fresh.foods.length ? 'ready' : 'error';
    }
  })();
  return started;
}

let firstSearchLogged = false;
export async function searchFoodDb(query: string, limit = 8): Promise<Food[]> {
  const t0 = Date.now();
  const r = searchFoods(await loadFoods(), query, limit, await readUses());
  if (__DEV__ && !firstSearchLogged) {
    firstSearchLogged = true;
    console.log(`[perf] first food search ${Date.now() - t0} ms (${foodsStatus()})`);
  }
  return r;
}

export async function resolveFoodDb(input: string): Promise<Resolved | null> {
  return resolveFood(await loadFoods(), input, await readUses());
}

/** Asks the breakdown-food function to build a food from its ingredients. The numbers come from the foods table, never the model. */
export async function breakDownFood(query: string): Promise<{ ok: true; saved: boolean; message?: string } | { ok: false; offline?: boolean; message: string }> {
  const net = await NetInfo.fetch().catch(() => null);
  if (net && net.isConnected === false) return { ok: false, offline: true, message: 'Breaking a food down needs a connection. You can add your own instead.' };
  try {
    const { data, error } = await supabase.functions.invoke('breakdown-food', { body: { query } });
    if (error) return { ok: false, message: "We couldn't break that one down. Try again, or add your own." };
    if (data?.saved) {
      clearFoodMemory();
      return { ok: true, saved: true };
    }
    return { ok: true, saved: false, message: data?.reason ?? (data?.duplicate ? 'We already have that one.' : undefined) };
  } catch {
    return { ok: false, message: "We couldn't break that one down. Try again, or add your own." };
  }
}

/** Forget the in-memory copy (sign-out, or after a seed change in development). */
export function clearFoodMemory(): void {
  memory = null;
  fallback = null;
  started = null;
  status = 'idle';
}
