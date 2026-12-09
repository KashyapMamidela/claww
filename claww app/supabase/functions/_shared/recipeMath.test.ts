import { describe, expect, it } from 'vitest';
import { breakdownNutrition } from './recipeMath';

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
