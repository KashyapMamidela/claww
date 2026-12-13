import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-ignore build script is plain ESM JavaScript
import { buildSql, dishPer100g, loadFoods, normName, parseCsv, validate } from '../../database/foods/build_foods.mjs';
import { searchFoods, type Food } from './foodLookup';
import { foodsForLookup } from './foodsFixture';

// Plan 5b task 5: one template per family, junk retired (never deleted), merged duplicates, real units, missing dishes.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const data: any = loadFoods();
type Dish = { name: string; retired?: string; aliases?: string };
const dishes: Dish[] = data.dishes;
const live = dishes.filter((d) => d.retired !== 'true');
const byName = new Map(dishes.map((d) => [d.name, d]));
const ing = new Map<string, unknown>(data.ingredients.map((r: { name: string }) => [r.name, r]));
const itemsBy = new Map<string, unknown[]>();
for (const i of data.items as { dish: string }[]) itemsBy.set(i.dish, [...(itemsBy.get(i.dish) ?? []), i]);
const defaults = new Map<string, { unit: string; grams: string }>((data.units as { food: string; unit: string; grams: string; is_default: unknown }[]).filter((u) => String(u.is_default) === 'true').map((u) => [u.food, u]));
const kcalServing = (n: string) => (dishPer100g(itemsBy.get(n) ?? [], ing, n).per100g.kcal_100g! * Number(defaults.get(n)!.grams)) / 100;

describe('retired rows', () => {
  it('stay in the data (nothing is deleted) and are flagged', () => {
    expect(dishes.length).toBeGreaterThanOrEqual(3475);
    expect(dishes.filter((d) => d.retired === 'true').length).toBeGreaterThan(100);
  });
  it('no live dish is a junk combination', () => {
    const junk = [/manchurian with roti/i, /kadhi style/i, /(coconut|jaggery) roti roll/i, /^(pomfret|squid|crab|mackerel)\b.*(noodles|fried rice|manchurian|chilli|schezwan|hakka|65|lollipop|garlic)/i];
    for (const d of live) for (const re of junk) expect(re.test(d.name), d.name).toBe(false);
  });
  it('a merged duplicate keeps its name as an alias of the kept row', () => {
    expect(normName(byName.get('Almonds (handful)')!.retired ?? '')).toBe('true');
    expect(data.ingredients.find((r: { name: string }) => r.name === 'Almonds').aliases).toMatch(/almonds \(handful\)/i);
  });
  it('the seed writes the retired flag', () => {
    const sql = buildSql(data);
    expect(sql).toMatch(/retired/);
    expect(validate(data)).toEqual([]);
  });
});

describe('families', () => {
  it('one base template: egg and vegetable biryani are never heavier than mutton biryani', () => {
    const mutton = kcalServing('Mutton biryani');
    for (const n of ['Egg biryani', 'Vegetable biryani']) expect(kcalServing(n), n).toBeLessThanOrEqual(mutton);
    for (const d of live.filter((x) => /^egg biryani/i.test(x.name))) expect(kcalServing(d.name), d.name).toBeLessThanOrEqual(mutton);
  });
  it('the base biryanis share one per-100 g range', () => {
    const per100 = ['Chicken biryani (home)', 'Mutton biryani', 'Egg biryani', 'Paneer biryani', 'Vegetable biryani'].map((n) => (kcalServing(n) / Number(defaults.get(n)!.grams)) * 100);
    expect(Math.max(...per100) / Math.min(...per100)).toBeLessThan(1.4);
  });
  it('a thepla is 40-45 g', () => {
    const t = live.filter((d) => /thepla/i.test(d.name));
    expect(t.length).toBeGreaterThan(5);
    for (const d of t) expect(Number(defaults.get(d.name)!.grams), d.name).toBeGreaterThanOrEqual(40), expect(Number(defaults.get(d.name)!.grams), d.name).toBeLessThanOrEqual(45);
  });
});

describe('units and defaults', () => {
  it('nuts, chocolate, biscuits, ice cream and juice have a household default, not 100 g', () => {
    for (const n of ['Almonds', 'Pistachios', 'Peanuts, roasted', 'Chocolate, dark', 'Dark chocolate', 'Biscuit, sweet', 'Ice cream, vanilla', 'Orange juice', 'Apple juice', 'Cracker, plain', 'Potato chips']) {
      const u = defaults.get(n)!;
      expect(u.unit, n).not.toBe('g');
    }
  });
  it('milk is toned milk', () => {
    expect(itemsBy.get('Milk')!.map((i: any) => i.item)).toContain('Milk, toned (2%)');
  });
});

describe('missing dishes', () => {
  const must = ['Steamed rice', 'Dal rice', 'Veg fried rice', 'Veg thali', 'Kadhi chawal', 'Ragi malt', 'Dal baati churma', 'Gatte ki sabzi', 'Ker sangri', 'Bajre ki roti', 'Laal maas', 'Pyaaz kachori', 'Mirchi vada', 'Egg puff'];
  it('each exists, is live and has a default unit', () => {
    for (const n of must) { const d = dishes.find((x) => normName(x.name) === normName(n))!; expect(d, n).toBeTruthy(); expect(d.retired).not.toBe('true'); expect(defaults.get(d.name), n).toBeTruthy(); }
  });
  it('the 21 queries people typed are search cases and each finds its food', () => {
    const foods: Food[] = foodsForLookup(data);
    const cases = parseCsv(readFileSync('../database/foods/search_cases.csv', 'utf8')) as { query: string; expected: string }[];
    const gaps = readFileSync('../database/foods/tools/search_gaps.txt', 'utf8').split('\n').filter((l) => l.includes(' -> ')).map((l) => l.split(' -> ')[0]);
    expect(gaps.length).toBeGreaterThanOrEqual(21);
    const miss: string[] = [];
    for (const q of gaps) {
      const c = cases.find((x) => x.query === q);
      if (!c) { miss.push(`${q}: not a search case`); continue; }
      const top = searchFoods(foods, q, 3).map((f) => normName(f.name));
      if (!c.expected.split(' / ').some((e) => top.includes(normName(e)))) miss.push(`${q} -> ${top.join(' / ')}`);
    }
    expect(miss).toEqual([]);
  }, 30_000); // 21 searches over the whole food list: slow when the full suite runs in parallel (timed out at 5 s once)
  it('the top 200 list has no US frozen vegetables', () => {
    expect(readFileSync('../database/foods/top200.txt', 'utf8').split('\n')).not.toContain('mixed veg');
  });
});
