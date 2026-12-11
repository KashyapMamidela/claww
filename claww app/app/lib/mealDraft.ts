// Plan 6 task 2: one meal draft for every logging path (scan, search, describe, planned, usual, edit). Pure: no React Native,
// no Supabase. Every number comes from the food database's per-100 g values; an item with no match has no numbers, so the
// total says "incomplete" instead of quietly counting it as zero (D3).

import type { Nutrients } from './foodLookup';

export type DraftMealType = 'Breakfast' | 'Lunch' | 'Snack' | 'Dinner';

export interface DraftItem {
  key: string;
  foodId: number | null;
  name: string;
  quantity: number;
  unit: string;
  grams: number;
  /** Nutrients per 100 g (grams = 100), or null when the food is not matched yet. */
  per100: Nutrients | null;
  estimated: boolean;
  /** The scanner swapped in a food this person can eat for one they cannot (R26): the editor says "check this". */
  check?: boolean;
  /** Look-alike foods to switch to with one tap (names). */
  choices?: string[];
}

export interface MealDraft {
  id?: string;
  name: string;
  mealType: DraftMealType;
  /** ISO local time the meal was eaten. */
  at: string;
  servings: number;
  photoUri?: string | null;
  items: DraftItem[];
  source: 'scan' | 'search' | 'describe' | 'planned' | 'usual' | 'edit';
  style?: 'home' | 'restaurant';
  oil?: 'less' | 'normal' | 'more';
}

export interface MealLogInsert {
  description: string;
  mealType: DraftMealType;
  loggedAt: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fats_g: number;
  items: { food: string; unit: string; qty: number; grams: number }[];
  nutrients: Record<string, number | null>;
  incomplete: boolean;
}

const KEYS = ['kcal', 'proteinG', 'carbsG', 'fatG', 'fibreG', 'ironMg', 'calciumMg', 'vitcMg', 'b12Ug', 'sodiumMg', 'sugarG', 'costInr'] as const;
const OPTIONAL = new Set(['fibreG', 'ironMg', 'calciumMg', 'vitcMg', 'b12Ug', 'sodiumMg', 'sugarG', 'costInr']);

const round1 = (n: number) => Math.round(n * 10) / 10;

export function itemNutrients(i: DraftItem): Nutrients | null {
  if (!i.per100) return null;
  const f = i.grams / 100;
  const out = { grams: i.grams } as Record<string, number | null>;
  for (const k of KEYS) {
    const v = (i.per100 as unknown as Record<string, number | null>)[k];
    out[k] = v === null || v === undefined ? (OPTIONAL.has(k) ? null : 0) : round1(v * f);
  }
  return out as unknown as Nutrients;
}

export function draftTotals(d: MealDraft): { totals: Nutrients; incomplete: boolean; missing: string[] } {
  const sum = { grams: 0 } as Record<string, number | null>;
  for (const k of KEYS) sum[k] = OPTIONAL.has(k) ? null : 0;
  const missing: string[] = [];
  for (const i of d.items) {
    const n = itemNutrients(i);
    if (!n) {
      missing.push(i.name);
      continue;
    }
    sum.grams = (sum.grams as number) + n.grams;
    for (const k of KEYS) {
      const v = (n as unknown as Record<string, number | null>)[k];
      if (v === null) continue;
      sum[k] = ((sum[k] as number | null) ?? 0) + v;
    }
  }
  const s = d.servings > 0 ? d.servings : 1;
  sum.grams = Math.round((sum.grams as number) * s);
  for (const k of KEYS) if (sum[k] !== null) sum[k] = round1((sum[k] as number) * s);
  return { totals: sum as unknown as Nutrients, incomplete: missing.length > 0, missing };
}

const withItems = (d: MealDraft, items: DraftItem[]): MealDraft => ({ ...d, items });

/** Sets how much of an item there is. A new unit needs its grams per unit; without it the grams per unit stay as they were. */
export function setItemQuantity(d: MealDraft, key: string, quantity: number, unit?: string, gramsPerUnit?: number): MealDraft {
  return withItems(
    d,
    d.items.map((i) => {
      if (i.key !== key) return i;
      const per = gramsPerUnit ?? (i.quantity > 0 ? i.grams / i.quantity : 1);
      const q = Math.max(0, quantity);
      return { ...i, quantity: q, unit: unit ?? i.unit, grams: Math.round(q * per * 10) / 10 };
    })
  );
}

/** A small correction: more or less of one item, by grams (the editor's -10 / +10). Never below zero. */
export function nudgeGrams(d: MealDraft, key: string, delta: number): MealDraft {
  return withItems(
    d,
    d.items.map((i) => {
      if (i.key !== key) return i;
      const grams = Math.max(0, i.grams + delta);
      const quantity = i.unit === 'g' ? grams : i.grams > 0 ? round1((i.quantity * grams) / i.grams) : i.quantity;
      return { ...i, grams, quantity };
    })
  );
}

const HALF_UNITS = /bowl|katori|cup|glass|plate|tbsp|tsp|spoon|scoop|ladle|serving/i;

/** How much one tap on + or - changes an item, in its own unit: 1 for pieces (roti, idli, egg), a half for bowls and cups, 10 for grams. */
export function stepFor(unit: string): number {
  const u = unit.trim().toLowerCase();
  if (u === 'g' || u === 'ml') return 10;
  return HALF_UNITS.test(u) ? 0.5 : 1;
}

/** One tap of the item's stepper: +1 or -1 step in its own unit. Never below one step (removing is a separate action). */
export function stepItem(d: MealDraft, key: string, dir: 1 | -1): MealDraft {
  const item = d.items.find((i) => i.key === key);
  if (!item) return d;
  const step = stepFor(item.unit);
  return setItemQuantity(d, key, Math.max(step, round1(item.quantity + dir * step)));
}

/** "I ate half" / "I shared it": every item scaled by the same factor. */
export function scaleItems(d: MealDraft, factor: number): MealDraft {
  return withItems(d, d.items.map((i) => ({ ...i, quantity: round1(i.quantity * factor), grams: round1(i.grams * factor) })));
}

export const addItem = (d: MealDraft, item: DraftItem): MealDraft => withItems(d, [...d.items, item]);
export const removeItem = (d: MealDraft, key: string): MealDraft => withItems(d, d.items.filter((i) => i.key !== key));

const SAUCY = /curry|biryani|masala|gravy|korma|kurma|sabzi|sabji|bhaji|dal|dhal|sambar|rasam|chole|rajma|kootu|poriyal|fry/i;
const FAT_ONLY: Nutrients = { grams: 100, kcal: 900, proteinG: 0, carbsG: 0, fatG: 100, fibreG: null, ironMg: null, calciumMg: null, vitcMg: null, b12Ug: null, sodiumMg: null, sugarG: null, costInr: null };
const TSP_PER_BOWL: Record<NonNullable<MealDraft['oil']>, number> = { less: 1, normal: 2, more: 3 };

/**
 * Restaurant style adds 25 % more fat on curries and biryani (as its own line); the oil chip adds 1 / 2 / 3 tsp per small bowl
 * (150 g) of curry or sabzi, also as its own "Oil" line. Re-applying replaces both lines, never stacks them.
 */
export function applyStyle(d: MealDraft, style: NonNullable<MealDraft['style']>, oil: NonNullable<MealDraft['oil']>): MealDraft {
  const base = d.items.filter((i) => i.key !== 'style-fat' && i.key !== 'oil');
  const saucy = base.filter((i) => i.per100 && SAUCY.test(i.name));
  const extra: DraftItem[] = [];
  if (style === 'restaurant') {
    const fat = saucy.reduce((a, i) => a + ((i.per100?.fatG ?? 0) * i.grams) / 100, 0) * 0.25;
    if (fat > 0) extra.push({ key: 'style-fat', foodId: null, name: 'Restaurant fat (estimated)', quantity: round1(fat), unit: 'g', grams: round1(fat), per100: FAT_ONLY, estimated: true });
  }
  const bowls = saucy.reduce((a, i) => a + i.grams / 150, 0);
  if (bowls > 0 && oil !== 'normal') {
    // "normal" is what the dish's own recipe already carries; less and more change it by the tsp per bowl.
    const tsp = TSP_PER_BOWL[oil] - TSP_PER_BOWL.normal;
    const grams = Math.abs(tsp) * 5 * bowls;
    if (tsp > 0) extra.push({ key: 'oil', foodId: null, name: 'Oil', quantity: round1(grams / 5), unit: 'tsp', grams: round1(grams), per100: { ...FAT_ONLY, kcal: 884 }, estimated: true });
  }
  return { ...d, style, oil, items: [...base, ...extra] };
}

export function toMealLog(d: MealDraft): MealLogInsert {
  const { totals, incomplete } = draftTotals(d);
  const s = d.servings > 0 ? d.servings : 1;
  const nutrients: Record<string, number | null> = {};
  for (const k of ['fibreG', 'ironMg', 'calciumMg', 'vitcMg', 'b12Ug', 'sodiumMg'] as const) nutrients[k] = (totals as unknown as Record<string, number | null>)[k];
  return {
    description: d.name,
    mealType: d.mealType,
    loggedAt: d.at,
    calories: Math.round(totals.kcal),
    protein_g: Math.round(totals.proteinG),
    carbs_g: Math.round(totals.carbsG),
    fats_g: Math.round(totals.fatG),
    items: d.items.filter((i) => i.per100).map((i) => ({ food: i.name, unit: i.unit, qty: round1(i.quantity * s), grams: Math.round(i.grams * s) })),
    nutrients,
    incomplete,
  };
}

/** Home or Restaurant, and how much oil, only matter for curries, sabzi, dal and biryani. */
export const needsOilChoice = (d: MealDraft): boolean => d.items.some((i) => i.per100 && i.key !== 'oil' && SAUCY.test(i.name));

const MICROS = [['fibreG', 'Fibre', 'g'], ['ironMg', 'Iron', 'mg'], ['calciumMg', 'Calcium', 'mg'], ['vitcMg', 'Vit C', 'mg'], ['b12Ug', 'B12', 'µg'], ['sodiumMg', 'Sodium', 'mg']] as const;
type MicroKey = (typeof MICROS)[number][0];
/** Micronutrients that matter: at least 1 % of the day's target (so "Sodium 0.8 mg" stays out). */
export function visibleMicros(totals: Record<MicroKey, number | null>, targets: Record<MicroKey, number>) {
  return MICROS.filter(([k]) => (totals[k] ?? 0) >= targets[k] * 0.01).map(([key, label, unit]) => ({ key, label, unit, value: totals[key] as number }));
}
