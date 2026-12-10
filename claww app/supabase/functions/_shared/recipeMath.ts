// A dish is a breakdown: ingredients with grams. Its nutrition is the sum, never typed in.
// Dependency-free so the app, the functions and the seed build can share it.
export type Nutrients = Record<string, number | null>;
/** How a row is cooked (optional column `method` in breakdowns.csv). */
export type CookMethod = 'boiled' | 'steamed' | 'fried' | 'syrup' | 'none';
export type BreakdownItem = { name?: string; grams: number; per100: Nutrients | null | undefined; method?: CookMethod | null };

const round = (v: number) => Math.round(v * 100) / 100;

/** Dry grains and pulses swell in water: cooked weight is raw weight times this (the pre-review's table). */
const YIELD: { re: RegExp; boiled: number }[] = [
  { re: /dal|lentil|moong|urad|masoor|toor/i, boiled: 3.0 },
  { re: /chana|chickpea|rajma|kidney|bean/i, boiled: 2.5 },
  { re: /rice, |^rice$|basmati/i, boiled: 2.8 },
  { re: /poha/i, boiled: 2.0 },
  { re: /rava|semolina|dalia|oats|sabudana/i, boiled: 2.5 },
  { re: /vermicelli|noodle|pasta/i, boiled: 2.2 },
];
/** Steamed batter (idli, dhokla) is already wet: about 1.1x; dry rice and dal ground into batter is about 2.2x. */
const STEAMED_BATTER = 1.1;
const STEAMED_FROM_DRY = 2.2;
const FRIED_WATER_LOSS = 0.9;
const FRIED_ABSORBS = 0.12; // oil absorbed, 8-15 % of the item weight
const SYRUP_ABSORBS = 0.45; // 40-50 % of the syrup

/** Multiplier for one ingredient: 2.8 for rice, 3 for dal, and so on. `undefined` means use the method's default. */
export function yieldHint(ingredient: string, method: CookMethod, batter = false): number | undefined {
  if (method === 'steamed') return batter && /rice|dal|urad|moong|rava|oats/i.test(ingredient) ? STEAMED_FROM_DRY : undefined;
  if (method !== 'boiled') return undefined;
  return YIELD.find((y) => y.re.test(ingredient))?.boiled;
}

/** Weight of `rawGrams` after cooking. Boiled grain 2.8x by default, steamed batter 1.1x, fried loses a little water. */
export function cookedYield(method: CookMethod | string | null | undefined, rawGrams: number, hint?: number): number {
  switch (method) {
    case 'boiled': return rawGrams * (hint ?? 2.8);
    case 'steamed': return rawGrams * (hint ?? STEAMED_BATTER);
    case 'fried': return rawGrams * (hint ?? FRIED_WATER_LOSS);
    default: return rawGrams;
  }
}

/**
 * Grams of oil (fried) or syrup (syrup) that end up in the food, from what was used. A fried item soaks up 8-15 % of its own
 * weight (default 12 %), never more than the oil in the pan; a syrup sweet keeps 40-50 % of the syrup (default 45 %).
 */
export function absorbedFat(method: CookMethod | string | null | undefined, usedGrams: number, itemGrams: number, hint?: number): number {
  if (method === 'fried') return Math.min(usedGrams, itemGrams * (hint ?? FRIED_ABSORBS));
  if (method === 'syrup') return usedGrams * (hint ?? SYRUP_ABSORBS);
  return usedGrams;
}

/** What each row contributes once cooked: the weight it adds to the finished dish and the grams of it that are eaten. */
export function finishedWeights(items: BreakdownItem[], hints: (number | undefined)[] = []): { weight: number; eaten: number }[] {
  const isFat = (it: BreakdownItem) => Number(it.per100?.fat) >= 95 || Number(it.per100?.fat_100g) >= 95;
  const absorbs = (it: BreakdownItem) => (it.method === 'fried' && isFat(it)) || it.method === 'syrup';
  const itemGrams = items.reduce((a, it) => a + (absorbs(it) ? 0 : it.grams), 0);
  return items.map((it, i) => {
    if (absorbs(it)) { const g = absorbedFat(it.method, it.grams, itemGrams, hints[i]); return { weight: g, eaten: g }; }
    return { weight: cookedYield(it.method, it.grams, hints[i]), eaten: it.grams };
  });
}

/**
 * Sums the items. perServing is for servingG grams of the finished dish; per100g is per 100 g of it. A row's `method`
 * (boiled, steamed, fried, syrup) changes how much it weighs once cooked and, for frying oil and syrup, how much of it is eaten;
 * rows without one count their grams as before. A nutrient any ingredient lacks stays null (never guessed). An ingredient
 * with no nutrition row throws, named.
 */
export function breakdownNutrition(items: BreakdownItem[], servingG: number, hints: (number | undefined)[] = []): { perServing: Nutrients; per100g: Nutrients } {
  if (!(servingG > 0)) throw new Error('servingG must be above 0');
  const total: Record<string, number> = {};
  const missing = new Set<string>();
  const fw = finishedWeights(items, hints);
  let grams = 0;
  items.forEach((it, i) => {
    if (!it.per100) throw new Error(`Unknown ingredient: ${it.name ?? '(unnamed)'}`);
    grams += fw[i].weight;
    for (const [k, v] of Object.entries(it.per100)) {
      if (v === null || v === undefined) { missing.add(k); continue; }
      total[k] = (total[k] ?? 0) + (v * fw[i].eaten) / 100;
    }
  });
  if (grams <= 0) throw new Error('A breakdown needs at least one ingredient with grams');
  const perServing: Nutrients = {};
  const per100g: Nutrients = {};
  const keys = new Set([...Object.keys(total), ...missing]);
  for (const k of keys) {
    const ok = !missing.has(k);
    perServing[k] = ok ? round(((total[k] ?? 0) * servingG) / grams) : null;
    per100g[k] = ok ? round(((total[k] ?? 0) * 100) / grams) : null;
  }
  return { perServing, per100g };
}
