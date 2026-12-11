// Plan 6 task 3: turns what each logging path already has (a food, a scanned item, a logged meal) into the editor's draft.
// Pure: no React Native, no Supabase.

import { defaultUnit, gramsFor, nutrientsFor, unitsFor, type Food } from './foodLookup';
import type { ScanItem } from './engine';
import { isEstimateFood } from './mealCheckLogic';
import type { DraftItem, DraftMealType, MealDraft } from './mealDraft';

const round1 = (n: number) => Math.round(n * 10) / 10;

export function foodToDraftItem(food: Food, quantity: number, unit: string | undefined, key: string): DraftItem {
  const u = unit ?? defaultUnit(food).unit;
  return { key, foodId: food.id, name: food.name, quantity, unit: u, grams: round1(gramsFor(food, quantity, u)), per100: nutrientsFor(food, 100), estimated: false };
}

/** A scanned item. No matched food means no numbers: the editor asks for the food instead of counting it as zero (D3). */
export function scanItemToDraft(i: ScanItem): DraftItem {
  if (!i.food) return { key: i.key, foodId: null, name: i.heard, quantity: i.qty, unit: i.unit, grams: i.grams, per100: null, estimated: true, ...(i.choices?.length ? { choices: i.choices } : {}) };
  return { key: i.key, foodId: i.food.id, name: i.food.name, quantity: i.qty, unit: i.unit, grams: i.grams, per100: nutrientsFor(i.food as unknown as Food, 100), estimated: isEstimateFood(i.food), ...(i.check ? { check: true } : {}), ...(i.choices?.length ? { choices: i.choices } : {}) };
}

export function newDraft(p: { name: string; mealType: DraftMealType; source: MealDraft['source']; items: DraftItem[]; at?: Date; photoUri?: string | null; id?: string }): MealDraft {
  return { id: p.id, name: p.name, mealType: p.mealType, at: toLocalIso(p.at ?? new Date()), servings: 1, photoUri: p.photoUri ?? null, items: p.items, source: p.source };
}

export function toLocalIso(d: Date): string {
  const z = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`;
}

/** The word to search with for an item that matched nothing: the longest word of its name that is not a plain count word ("chicken pieces" -> "chicken"). */
export function searchWordFor(name: string): string {
  const skip = new Set(['pieces', 'piece', 'slices', 'slice', 'cooked', 'fried', 'sliced', 'chopped', 'with', 'and', 'the']);
  const words = name.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2 && !skip.has(w));
  return words.sort((a, b) => b.length - a.length)[0] ?? name;
}

/** A spice or herb the user can skip without it changing the meal: shown as "Herb or spice, skip it" (R24). */
export const SKIP_WORDS = ['coriander', 'cilantro', 'curry leaves', 'mint', 'parsley', 'garnish', 'herb', 'spice', 'chilli flakes', 'pepper', 'salt', 'masala'];
export const looksLikeHerb = (name: string): boolean => SKIP_WORDS.some((w) => name.toLowerCase().includes(w));

/** A logged meal as a draft: the same meal type, time and name it was saved with (D9), its lines as items. */
export function draftFromLog(meal: { id: string; description: string; meal_type: DraftMealType | null; logged_at: string }, items: ScanItem[]): MealDraft {
  return newDraft({ id: meal.id, name: meal.description, mealType: meal.meal_type ?? 'Snack', source: 'edit', items: items.map(scanItemToDraft), at: new Date(meal.logged_at) });
}

/** Where a food's amount starts: what was logged last time (3 roti if they always log 3), else the usual start. */
export function startAmount(food: Food, last: { qty: number; unit: string } | null): { qty: number; unit: string } {
  if (last && last.qty > 0 && unitsFor(food).some((x) => x.unit === last.unit)) return { qty: last.qty, unit: last.unit };
  const def = defaultUnit(food);
  return { qty: def.unit === 'g' ? 100 : 1, unit: def.unit };
}
