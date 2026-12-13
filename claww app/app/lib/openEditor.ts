// Plan 6: opens the one meal editor for a logged meal. The other paths (scan, search, describe, planned) call
// setEditorSession with their own draft and push /meal-editor the same way.

import { itemsFromMeal } from './mealCheck';
import type { MealLogRow } from './data';
import { draftFromLog } from './draftBuild';
import { setEditorSession } from './mealEditorSession';

export async function openLoggedMeal(meal: MealLogRow, push: (path: '/meal-editor') => void): Promise<void> {
  const items = await itemsFromMeal(meal);
  setEditorSession({ draft: draftFromLog(meal, items), editing: meal });
  push('/meal-editor');
}
