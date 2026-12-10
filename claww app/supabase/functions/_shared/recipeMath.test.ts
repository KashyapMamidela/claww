import { describe, expect, it } from 'vitest';
import { absorbedFat, breakdownNutrition, cookedYield, yieldHint } from './recipeMath';

const rice = { kcal: 130, protein: 2.7, fat: 0.3 };
const dal = { kcal: 100, protein: 7, fat: 3 };
const oil = { kcal: 884, protein: 0, fat: 100 };

describe('breakdownNutrition', () => {
  it('sums 120 g rice + 150 g dal + 8 g oil for one serving of 278 g', () => {
    const r = breakdownNutrition([{ name: 'Rice', grams: 120, per100: rice }, { name: 'Dal', grams: 150, per100: dal }, { name: 'Oil', grams: 8, per100: oil }], 278);
    expect(r.perServing.kcal).toBeCloseTo(1.2 * 130 + 1.5 * 100 + 0.08 * 884, 1);
    expect(r.perServing.protein).toBeCloseTo(1.2 * 2.7 + 1.5 * 7, 1);
    expect(r.per100g.kcal).toBeCloseTo((r.perServing.kcal as number) * 100 / 278, 1);
  });
  it('fails with the name of an unknown ingredient', () => {
    expect(() => breakdownNutrition([{ name: 'Rice', grams: 100, per100: rice }, { name: 'Unobtainium', grams: 5, per100: null }], 105)).toThrow(/Unobtainium/);
  });
  it('keeps a nutrient null when any ingredient lacks it, and scales to a smaller serving', () => {
    const r = breakdownNutrition([{ grams: 100, per100: { kcal: 100, iron: 2 } }, { grams: 100, per100: { kcal: 50, iron: null } }], 100);
    expect(r.perServing.iron).toBeNull();
    expect(r.perServing.kcal).toBe(75);
  });
});

describe('cooked weight, absorbed oil and syrup (plan 5b task 4)', () => {
  it('rice gains about 2.8x, dal about 3x, steamed batter about 1.1x, nothing for none', () => {
    expect(cookedYield('boiled', 100)).toBeCloseTo(280, 5);
    expect(cookedYield('boiled', 100, yieldHint('Toor dal, raw', 'boiled'))).toBeCloseTo(300, 5);
    expect(cookedYield('steamed', 100)).toBeCloseTo(110, 5);
    expect(cookedYield('none', 100)).toBe(100);
    expect(cookedYield('fried', 100)).toBeLessThan(100);
  });
  it('fried items absorb 8-15 % of the item weight as oil, never more than the oil used', () => {
    const a = absorbedFat('fried', 25, 100);
    expect(a).toBeGreaterThanOrEqual(8);
    expect(a).toBeLessThanOrEqual(15);
    expect(absorbedFat('fried', 3, 100)).toBe(3);
  });
  it('syrup sweets count 40-50 % of the syrup', () => {
    const a = absorbedFat('syrup', 60, 50);
    expect(a).toBeGreaterThanOrEqual(24);
    expect(a).toBeLessThanOrEqual(30);
  });
  it('a katori of dal: cooked weight lowers kcal per 100 g from the raw-weight answer', () => {
    const dal = { name: 'Toor dal, raw', grams: 40, per100: { kcal: 343, fat: 1.5 } };
    const veg = { name: 'Onion', grams: 20, per100: { kcal: 40, fat: 0.1 } };
    const oil = { name: 'Oil', grams: 5, per100: { kcal: 884, fat: 100 } };
    const before = breakdownNutrition([dal, veg, oil], 150).per100g.kcal as number;
    const after = breakdownNutrition([{ ...dal, method: 'boiled' as const }, veg, oil], 150).per100g.kcal as number;
    expect(after).toBeLessThan(before / 1.5);
    const full = breakdownNutrition([{ ...dal, method: 'boiled' as const }, veg, oil], 150).perServing.kcal as number;
    expect(full).toBeGreaterThan(100);
    expect(full).toBeLessThan(220);
  });
  it('bonda: only the absorbed oil counts, not the oil in the pan', () => {
    const batter = { name: 'Besan', grams: 50, per100: { kcal: 387, fat: 6.7 } };
    const oil = { name: 'Oil', grams: 25, per100: { kcal: 884, fat: 100 } };
    const before = breakdownNutrition([batter, oil], 75).perServing.kcal as number;
    const after = breakdownNutrition([batter, { ...oil, method: 'fried' as const }], 75).perServing.kcal as number;
    expect(after).toBeLessThan(before);
    expect(after).toBeGreaterThan(batter.grams * 3.87);
  });
  it('gulab jamun: only 45 % of the syrup sugar is eaten, and it is that share of the weight too', () => {
    const jamun = { name: 'Milk powder', grams: 25, per100: { kcal: 360, fat: 1 } };
    const sugar = { name: 'Sugar', grams: 30, per100: { kcal: 387, fat: 0 } };
    const r = breakdownNutrition([jamun, { ...sugar, method: 'syrup' as const }], 100);
    expect(r.per100g.kcal).toBeCloseTo((25 * 3.6 + 13.5 * 3.87) / 38.5 * 100, 1);
  });
  it('rows with no method behave exactly as before', () => {
    const a = breakdownNutrition([{ grams: 100, per100: { kcal: 100 } }], 100).perServing.kcal;
    expect(a).toBe(100);
  });
});
