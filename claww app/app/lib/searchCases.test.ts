import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-ignore build script is plain ESM JavaScript
import { loadFoods, normName, parseCsv } from '../../database/foods/build_foods.mjs';
import { resolveFood, searchFoods, type Food } from './foodLookup';
import { foodsForLookup } from './foodsFixture';

// Plan 5, task 6c: 300 real-style queries (Hinglish, typos, regional names, quantities) against the real food data.
// The expected food must be in the top 3 for at least 95 % of them.

const cases = parseCsv(readFileSync('../database/foods/search_cases.csv', 'utf8')) as { query: string; expected: string }[];

describe('search cases', () => {
  it('has the cases', () => {
    expect(cases.length).toBeGreaterThanOrEqual(300);
  });
  it('finds the expected food in the top 3 for at least 95 % of queries', () => {
    const foods: Food[] = foodsForLookup(loadFoods());
    const misses: string[] = [];
    for (const c of cases) {
      const top = searchFoods(foods, c.query, 3).map((f) => normName(f.name));
      if (!c.expected.split(' / ').some((e) => top.includes(normName(e)))) misses.push(`${c.query} -> expected ${c.expected}, got ${top.join(' / ') || 'nothing'}`);
    }
    const score = cases.length - misses.length;
    console.log(`SEARCH SCORE ${score}/${cases.length}\n${misses.join('\n')}`);
    expect(score / cases.length).toBeGreaterThanOrEqual(0.95);
  }, 60000);
});

describe('quantity words on the real data (task 7)', () => {
  const foods: Food[] = foodsForLookup(loadFoods());
  it('"a cup of chai" is Chai, cup, 1', () => {
    const r = resolveFood(foods, 'a cup of chai')!;
    expect([normName(r.food.name), r.unit, r.qty]).toEqual(['chai', 'cup', 1]);
  });
  it('"one katori dal" is 1 katori and "2 roti" is 2 roti', () => {
    const d = resolveFood(foods, 'one katori dal')!;
    expect([d.unit, d.qty]).toEqual(['small bowl (katori)', 1]);
    const r = resolveFood(foods, '2 roti')!;
    expect([normName(r.food.name), r.unit, r.qty]).toEqual(['roti', 'roti', 2]);
  });
  it('flags roti and sambar for the nutritionist with the corrected values', () => {
    const d = loadFoods();
    for (const n of ['Roti', 'Sambar']) expect(d.dishes.find((x: { name: string }) => x.name === n).needs_review_note).toMatch(/Nutritionist to confirm/);
  });
});
