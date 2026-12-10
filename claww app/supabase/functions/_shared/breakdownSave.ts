// Task 6b: what happens to a breakdown the model made for something nobody had logged before. Pure, so Vitest and the
// Edge Function run the same file. The model only names ingredients; every number comes from breakdownNutrition.
import { breakdownNutrition } from './recipeMath.ts';
import { normalise, type ScanItem } from './scanMath.ts';

export const PUBLIC_CONFIDENCE = 0.6;

export type SaveDecision = { action: 'save' | 'duplicate'; visibility: 'public' | 'private'; source: 'breakdown'; confidence: 'estimated' };

/** Public only when every ingredient is a known food and the model is at least 0.6 sure; otherwise private to the user. */
export function decideSave(a: { name: string; modelConfidence: number; allMatched: boolean; existingNames: string[] }): SaveDecision {
  const taken = new Set(a.existingNames.map(normalise));
  return {
    action: taken.has(normalise(a.name)) ? 'duplicate' : 'save',
    visibility: a.allMatched && a.modelConfidence >= PUBLIC_CONFIDENCE ? 'public' : 'private',
    source: 'breakdown',
    confidence: 'estimated',
  };
}

const round = (v: number | null) => (v === null ? null : Math.round(v * 100) / 100);

/** The rows to insert for a dish: the food, its one default serving, and its ingredients. reviewed_by is never set here. */
export function foodInsertFor(name: string, items: ScanItem[], opts: { userId: string; visibility: 'public' | 'private' }) {
  const unknown = items.find((i) => !i.food);
  if (unknown) throw new Error(`Unknown ingredient: ${unknown.heard}`);
  const total = items.reduce((a, i) => a + i.grams, 0);
  const { per100g } = breakdownNutrition(
    items.map((i) => {
      const f = i.food!;
      return { name: f.name, grams: i.grams, per100: { kcal: f.kcal100g, protein: f.protein100g, carbs: f.carbs100g, fat: f.fat100g, fibre: f.fibre100g, iron: f.ironMg100g, calcium: f.calciumMg100g, vitc: f.vitcMg100g, b12: f.b12Ug100g, sodium: f.sodiumMg100g } };
    }),
    total
  );
  return {
    food: {
      name, kind: 'dish' as const, aliases: [] as string[], source: 'breakdown', source_ref: 'Built from ingredients by a model-named breakdown; estimated', confidence: 'estimated', state: 'cooked',
      visibility: opts.visibility, created_by: opts.userId, reviewed_by: undefined,
      kcal_100g: round(per100g.kcal) ?? 0, protein_100g: round(per100g.protein) ?? 0, carbs_100g: round(per100g.carbs) ?? 0, fat_100g: round(per100g.fat) ?? 0,
      fibre_100g: round(per100g.fibre), iron_mg_100g: round(per100g.iron), calcium_mg_100g: round(per100g.calcium), vitc_mg_100g: round(per100g.vitc),
      b12_ug_100g: round(per100g.b12), sodium_mg_100g: round(per100g.sodium),
    },
    units: [{ unit: 'serving', grams: Math.round(total), is_default: true }],
    dishItems: items.map((i) => ({ item_id: i.food!.id, grams: i.grams })),
  };
}
