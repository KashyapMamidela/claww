// Plan 5b task 5: one-off, repeatable normaliser for the hand-made dishes in dish_items.csv / units.csv.
//  - raw rice and dal rows get method=boiled (or steamed for batters) and the filler "Water" row of those dishes is dropped
//    (the cooked-weight multiplier already includes the water);
//  - every biryani is rebuilt from ONE base template (only the protein changes), 300 g plate;
//  - rows are scaled so the finished (cooked) weight equals the dish's default unit grams (thepla: 43 g).
// Run from the "claww app" folder: node database/foods/tools/normalize_base.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseCsv } from '../build_foods.mjs';
import { FOODS, csvRow } from './master/core.mjs';
import { methodFor, isBatterDish } from './master/methods.mjs';
import { finishedWeights, yieldHint } from '../../../supabase/functions/_shared/recipeMath.ts';

const NL = String.fromCharCode(10);
const rd = (f) => parseCsv(readFileSync(join(FOODS, f), 'utf8'));
const items = rd('dish_items.csv');
const units = rd('units.csv');

const BASE = [['Rice, white, raw', 70], ['Onion', 35], ['Curd, plain', 20], ['Oil, sunflower', 8], ['Ghee', 4], ['Tomato', 15], ['Curry powder', 3], ['Salt', 2.5]];
const PROTEIN = {
  'Chicken biryani (home)': [['Chicken thigh with skin, raw', 80]],
  'Chicken biryani (restaurant)': [['Chicken thigh with skin, raw', 90], ['Oil, sunflower', 18], ['Ghee', 8]],
  'Mutton biryani': [['Mutton (goat), raw', 100], ['Oil, sunflower', 4], ['Ghee', 2]],
  'Egg biryani': [['Egg, whole', 90]],
  'Paneer biryani': [['Paneer', 55]],
  'Vegetable biryani': [['Carrot', 25], ['Green peas, raw', 25], ['Green beans', 25]],
};
const byDish = new Map();
for (const it of items) { if (!byDish.has(it.dish)) byDish.set(it.dish, []); byDish.get(it.dish).push(it); }
for (const [dish, extra] of Object.entries(PROTEIN)) {
  const rows = new Map(BASE.map(([n, g]) => [n, g]));
  for (const [n, g] of extra) rows.set(n, (rows.get(n) ?? 0) + g);
  byDish.set(dish, [...rows].map(([item, grams]) => ({ dish, item, grams: String(grams), method: '' })));
  const u = units.find((x) => x.food === dish && String(x.is_default) === 'true');
  u.grams = '300';
}
// Named fixes from the nutritionist pre-review (portion, unit label or recipe row).
const NAMED = {
  'Set dosa': ['set', 150], 'Paneer butter masala': ['katori', 150], 'Palak paneer': ['katori', 150], 'Matar paneer': ['katori', 150], 'Kadai paneer': ['katori', 150],
  'Chicken curry': ['katori', 150], 'Butter chicken': ['katori', 150], 'Mutton curry': ['katori', 150], 'Kheer': ['katori', 150], 'Gajar halwa': ['katori', 100],
  'Suji halwa': ['katori', 100], 'Kulfi': ['piece', 60], 'Khakhra': ['piece', 10], 'Coconut chutney': ['2 tbsp', 30], 'Peanut chutney': ['2 tbsp', 30], 'Tandoori chicken': ['piece', 115],
};
const RECIPE = {
  'Appam': [['Rice, white, raw', 20], ['Coconut milk', 10]],
  'Sweet lassi': [['Curd, plain', 200], ['Sugar', 15], ['Water', 35]],
};
for (const [dish, rows] of Object.entries(RECIPE)) {
  const old = byDish.get(dish) ?? [];
  byDish.set(dish, rows.map(([item, grams]) => ({ dish, item, grams: String(grams), method: old.find((o) => o.item === item)?.method ?? '' })));
}
for (const it of byDish.get('Tandoori chicken') ?? []) if (it.item === 'Chicken thigh with skin, raw') it.item = 'Chicken breast, raw'; // tandoori is skinless
const DEFAULT = new Map(units.filter((u) => String(u.is_default) === 'true').map((u) => [u.food, Number(u.grams)]));
for (const [food, [unit, grams]] of Object.entries(NAMED)) {
  const u = units.find((x) => x.food === food && String(x.is_default) === 'true');
  if (!u) continue;
  u.unit = unit; u.grams = String(grams); DEFAULT.set(food, grams);
}
// Standard portions: katori 150 g, cup 150 g, glass 250 g; other pieces to the nearest 5 g (no "229.5 g").
const STANDARD = { katori: 150, cup: 150, glass: 250 };
for (const u of units) {
  if (String(u.is_default) !== 'true' || !byDish.has(u.food) || u.food in NAMED) continue;
  const g = STANDARD[u.unit] ?? (Number(u.grams) >= 15 ? Math.round(Number(u.grams) / 5) * 5 : Number(u.grams));
  if (g !== Number(u.grams)) { u.grams = String(g); DEFAULT.set(u.food, g); }
}
const THEPLA = 43;
for (const u of units) if (u.food === 'Thepla' && String(u.is_default) === 'true') { u.grams = String(THEPLA); DEFAULT.set('Thepla', THEPLA); }

const out = [];
for (const [dish, rows] of byDish) {
  let list = rows.map((r) => ({ ...r, method: r.method || methodFor(dish, r.item) }));
  const hasGrain = list.some((r) => ['boiled', 'steamed'].includes(r.method));
  if (hasGrain) list = list.filter((r) => r.item !== 'Water');
  const target = DEFAULT.get(dish);
  if (target) {
    const fw = finishedWeights(list.map((r) => ({ grams: Number(r.grams), method: r.method === 'none' ? null : r.method, per100: { fat: r.method === 'fried' ? 100 : 0 } })),
      list.map((r) => (['boiled', 'steamed'].includes(r.method) ? yieldHint(r.item, r.method, isBatterDish(dish)) : undefined)));
    const k = target / fw.reduce((a, w) => a + w.weight, 0);
    list = list.map((r) => ({ ...r, grams: String(Math.round(Number(r.grams) * k * 100) / 100) }));
  }
  for (const r of list) out.push([r.dish, r.item, r.grams, r.method === 'none' ? '' : r.method]);
}
const header = Object.keys(items[0]);
writeFileSync(join(FOODS, 'dish_items.csv'), ['dish,item,grams,method', ...out.map(csvRow)].join(NL) + NL);
writeFileSync(join(FOODS, 'units.csv'), [Object.keys(units[0]).join(','), ...units.map((u) => csvRow(Object.values(u)))].join(NL) + NL);
console.log(`dish_items: ${out.length} rows (was ${items.length}); header was ${header.join(',')}`);
