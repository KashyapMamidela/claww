import { describe, expect, it } from 'vitest';
// @ts-ignore build script is plain ESM JavaScript
import { buildSql, loadFoods } from '../../database/foods/build_foods.mjs';
import { findUnit, resolveFood, type Food } from './foodLookup';
import { foodsForLookup } from './foodsFixture';

// Plan 5b (Opus round 2): every food has its default, grams and at least one other household unit; clean default grams.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const data: any = loadFoods();
type U = { food: string; unit: string; grams: string; is_default: unknown };
const units: U[] = data.units;
const byFood = new Map<string, U[]>();
for (const u of units) byFood.set(u.food, [...(byFood.get(u.food) ?? []), u]);
const live = [...data.dishes, ...data.ingredients].filter((f: { retired?: string }) => f.retired !== 'true') as { name: string; category?: string }[];

describe('household units', () => {
  it('every live food has a default, grams and at least one other unit', () => {
    for (const f of live) {
      const us = byFood.get(f.name) ?? [];
      expect(us.filter((u) => String(u.is_default) === 'true').length, f.name).toBe(1);
      expect(us.some((u) => u.unit === 'g'), f.name).toBe(true);
      expect(us.filter((u) => u.unit !== 'g').length, f.name).toBeGreaterThanOrEqual(1);
    }
  });
  it('default grams are clean numbers (no 229.5 g)', () => {
    for (const f of live) {
      const d = (byFood.get(f.name) ?? []).find((u) => String(u.is_default) === 'true')!;
      if (d.unit === 'g') continue;
      const g = Number(d.grams);
      expect(Number.isInteger(g) && (g < 50 || g % 5 === 0), `${f.name} ${g}`).toBe(true);
    }
  });
  it('katori is labelled "small bowl (katori)" and curry/dal get bowl, big bowl, cup, tbsp', () => {
    expect(units.some((u) => u.unit === 'katori')).toBe(false);
    const us = byFood.get('Dal tadka') ?? byFood.get('Palak paneer')!;
    const names = us.map((u) => u.unit);
    for (const n of ['small bowl (katori)', 'big bowl', 'cup', 'tbsp']) expect(names, n).toContain(n);
    expect(us.find((u) => u.unit === 'small bowl (katori)')!.grams).toBe('150');
    expect(us.find((u) => u.unit === 'big bowl')!.grams).toBe('250');
    expect(us.find((u) => u.unit === 'cup')!.grams).toBe('200');
    expect(us.find((u) => u.unit === 'tbsp')!.grams).toBe('15');
  });
  it('rice dishes get plate 300, bowl 200, cup 150, serving spoon 60; drinks glass 250 and cup 150', () => {
    const rice = byFood.get('Chicken biryani (home)')!;
    expect(rice.find((u) => u.unit === 'plate')!.grams).toBe('300');
    expect(rice.find((u) => u.unit === 'bowl')!.grams).toBe('200');
    expect(rice.find((u) => u.unit === 'cup')!.grams).toBe('150');
    expect(rice.find((u) => u.unit === 'serving spoon')!.grams).toBe('60');
    const tea = byFood.get('Masala Chai')!;
    expect(tea.find((u) => u.unit === 'glass')!.grams).toBe('250');
    expect(tea.some((u) => u.unit === 'cup')).toBe(true);
  });
  it('the seed turns off a stale default unit and deletes nothing but a duplicate katori row', () => {
    const sql = buildSql(data) as string;
    expect(sql).toMatch(/UPDATE food_units[\s\S]*is_default = false/);
    expect(sql.match(/DELETE FROM food_units/g)).toHaveLength(1);
  });
  it('"1 katori dal" still finds the renamed unit', () => {
    const foods: Food[] = foodsForLookup(data);
    const r = resolveFood(foods, '1 katori dal tadka');
    expect(r?.unit).toBe('small bowl (katori)');
    expect(r?.nutrients.grams).toBe(150);
    const f = foods.find((x) => x.name === 'Palak paneer')!;
    expect(findUnit(f, 'bowl')?.unit).toBe('small bowl (katori)');
  });
});

import { quickQuantities, unitLabel } from './foodLookup';
describe('unit picker labels', () => {
  it('shows grams next to every unit', () => {
    expect(unitLabel({ unit: 'small bowl (katori)', grams: 150, isDefault: true })).toBe('1 small bowl (katori) · 150 g');
    expect(unitLabel({ unit: 'g', grams: 1, isDefault: false })).toBe('grams');
  });
  it('offers ½ / 1 / 1½ / 2, or fixed grams', () => {
    expect(quickQuantities('glass').map((q) => q.qty)).toEqual([0.5, 1, 1.5, 2]);
    expect(quickQuantities('g').map((q) => q.qty)).toEqual([50, 100, 150, 200]);
  });
});

describe('raw dry staples', () => {
  const rawStaples = (data.ingredients as { name: string; state?: string }[]).filter(
    (f) => f.state === 'raw' && /\b(rice|dal|atta|flour|besan|poha|dalia|semolina|oats|millet|ragi|lentil)\b/i.test(f.name)
  );
  it('exist in the data', () => expect(rawStaples.length).toBeGreaterThan(8));
  it('get grams, tsp and tbsp only, never cup or bowl', () => {
    for (const f of rawStaples) {
      const names = (byFood.get(f.name) ?? []).map((u) => u.unit);
      expect([...names].sort(), f.name).toEqual(['g', 'tbsp', 'tsp']);
      for (const n of names) expect(/cup|bowl|plate|spoon|glass|serving/i.test(n), `${f.name}: ${n}`).toBe(false);
    }
  });
});

describe('re-seeding old katori rows', () => {
  it('deletes only an old katori unit that a small bowl (katori) with equal grams replaces', () => {
    const sql = buildSql(loadFoods());
    const del = /DELETE FROM food_units[\s\S]*?\)\s*,?\s*\n/.exec(sql)?.[0] ?? '';
    expect(del).toMatch(/fu\.unit = 'katori'/);
    expect(del).toMatch(/v\.unit = 'small bowl \(katori\)'/);
    expect(del).toMatch(/v\.grams = fu\.grams/);
  });
});
