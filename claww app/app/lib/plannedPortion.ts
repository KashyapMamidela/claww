// Plan 6 task 4 (R58): "Ate as planned" logs in one tap only when every planned portion is a normal one. A portion that
// is far from the food's usual serving opens the meal editor so the person sees it first. Pure.

export interface PortionItem {
  food: string;
  grams: number;
}

export const PORTION_MIN = 0.5;
export const PORTION_MAX = 2;

/** The first item whose portion is outside 0.5 to 2 times the food's default portion, or one the food list does not know; null when all are normal. */
export function portionProblem(items: PortionItem[], defaultGrams: Map<string, number>): string | null {
  for (const i of items) {
    const d = defaultGrams.get(i.food.toLowerCase());
    if (!d || d <= 0) return i.food;
    const r = i.grams / d;
    if (r < PORTION_MIN || r > PORTION_MAX) return i.food;
  }
  return null;
}

/** When each planned meal is usually eaten, for a skipped answer given later in the day: the meal's own time, not now. */
const SLOT_TIME: Record<string, [number, number]> = { breakfast: [8, 30], lunch: [13, 30], snack: [17, 0], dinner: [20, 30] };

export function plannedTime(slot: string, day: Date = new Date()): Date {
  const [h, m] = SLOT_TIME[slot.toLowerCase()] ?? [12, 0];
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m, 0);
}
