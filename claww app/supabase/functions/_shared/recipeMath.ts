// A dish is a breakdown: ingredients with grams. Its nutrition is the sum, never typed in.
// Dependency-free so the app, the functions and the seed build can share it.
export type Nutrients = Record<string, number | null>;
export type BreakdownItem = { name?: string; grams: number; per100: Nutrients | null | undefined };

const round = (v: number) => Math.round(v * 100) / 100;

/**
 * Sums the items. perServing is for servingG grams (the whole breakdown scaled to it); per100g is per 100 g of the
 * breakdown. A nutrient any ingredient lacks stays null (never guessed). An ingredient with no nutrition row throws, named.
 */
export function breakdownNutrition(items: BreakdownItem[], servingG: number): { perServing: Nutrients; per100g: Nutrients } {
  if (!(servingG > 0)) throw new Error('servingG must be above 0');
  const total: Record<string, number> = {};
  const missing = new Set<string>();
  let grams = 0;
  for (const it of items) {
    if (!it.per100) throw new Error(`Unknown ingredient: ${it.name ?? '(unnamed)'}`);
    grams += it.grams;
    for (const [k, v] of Object.entries(it.per100)) {
      if (v === null || v === undefined) { missing.add(k); continue; }
      total[k] = (total[k] ?? 0) + (v * it.grams) / 100;
    }
  }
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
