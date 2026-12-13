import { describe, expect, it } from 'vitest';
import { addItem, applyStyle, draftTotals, needsOilChoice, visibleMicros, nudgeGrams, removeItem, scaleItems, setItemQuantity, stepFor, stepItem, toMealLog, type DraftItem, type MealDraft } from './mealDraft';

const n = (kcal: number, p: number, c: number, f: number) => ({ grams: 100, kcal, proteinG: p, carbsG: c, fatG: f, fibreG: null, ironMg: null, calciumMg: null, vitcMg: null, b12Ug: null, sodiumMg: null, sugarG: null, costInr: null });
const rice: DraftItem = { key: 'a', foodId: 1, name: 'Rice, cooked', quantity: 200, unit: 'g', grams: 200, per100: n(130, 3, 28, 0.3), estimated: false };
const curry: DraftItem = { key: 'b', foodId: 2, name: 'Chicken curry', quantity: 1, unit: 'small bowl', grams: 150, per100: n(150, 12, 4, 9), estimated: false };
const mystery: DraftItem = { key: 'c', foodId: null, name: 'Mystery chutney', quantity: 1, unit: 'tbsp', grams: 15, per100: null, estimated: true };
const draft = (items: DraftItem[], extra: Partial<MealDraft> = {}): MealDraft => ({ name: 'Lunch', mealType: 'Lunch', at: '2026-12-11T13:00:00', servings: 1, items, source: 'search', ...extra });

describe('mealDraft', () => {
  it('totals sum per-item grams x per-100 g', () => {
    const t = draftTotals(draft([rice, curry]));
    expect(t.totals.kcal).toBeCloseTo(260 + 225, 1);
    expect(t.totals.proteinG).toBeCloseTo(6 + 18, 1);
    expect(t.incomplete).toBe(false);
  });
  it('an unmatched item makes the total incomplete and is named (D3)', () => {
    const t = draftTotals(draft([rice, mystery]));
    expect(t.incomplete).toBe(true);
    expect(t.missing).toEqual(['Mystery chutney']);
    expect(t.totals.kcal).toBeCloseTo(260, 1);
  });
  it('+10 g adds 10 g and keeps the unit quantity in step', () => {
    const d = nudgeGrams(draft([curry]), 'b', 10);
    expect(d.items[0].grams).toBe(160);
    expect(d.items[0].quantity).toBeCloseTo(1.1, 1);
    expect(nudgeGrams(draft([rice]), 'a', -250).items[0].grams).toBe(0);
  });
  it('setting a quantity keeps the grams per unit', () => {
    expect(setItemQuantity(draft([curry]), 'b', 2).items[0].grams).toBe(300);
    expect(setItemQuantity(draft([curry]), 'b', 1, 'big bowl', 250).items[0].grams).toBe(250);
  });
  it('2 servings doubles the totals and the logged items', () => {
    const d = draft([rice], { servings: 2 });
    expect(draftTotals(d).totals.kcal).toBeCloseTo(520, 1);
    expect(toMealLog(d).items[0].grams).toBe(400);
  });
  it('restaurant style adds a fat line, and re-applying replaces it', () => {
    const once = applyStyle(draft([rice, curry]), 'restaurant', 'normal');
    expect(once.items.find((i) => i.key === 'style-fat')).toBeTruthy();
    expect(draftTotals(once).totals.fatG).toBeGreaterThan(draftTotals(draft([rice, curry])).totals.fatG);
    const twice = applyStyle(once, 'restaurant', 'normal');
    expect(twice.items.filter((i) => i.key === 'style-fat')).toHaveLength(1);
    expect(applyStyle(twice, 'home', 'normal').items.some((i) => i.key === 'style-fat')).toBe(false);
  });
  it('more oil adds an Oil line, less adds none', () => {
    expect(applyStyle(draft([curry]), 'home', 'more').items.find((i) => i.key === 'oil')?.unit).toBe('tsp');
    expect(applyStyle(draft([curry]), 'home', 'less').items.some((i) => i.key === 'oil')).toBe(false);
  });
  it('changing items never changes the meal type on its own (D9)', () => {
    const d = removeItem(addItem(draft([rice], { mealType: 'Dinner' }), curry), 'a');
    expect(d.mealType).toBe('Dinner');
  });
  it('toMealLog keeps the chosen meal type and time and flags incomplete', () => {
    const log = toMealLog(draft([rice, mystery], { mealType: 'Snack', at: '2026-12-11T17:30:00' }));
    expect(log.mealType).toBe('Snack');
    expect(log.loggedAt).toBe('2026-12-11T17:30:00');
    expect(log.incomplete).toBe(true);
    expect(log.items).toHaveLength(1);
    expect(log.calories).toBe(260);
  });

  it('step rules: pieces go by 1, bowls and cups by a half, grams by 10 (stepFor)', () => {
    for (const u of ['roti', 'idli', 'dosa', 'egg', 'piece', 'slice']) expect(stepFor(u)).toBe(1);
    for (const u of ['small bowl', 'katori', 'cup', 'glass', 'plate', 'tbsp']) expect(stepFor(u)).toBe(0.5);
    expect(stepFor('g')).toBe(10);
    expect(stepFor('ml')).toBe(10);
  });
  it('2 roti to 3 roti is one tap and keeps grams per roti', () => {
    const roti: DraftItem = { key: 'r', foodId: 3, name: 'Roti', quantity: 2, unit: 'roti', grams: 80, per100: n(295, 9, 49, 9), estimated: false };
    const d = stepItem(draft([roti]), 'r', 1);
    expect(d.items[0].quantity).toBe(3);
    expect(d.items[0].grams).toBe(120);
    expect(stepItem(draft([curry]), 'b', 1).items[0].quantity).toBe(1.5);
  });
  it('stepping down stops at one step, never zero (delete is separate)', () => {
    expect(stepItem(draft([curry]), 'b', -1).items[0].quantity).toBe(0.5);
    expect(stepItem(stepItem(draft([curry]), 'b', -1), 'b', -1).items[0].quantity).toBe(0.5);
  });
  it('"I ate half" scales every item and the totals', () => {
    const d = scaleItems(draft([rice, curry]), 0.5);
    expect(d.items[0].grams).toBe(100);
    expect(d.items[1].grams).toBe(75);
    expect(draftTotals(d).totals.kcal).toBeCloseTo((260 + 225) / 2, 0);
  });
});

describe('editor choices', () => {
  const dal: DraftItem = { key: 'd', foodId: 5, name: 'Dal tadka', quantity: 1, unit: 'bowl', grams: 150, per100: n(120, 7, 14, 4), estimated: false };
  it('Home/Restaurant and Oil show for curries, sabzi, dal and biryani, not for roti', () => {
    expect(needsOilChoice(draft([dal]))).toBe(true);
    expect(needsOilChoice(draft([curry]))).toBe(true);
    expect(needsOilChoice(draft([{ ...rice, name: 'Veg biryani' }]))).toBe(true);
    expect(needsOilChoice(draft([{ ...rice, name: 'Aloo sabzi' }]))).toBe(true);
    expect(needsOilChoice(draft([rice]))).toBe(false);
  });
  it('hides micronutrients under 1 % of the daily target', () => {
    const t = { fibreG: 11.7, ironMg: 4.5, calciumMg: 79.9, vitcMg: 6.1, b12Ug: 0, sodiumMg: 0.8 };
    const goal = { fibreG: 38, ironMg: 8, calciumMg: 1000, vitcMg: 90, b12Ug: 2.4, sodiumMg: 2300 };
    expect(visibleMicros(t, goal).map((x) => x.key)).toEqual(['fibreG', 'ironMg', 'calciumMg', 'vitcMg']);
  });
});
