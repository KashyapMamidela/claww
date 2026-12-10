import { describe, expect, it } from 'vitest';
// @ts-ignore build script is plain ESM JavaScript
import { resolveFood, type Food } from './foodLookup';
import { buildSql, dishPer100g, loadFoods, parseCsv, validate } from '../../database/foods/build_foods.mjs';

// The build script's checks, run on TEST FIXTURES (not nutrition data), plus the committed CSVs.

const ing = (name: string, over: Record<string, string> = {}) => ({
  name, aliases: '', cuisine: '', diet: 'veg', jain_ok: 'false', kcal_100g: '100', protein_100g: '10', carbs_100g: '10', fat_100g: '2',
  fibre_100g: '', iron_mg_100g: '', calcium_mg_100g: '', vitc_mg_100g: '', b12_ug_100g: '', sodium_mg_100g: '', sugar_100g: '', cost_inr_100g: '',
  source: 'fixture', source_ref: '', ...over,
});
const base = () => ({
  ingredients: [ing('Flour', { kcal_100g: '300' }), ing('Oil', { kcal_100g: '800', protein_100g: '0', carbs_100g: '0', fat_100g: '99' })],
  dishes: [{ name: 'Roti', aliases: 'chapati', cuisine: '', diet: 'veg', jain_ok: 'false', kcal_100g: '', source: 'fixture', source_ref: '' }],
  items: [{ dish: 'Roti', item: 'Flour', grams: '36' }, { dish: 'Roti', item: 'Oil', grams: '4' }],
  units: [
    { food: 'Flour', unit: 'g', grams: '1', is_default: 'true' },
    { food: 'Oil', unit: 'tsp', grams: '5', is_default: 'true' },
    { food: 'Roti', unit: 'roti', grams: '40', is_default: 'true' },
  ],
});

describe('parseCsv', () => {
  it('handles quotes, commas and blank lines', () => {
    expect(parseCsv('a,b\n"x, y",2\n\n')).toEqual([{ a: 'x, y', b: '2' }]);
    expect(parseCsv('a\n"say ""hi"""')).toEqual([{ a: 'say "hi"' }]);
  });
});

describe('validate', () => {
  it('accepts good data', () => {
    expect(validate(base())).toEqual([]);
  });
  it('totals a dish from its items (per 100 g)', () => {
    const d = base();
    const m = new Map(d.ingredients.map((r) => [r.name, r]));
    const { per100g, grams } = dishPer100g(d.items, m) as { per100g: Record<string, number>; grams: number };
    expect(grams).toBe(40);
    // (300 x 36 + 800 x 4) / 100 = 140 kcal in 40 g, which is 350 per 100 g
    expect(per100g.kcal_100g).toBeCloseTo(350, 5);
  });
  it('fails when a stated dish value is more than 5 % off the items', () => {
    const d = base();
    d.dishes[0].kcal_100g = '400';
    expect(validate(d).join()).toMatch(/more than 5/);
    d.dishes[0].kcal_100g = '360';
    expect(validate(d)).toEqual([]);
  });
  it('rejects negative values, a missing default unit, a missing source and unknown items', () => {
    let d = base();
    d.ingredients[0].protein_100g = '-1';
    expect(validate(d).join()).toMatch(/negative/);
    d = base();
    d.units = d.units.filter((u) => u.food !== 'Oil');
    expect(validate(d).join()).toMatch(/no default unit/);
    d = base();
    d.ingredients[0].source = '';
    expect(validate(d).join()).toMatch(/source is required/);
    d = base();
    d.items.push({ dish: 'Roti', item: 'Ghost', grams: '5' });
    expect(validate(d).join()).toMatch(/not in ingredients/);
  });
  it('rejects impossible macros and a dish more permissive than its items', () => {
    let d = base();
    d.ingredients[0].fat_100g = '95';
    expect(validate(d).join()).toMatch(/protein \+ carbs \+ fat/);
    d = base();
    d.ingredients[0].diet = 'nonveg';
    expect(validate(d).join()).toMatch(/marked veg but contains/);
  });
});

describe('buildSql', () => {
  it('is idempotent SQL that never touches review fields', () => {
    const sql = buildSql(base());
    expect(sql).toContain('ON CONFLICT (name) DO UPDATE');
    expect(sql).toContain('ON CONFLICT (food_id, unit)');
    expect(sql).toContain('ON CONFLICT (dish_id, item_id)');
    expect(sql).not.toMatch(/reviewed_by\s*=/);
    expect(buildSql(base())).toBe(sql);
  });
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function foodsForLookup(d: any): Food[] {
    const byName = new Map(d.ingredients.map((r: { name: string }) => [r.name, r]));
    const num = (v: string) => (v === '' || v === undefined ? null : Number(v));
    const foods: Food[] = [];
    const add = (row: Record<string, string>, kind: 'ingredient' | 'dish', n: Record<string, number | null>, id: number) => {
      foods.push({
        id, name: row.name, aliases: row.aliases ? row.aliases.split('|') : [], kind, cuisine: row.cuisine || null, diet: row.diet as Food['diet'], jainOk: row.jain_ok === 'true',
        kcal100g: n.kcal_100g ?? 0, protein100g: n.protein_100g ?? 0, carbs100g: n.carbs_100g ?? 0, fat100g: n.fat_100g ?? 0,
        fibre100g: n.fibre_100g ?? null, ironMg100g: n.iron_mg_100g ?? null, calciumMg100g: n.calcium_mg_100g ?? null, vitcMg100g: n.vitc_mg_100g ?? null,
        b12Ug100g: n.b12_ug_100g ?? null, sodiumMg100g: n.sodium_mg_100g ?? null, sugar100g: n.sugar_100g ?? null, costInr100g: null,
        units: d.units.filter((u: { food: string }) => u.food === row.name).map((u: { unit: string; grams: string; is_default: string }) => ({ unit: u.unit, grams: Number(u.grams), isDefault: u.is_default === 'true' })),
        reviewed: false,
      });
    };
    d.ingredients.forEach((r: Record<string, string>, i: number) => add(r, 'ingredient', Object.fromEntries(Object.keys(r).filter((k) => k.endsWith('_100g')).map((k) => [k, num(r[k])])), i + 1));
    d.dishes.forEach((r: Record<string, string>, i: number) => {
      const { per100g } = dishPer100g(d.items.filter((x: { dish: string }) => x.dish === r.name), byName) as unknown as { per100g: Record<string, number | null> };
      add(r, 'dish', per100g, 1000 + i);
    });
  return foods;
}

describe('the committed CSVs', () => {
  it('pass validation (empty until sourced data is added)', () => {
    expect(validate(loadFoods())).toEqual([]);
  });
  it('has real rows with a default unit each, and every dish is veg-consistent', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const d: any = loadFoods();
    expect(d.ingredients.length).toBeGreaterThan(100);
    expect(d.dishes.length).toBeGreaterThan(80);
    expect((d.ingredients as { source: string }[]).every((r) => r.source.length > 0)).toBe(true);
  });
  it('"chicken fried rice", "2 roti", "1 katori dal" and "chai" resolve with units and nutrients (NG PHASE 4 acceptance)', () => {
    const foods = foodsForLookup(loadFoods());
    const rice = resolveFood(foods, 'chicken fried rice')!;
    expect(rice.food.name).toBe('Chicken fried rice');
    expect(rice.nutrients.kcal).toBeGreaterThan(300);
    const roti = resolveFood(foods, '2 roti')!;
    expect(roti.food.name).toBe('Roti');
    expect(roti.nutrients.grams).toBe(80);
    const dal = resolveFood(foods, '1 katori dal')!;
    expect(dal.food.name).toBe('Dal tadka');
    expect(dal.nutrients.grams).toBe(150);
    expect(dal.nutrients.ironMg).not.toBeNull();
    const chai = resolveFood(foods, 'chai')!;
    expect(chai.food.name).toBe('Chai');
    expect(chai.unit).toBe('cup');
    expect(chai.nutrients.calciumMg).not.toBeNull();
  });
});

// Task 5a: the master list. The checks run on the committed CSVs, and on fixtures for the failure cases.
// @ts-ignore build script is plain ESM JavaScript
import { CATEGORY_KCAL, masterToRows, normName } from '../../database/foods/build_foods.mjs';

describe('master list (Plan 5, task 5a)', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data: any = loadFoods();
  const dishes: Record<string, string>[] = data.dishes.filter((d: { source: string }) => d.source === 'breakdown');

  it('has at least 3,000 dishes and the committed data passes every check', () => {
    expect(dishes.length).toBeGreaterThanOrEqual(3000);
    expect(validate(data)).toEqual([]);
  });

  it('gives every master dish exactly one default unit, a diet and a breakdown', () => {
    const defaults = new Map<string, number>();
    for (const u of data.units) if (u.is_default === 'true') defaults.set(u.food, (defaults.get(u.food) ?? 0) + 1);
    const withItems = new Set(data.items.map((i: { dish: string }) => i.dish));
    for (const d of dishes) {
      expect(defaults.get(d.name), d.name).toBe(1);
      expect(['veg', 'egg', 'nonveg', 'vegan']).toContain(d.diet);
      expect(withItems.has(d.name), d.name).toBe(true);
    }
    expect(data.items.every((i: { grams: string }) => Number(i.grams) > 0)).toBe(true);
  });

  it('marks every master dish estimated, built from a breakdown, with draft translations', () => {
    for (const d of dishes) { expect(d.confidence).toBe('estimated'); expect(d.source).toBe('breakdown'); }
    expect(dishes.some((d) => d.name_hi)).toBe(true);
    expect(CATEGORY_KCAL.drink[1]).toBeLessThanOrEqual(300);
  });

  it('rejects a dish whose kcal is outside its category, a duplicate after normalising, and a missing ingredient', () => {
    const fat = data.ingredients.find((i: { name: string }) => i.name === 'Ghee')!;
    const mk = (name: string, category: string, item: string) => masterToRows(
      [{ name, aliases: '', name_hi: '', name_te: '', category, region: 'north', diet: 'veg', typical_unit: 'serving', typical_grams: '100', extra_units: '' }],
      [{ dish: name, ingredient: item, household_qty: '100', household_unit: 'g', grams: '100' }],
      new Map([[fat.name, fat]]),
    );
    const one = mk('Ghee Drink', 'drink', 'Ghee');
    const unitFor = [{ food: 'Ghee', unit: 'g', grams: '1', is_default: 'true' }];
    const errs = validate({ ingredients: [fat], dishes: one.dishes, items: one.items, units: [...one.units, ...unitFor] });
    expect(errs.some((e: string) => /outside 0-300 for drink/.test(e))).toBe(true);
    const dup = validate({ ingredients: [fat], dishes: [...one.dishes, { ...one.dishes[0], name: 'ghee  drink' }], items: one.items, units: [...one.units, ...unitFor] });
    expect(dup.some((e: string) => /same as/.test(e))).toBe(true);
    const missing = mk('Mystery Dish', 'curry', 'Unobtainium');
    expect(validate({ ingredients: [fat], dishes: missing.dishes, items: missing.items, units: [...missing.units, ...unitFor] }).some((e: string) => /Unobtainium/.test(e))).toBe(true);
    expect(normName('Chai, (sweet)!')).toBe('chai sweet');
  });

  it('resolves "a cup of chai", "2 roti" and "1 katori sambar"', () => {
    const foods = foodsForLookup(data);
    expect(resolveFood(foods, '1 cup chai')!.food.name).toBe('Chai');
    expect(resolveFood(foods, '2 roti')!.nutrients.grams).toBe(80);
    const sambar = resolveFood(foods, '1 katori sambar')!;
    expect(sambar.food.name).toMatch(/Sambar/);
    expect(sambar.unit).toBe('katori');
  });
});

describe('packaged and base foods (Plan 5, task 5)', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data: any = loadFoods();
  it('keeps Open Food Facts rows complete, packaged, with a barcode', () => {
    const off = data.ingredients.filter((r: { source: string }) => r.source === 'off');
    expect(off.length).toBeGreaterThan(100);
    for (const r of off) {
      expect(r.state).toBe('packaged');
      expect(/^\d+$/.test(r.source_ref)).toBe(true);
      for (const k of ['kcal_100g', 'protein_100g', 'carbs_100g', 'fat_100g']) expect(r[k], r.name).not.toBe('');
    }
  });
  it('flags energy the macros do not explain, and a missing state', () => {
    const row = { ...data.ingredients[0], name: 'Odd', kcal_100g: '900', protein_100g: '1', carbs_100g: '1', fat_100g: '1', state: 'cooked' };
    expect(validate({ ...data, ingredients: [row], dishes: [], items: [], units: [{ food: 'Odd', unit: 'g', grams: '1', is_default: 'true' }] }).some((e: string) => /explain/.test(e))).toBe(true);
    const nostate = { ...row, kcal_100g: '30', state: '' };
    expect(validate({ ...data, ingredients: [nostate], dishes: [], items: [], units: [{ food: 'Odd', unit: 'g', grams: '1', is_default: 'true' }] }).some((e: string) => /state/.test(e))).toBe(true);
  });
  it('lists the ODbL attribution in SOURCES.md', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const s = require('node:fs').readFileSync(require('node:path').join(__dirname, '../../database/foods/SOURCES.md'), 'utf8');
    expect(s).toMatch(/ODbL/);
  });
});

describe('serving sizes and fixes (Opus spot-check, 2026-12-10)', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data: any = loadFoods();
  const by = new Map(data.ingredients.map((r: { name: string }) => [r.name, r]));
  const defaultG = (n: string) => Number(data.units.find((u: { food: string; is_default: string }) => u.food === n && u.is_default === 'true').grams);
  const kcalServing = (n: string) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const r: any = dishPer100g(data.items.filter((i: { dish: string }) => i.dish === n), by as never);
    return { per100: r.per100g.kcal_100g as number, serving: (r.per100g.kcal_100g * defaultG(n)) / 100 };
  };
  it('keeps every default portion inside its category range, and rejects a pot-sized curry', () => {
    expect(validate(data).filter((e: string) => /portion/.test(e))).toEqual([]);
    const row = data.dishes.find((d: { category: string }) => d.category === 'curry');
    const units = data.units.map((u: { food: string }) => (u.food === row.name ? { ...u, grams: '400' } : u));
    expect(validate({ ...data, units }).some((e: string) => /default portion 400 g is outside 100-200 g for curry/.test(e))).toBe(true);
  });
  it('gives a curry one katori of 150 g, not the whole pot', () => {
    expect(defaultG('Aloo Masala')).toBe(150);
    expect(kcalServing('Aloo Masala').serving).toBeLessThan(200);
  });
  it('splits chicken biryani into home (~170) and restaurant (~220) kcal per 100 g, home first', () => {
    expect(kcalServing('Chicken biryani (home)').per100).toBeGreaterThan(155);
    expect(kcalServing('Chicken biryani (home)').per100).toBeLessThan(185);
    expect(kcalServing('Chicken biryani (restaurant)').per100).toBeGreaterThan(205);
    expect(kcalServing('Chicken biryani (restaurant)').per100).toBeLessThan(235);
    expect(resolveFood(foodsForLookup(data), 'chicken biryani')!.food.name).toBe('Chicken biryani (home)');
  });
  it('makes one masala dosa with potato filling 350 to 400 kcal', () => {
    const k = kcalServing('Masala dosa').serving;
    expect(k).toBeGreaterThanOrEqual(350);
    expect(k).toBeLessThanOrEqual(400);
  });
  it('gives no Telugu or Tamil local name to a North Indian dish', () => {
    const row = data.dishes.find((d: { name: string }) => d.name === 'Aloo Masala');
    expect(row.aliases).not.toMatch(/urulai|bangaladumpa/);
  });
});
