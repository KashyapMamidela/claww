// R27: the quick chips on the describe screen. Each one is split into its foods and every food is looked up in the
// food database, so a chip opens the meal editor with real numbers and never needs a model to guess.

import type { DietaryRestriction } from './data';
import { resolveFood } from './foodLookup';
import type { Food, Resolved } from './foodLookup';

export interface Suggestion {
  label: string;
  violates: DietaryRestriction[];
}

export const SUGGESTIONS: Record<string, Suggestion[]> = {
  Breakfast: [
    { label: '2 idli with sambar', violates: [] },
    { label: '2 egg omelette and toast', violates: ['vegan', 'vegetarian', 'gluten_free'] },
    { label: 'Masala dosa', violates: [] },
    { label: 'Poha', violates: [] },
    { label: 'Oats with milk', violates: ['vegan', 'dairy_free', 'gluten_free'] },
    { label: 'Chai and 2 biscuits', violates: ['vegan', 'dairy_free', 'gluten_free'] },
  ],
  Lunch: [
    { label: 'Dal, rice and sabzi', violates: [] },
    { label: '2 roti with paneer curry', violates: ['vegan', 'dairy_free', 'gluten_free'] },
    { label: 'Chicken curry and rice', violates: ['vegetarian', 'vegan'] },
    { label: 'Rajma chawal', violates: [] },
    { label: 'Curd rice', violates: ['vegan', 'dairy_free'] },
    { label: 'Veg biryani and raita', violates: ['vegan', 'dairy_free'] },
  ],
  Snack: [
    { label: 'Chai and samosa', violates: ['vegan', 'dairy_free', 'gluten_free'] },
    { label: 'Banana', violates: [] },
    { label: 'Roasted chana', violates: [] },
    { label: 'Protein shake', violates: [] },
    { label: 'Handful of peanuts', violates: ['nut_allergy'] },
  ],
  Dinner: [
    { label: '2 roti with dal', violates: ['gluten_free'] },
    { label: 'Chicken curry and 2 roti', violates: ['vegetarian', 'vegan', 'gluten_free'] },
    { label: 'Khichdi with curd', violates: ['vegan', 'dairy_free'] },
    { label: 'Egg curry and rice', violates: ['vegetarian', 'vegan'] },
    { label: 'Paneer bhurji and roti', violates: ['vegan', 'dairy_free', 'gluten_free'] },
  ],
};


/** The parts of a chip label: "Dal, rice and sabzi" -> ["Dal", "rice", "sabzi"]; "Chai and 2 biscuits" -> ["Chai", "2 biscuits"]. */
export function chipParts(label: string): string[] {
  return label.split(/\s*(?:,|\band\b|\bwith\b)\s*/i).map((p) => p.trim()).filter(Boolean);
}

/** Every part of the label resolved to a food, or null when any part is not in the database. */
export function resolveChip(label: string, foods: Food[]): Resolved[] | null {
  const out: Resolved[] = [];
  for (const part of chipParts(label)) {
    const r = resolveFood(foods, part);
    if (!r) return null;
    out.push(r);
  }
  return out;
}
