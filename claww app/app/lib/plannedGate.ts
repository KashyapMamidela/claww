// Plan 6 task 4 (R58): the one place that decides whether a planned meal may be logged in one tap, and opens the editor
// with the portions shown when it may not.

import type { PlannedMeal } from './engine';
import { loadFoods } from './foodDb';
import { defaultUnit } from './foodLookup';
import { foodToDraftItem, newDraft } from './draftBuild';
import { setEditorSession } from './mealEditorSession';
import { mealTitle } from './mealPlanMeal';
import { portionProblem } from './plannedPortion';
import type { DraftItem, DraftMealType } from './mealDraft';

export async function plannedPortionsOk(m: PlannedMeal): Promise<boolean> {
  const foods = await loadFoods().catch(() => []);
  const defaults = new Map(foods.map((f) => [f.name.toLowerCase(), defaultUnit(f).grams]));
  return portionProblem(m.items.map((i) => ({ food: i.food, grams: i.grams })), defaults) === null;
}

/** Opens the editor on a planned meal's items, as planned, for the person to check and save. */
export async function openPlannedInEditor(m: PlannedMeal, push: (path: '/meal-editor') => void): Promise<void> {
  const foods = await loadFoods().catch(() => []);
  const byName = new Map(foods.map((f) => [f.name.toLowerCase(), f]));
  const items: DraftItem[] = m.items.map((i, n) => {
    const food = byName.get(i.food.toLowerCase());
    if (food) return { ...foodToDraftItem(food, i.qty, i.unit, `p${n}`), grams: i.grams };
    return { key: `p${n}`, foodId: null, name: i.food, quantity: i.qty, unit: i.unit, grams: i.grams, per100: null, estimated: true };
  });
  const mealType = (m.meal.charAt(0).toUpperCase() + m.meal.slice(1)) as DraftMealType;
  setEditorSession({ draft: newDraft({ name: mealTitle(m), mealType, source: 'planned', items }) });
  push('/meal-editor');
}
