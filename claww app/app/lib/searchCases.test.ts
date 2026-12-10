import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-ignore build script is plain ESM JavaScript
import { loadFoods, normName, parseCsv } from '../../database/foods/build_foods.mjs';
import { searchFoods, type Food } from './foodLookup';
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
