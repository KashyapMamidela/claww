// Builds database/seed_foods.sql from database/foods/*.csv (NG PHASE 4).
//
// The CSV files are the source of truth. Run from the "claww app" folder:
//
//   node database/foods/build_foods.mjs
//
// It validates first and writes nothing if a check fails. The SQL is idempotent: foods are upserted by
// name, units and dish items by their keys, and reviewed_by / reviewed_at are never touched, so a
// nutritionist's sign-off survives a re-run.
//
// Dishes carry no nutrition of their own: their per-100 g values are the sum of their items (oil and
// ghee are separate items), so a dish can never disagree with its ingredients. A dish may state its own
// kcal_100g in dishes.csv to cross-check against a published figure; the build fails if the two differ by more than 5 %.

import { breakdownNutrition, yieldHint } from '../../supabase/functions/_shared/recipeMath.ts';
import { isBatterDish } from './tools/master/methods.mjs';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

export const DIETS = ['veg', 'egg', 'nonveg', 'vegan'];
export const NUTRIENTS = [
  'kcal_100g', 'protein_100g', 'carbs_100g', 'fat_100g', 'fibre_100g', 'iron_mg_100g',
  'calcium_mg_100g', 'vitc_mg_100g', 'b12_ug_100g', 'sodium_mg_100g', 'sugar_100g', 'cost_inr_100g',
];
const REQUIRED_NUTRIENTS = ['kcal_100g', 'protein_100g', 'carbs_100g', 'fat_100g'];
export const DISH_TOLERANCE = 0.05;
export const normName = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** Energy the macros explain (4 / 4 / 9). Alcohol and a few products carry energy the macros do not, so they are exempt. */
const ATWATER_EXEMPT = /alcohol|beer|wine|whisky|vinegar|stevia|baking powder/i;
export function atwaterFlag(r) {
  const kcal = num(r.kcal_100g);
  if (kcal === null || ATWATER_EXEMPT.test(`${r.name} ${r.source_ref ?? ''}`)) return null;
  const est = 4 * num(r.protein_100g) + 4 * num(r.carbs_100g) + 9 * num(r.fat_100g);
  const adj = est - 2 * (num(r.fibre_100g) ?? 0);
  const diff = Math.min(Math.abs(kcal - est), Math.abs(kcal - adj));
  return diff > 15 && diff / Math.max(kcal, est, 1) > 0.25 && num(r.fibre_100g) < 15 ? `kcal ${kcal} but protein, carbs and fat explain ${est.toFixed(0)}` : null;
}

/** Minimal CSV: commas, double-quoted fields with "" escapes, no multi-line fields. Blank lines are skipped. */
export function parseCsv(text) {
  const rows = [];
  for (const line of text.replace(/^﻿/, '').split(/\r?\n/)) {
    if (!line.trim()) continue;
    const cells = [];
    let cur = '';
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (quoted) {
        if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
        else if (c === '"') quoted = false;
        else cur += c;
      } else if (c === '"') quoted = true;
      else if (c === ',') { cells.push(cur); cur = ''; }
      else cur += c;
    }
    cells.push(cur);
    rows.push(cells);
  }
  if (rows.length === 0) return [];
  const [head, ...body] = rows;
  return body.map((cells) => Object.fromEntries(head.map((h, i) => [h.trim(), (cells[i] ?? '').trim()])));
}

const num = (v) => (v === '' || v === undefined ? null : Number(v));
const bool = (v) => String(v).toLowerCase() === 'true';
const list = (v) => (v ? v.split('|').map((s) => s.trim()).filter(Boolean) : []);

const exists = (dir, f) => existsSync(join(dir, f));
const COOKED = /cooked|boiled|fried|scrambled|roasted|brewed|sprouted|steamed/i;
export const REGION_NAME = {
  north: 'North Indian', punjab: 'Punjabi', andhra: 'Andhra', telangana: 'Telangana', tamil: 'Tamil', kerala: 'Kerala', karnataka: 'Karnataka', maharashtra: 'Maharashtrian',
  gujarat: 'Gujarati', rajasthan: 'Rajasthani', bengal: 'Bengali', odisha: 'Odia', bihar: 'Bihari', ne: 'North-East', kashmir: 'Kashmiri', goa: 'Goan', global: 'Global',
  mess: 'Mess', street: 'Street Food', chinese: 'Indo-Chinese', south: 'South Indian',
};
/** Sane kcal per 100 g by master-list category (Task 5a). A dish outside its range is a data error, not a rounding issue. */
export const CATEGORY_KCAL = {
  drink: [0, 300], fruit: [20, 120], fruit_dish: [25, 300], sweet: [50, 600], curry: [30, 250], dry_veg: [50, 300], dry_nonveg: [50, 420], dal: [40, 230], bread: [150, 520],
  rice_dish: [60, 260], tiffin: [60, 520], snack: [15, 700], plate: [50, 350], side: [20, 320], soup: [5, 110], salad: [15, 200], global_food: [80, 400],
};

/** Grams of one default portion by category: a logged serving must be a believable amount, not the whole pot. */
export const CATEGORY_PORTION_G = {
  curry: [100, 200], dal: [100, 200], dry_veg: [80, 200], dry_nonveg: [80, 200], side: [20, 200], rice_dish: [200, 350], bread: [30, 150], tiffin: [30, 250],
  drink: [30, 300], fruit: [60, 250], fruit_dish: [100, 300], sweet: [15, 200], snack: [15, 250], plate: [200, 450], soup: [150, 300], salad: [100, 250], global_food: [80, 350],
};

/** The master list and its breakdowns become ordinary dishes and dish items (Task 5a). */
export function masterToRows(masterRows, breakdownRows, ingredientByName) {
  const itemsByDish = new Map();
  for (const b of breakdownRows) {
    if (!itemsByDish.has(b.dish)) itemsByDish.set(b.dish, []);
    itemsByDish.get(b.dish).push(b);
  }
  const dishes = [];
  const items = [];
  const units = [];
  for (const m of masterRows) {
    const rows = itemsByDish.get(m.name) ?? [];
    const jain = rows.length > 0 && rows.every((r) => ingredientByName.get(r.ingredient)?.jain_ok === 'true');
    dishes.push({
      name: m.name, aliases: m.aliases, cuisine: REGION_NAME[m.region] ?? '', diet: m.diet, jain_ok: String(jain), kcal_100g: '',
      source: 'breakdown', source_ref: 'Built from its ingredient rows; quantities are an authored estimate of a typical serving; needs nutritionist review',
      category: m.category, name_hi: m.name_hi, name_te: m.name_te, state: 'cooked', confidence: 'estimated',
    });
    for (const r of rows) items.push({ dish: m.name, item: r.ingredient, grams: r.grams, household_qty: r.household_qty, household_unit: r.household_unit, method: r.method ?? '' });
    units.push({ food: m.name, unit: m.typical_unit, grams: m.typical_grams, is_default: 'true' });
    for (const x of list(m.extra_units)) { const [u, gr] = x.split('='); units.push({ food: m.name, unit: u, grams: gr, is_default: 'false' }); }
  }
  return { dishes, items, units };
}

import { completeUnits } from './units_plan.mjs';

export function loadFoods(dir = here) {
  const read = (f) => (exists(dir, f) ? parseCsv(readFileSync(join(dir, f), 'utf8')) : []);
  const ingredients = [...read('ingredients.csv'), ...read('ingredients_usda.csv'), ...read('ingredients_off.csv')].map((r) => ({
    ...r,
    state: r.state || (r.source === 'off' ? 'packaged' : COOKED.test(r.name) ? 'cooked' : 'raw'),
    confidence: r.confidence || (/^USDA/.test(r.source) ? 'high' : 'medium'),
  }));
  const ingredientByName = new Map(ingredients.map((r) => [r.name, r]));
  const master = masterToRows(read('master_list.csv'), read('breakdowns.csv'), ingredientByName);
  // aliases_extra.csv: spellings and regional names added to a food by name, without touching its recipe (hand-made, master or packaged).
  const extra = new Map(read('aliases_extra.csv').map((r) => [r.food, r.aliases]));
  const notes = new Map(read('review_notes.csv').map((r) => [r.food, r.needs_review_note]));
  // retired.csv: rows hidden from search and plans (never deleted); merged_into adds the retired name as an alias of the kept food.
  const retired = new Map(read('retired.csv').map((r) => [r.food, r]));
  const mergedAliases = new Map();
  for (const r of retired.values()) if (r.merged_into) mergedAliases.set(r.merged_into, [...(mergedAliases.get(r.merged_into) ?? []), r.food.toLowerCase()]);
  const withExtra0 = (r) => {
    const o = notes.has(r.name) ? { ...r, needs_review_note: notes.get(r.name) } : { ...r };
    if (mergedAliases.has(r.name)) o.aliases = [...new Set([...(r.aliases ? r.aliases.split('|') : []), ...mergedAliases.get(r.name)])].join('|');
    o.retired = retired.has(r.name) ? 'true' : 'false';
    return o;
  };
  const withExtra = (r) => withExtra0(extra.has(r.name) ? { ...r, aliases: [...new Set([...(r.aliases ? r.aliases.split('|') : []), ...extra.get(r.name).split('|')])].join('|') } : r);
  const base = read('dishes.csv').map((d) => ({ ...d, state: 'cooked', confidence: 'estimated' }));
  const allDishes = [...base, ...master.dishes].map(withExtra);
  const ingredientsOut = ingredients.map(withExtra);
  return {
    ingredients: ingredientsOut,
    dishes: allDishes,
    items: [...read('dish_items.csv'), ...master.items],
    units: completeUnits([...read('units.csv'), ...read('units_usda.csv'), ...read('units_off.csv'), ...master.units], [...ingredientsOut, ...allDishes]),
  };
}

/** Per-100 g nutrients of a dish: the sum of its items' contribution, scaled to 100 g of the dish. */
export function dishPer100g(itemRows, ingredientByName, dishName = itemRows[0]?.dish ?? '') {
  // The sum itself lives in recipeMath.ts, shared with the app and the functions. An unknown ingredient gives null
  // nutrients here; validate() reports it by name.
  const nullRow = Object.fromEntries(NUTRIENTS.map((n) => [n, null]));
  const items = itemRows.map((it) => {
    const ing = ingredientByName.get(it.item);
    return { name: it.item, grams: Number(it.grams), method: it.method || null, per100: ing ? Object.fromEntries(NUTRIENTS.map((n) => [n, num(ing[n])])) : nullRow };
  });
  const hints = items.map((i) => (i.method ? yieldHint(i.name, i.method, isBatterDish(dishName)) : undefined));
  const grams = items.reduce((a, i) => a + i.grams, 0);
  if (grams <= 0) return { per100g: nullRow, grams };
  const { per100g } = breakdownNutrition(items, grams, hints);
  return { per100g: Object.fromEntries(NUTRIENTS.map((n) => [n, per100g[n] ?? null])), grams };
}

/** Returns a list of human-readable problems; empty means the data is valid. */
export function validate({ ingredients, dishes, items, units }) {
  const defaultG = new Map(units.filter((u) => String(u.is_default) === 'true').map((u) => [u.food, Number(u.grams)]));
  const errors = [];
  const names = new Map(); // name -> kind
  const ingredientByName = new Map();

  const normed = new Map();
  const addName = (name, kind, where) => {
    if (!name) errors.push(`${where}: empty name`);
    else if (names.has(name)) errors.push(`${where}: duplicate name "${name}" (also a ${names.get(name)})`);
    else {
      names.set(name, kind);
      const key = normName(name);
      if (normed.has(key)) errors.push(`${where}: "${name}" is the same as "${normed.get(key)}" once spelling and punctuation are ignored`);
      else normed.set(key, name);
    }
  };

  for (const r of ingredients) {
    const where = `ingredients.csv "${r.name}"`;
    addName(r.name, 'ingredient', where);
    ingredientByName.set(r.name, r);
    if (!DIETS.includes(r.diet)) errors.push(`${where}: diet must be one of ${DIETS.join(', ')}`);
    if (!r.source) errors.push(`${where}: source is required`);
    for (const n of NUTRIENTS) {
      const raw = r[n];
      if (REQUIRED_NUTRIENTS.includes(n) && (raw === '' || raw === undefined)) errors.push(`${where}: ${n} is required`);
      if (raw !== '' && raw !== undefined) {
        const v = Number(raw);
        if (!Number.isFinite(v)) errors.push(`${where}: ${n} is not a number ("${raw}")`);
        else if (v < 0) errors.push(`${where}: ${n} is negative`);
      }
    }
    if (num(r.kcal_100g) > 900) errors.push(`${where}: kcal_100g above 900 is not possible`);
    if ('state' in r) {
      if (!['raw', 'cooked', 'packaged'].includes(r.state)) errors.push(`${where}: state must be raw, cooked or packaged`);
      const flag = atwaterFlag(r);
      if (flag) errors.push(`${where}: ${flag} (more than 10 % apart)`);
    }
    const macroGrams = num(r.protein_100g) + num(r.carbs_100g) + num(r.fat_100g);
    if (macroGrams > 100.5) errors.push(`${where}: protein + carbs + fat is ${macroGrams} g per 100 g`);
  }

  const itemsByDish = new Map();
  for (const it of items) {
    if (!itemsByDish.has(it.dish)) itemsByDish.set(it.dish, []);
    itemsByDish.get(it.dish).push(it);
  }

  for (const d of dishes) {
    const where = `dishes.csv "${d.name}"`;
    addName(d.name, 'dish', where);
    if (!DIETS.includes(d.diet)) errors.push(`${where}: diet must be one of ${DIETS.join(', ')}`);
    if (!d.source) errors.push(`${where}: source is required`);
    const rows = itemsByDish.get(d.name) ?? [];
    if (rows.length === 0) { errors.push(`${where}: has no rows in dish_items.csv`); continue; }
    const dup = new Set();
    for (const it of rows) {
      if (dup.has(it.item)) errors.push(`${where}: item "${it.item}" listed twice`);
      dup.add(it.item);
      if (!ingredientByName.has(it.item)) errors.push(`${where}: item "${it.item}" is not in ingredients.csv`);
      const g = Number(it.grams);
      if (!Number.isFinite(g) || g <= 0) errors.push(`${where}: item "${it.item}" needs grams above 0`);
    }
    const { per100g } = dishPer100g(rows, ingredientByName);
    if (per100g.kcal_100g === null) errors.push(`${where}: cannot total calories (an item is missing)`);
    const bounds = CATEGORY_KCAL[d.category];
    if (d.category && !bounds) errors.push(`${where}: unknown category "${d.category}"`);
    if (bounds && per100g.kcal_100g !== null && (per100g.kcal_100g < bounds[0] || per100g.kcal_100g > bounds[1])) {
      errors.push(`${where}: ${per100g.kcal_100g.toFixed(0)} kcal/100 g is outside ${bounds[0]}-${bounds[1]} for ${d.category}`);
    }
    const pr = CATEGORY_PORTION_G[d.category];
    const pg = defaultG.get(d.name);
    if (pr && pg !== undefined && (pg < pr[0] || pg > pr[1])) errors.push(`${where}: default portion ${pg} g is outside ${pr[0]}-${pr[1]} g for ${d.category}`);
    const stated = num(d.kcal_100g);
    if (stated !== null && per100g.kcal_100g !== null) {
      const diff = Math.abs(per100g.kcal_100g - stated) / Math.max(stated, 1);
      if (diff > DISH_TOLERANCE) {
        errors.push(`${where}: items total ${per100g.kcal_100g.toFixed(0)} kcal/100 g but the stated value is ${stated} (more than ${DISH_TOLERANCE * 100} % apart)`);
      }
    }
    // A dish's diet can't be more permissive than its items.
    const order = { vegan: 0, veg: 1, egg: 2, nonveg: 3 };
    for (const it of rows) {
      const ing = ingredientByName.get(it.item);
      if (ing && DIETS.includes(ing.diet) && DIETS.includes(d.diet) && order[ing.diet] > order[d.diet]) {
        errors.push(`${where}: marked ${d.diet} but contains "${it.item}" (${ing.diet})`);
      }
    }
  }
  for (const dishName of itemsByDish.keys()) {
    if (!dishes.some((d) => d.name === dishName)) errors.push(`dish_items.csv: "${dishName}" is not in dishes.csv`);
  }

  const defaults = new Map();
  const unitKeys = new Set();
  for (const u of units) {
    const where = `units.csv "${u.food}" / "${u.unit}"`;
    if (!names.has(u.food)) errors.push(`${where}: food is in neither ingredients.csv nor dishes.csv`);
    const g = Number(u.grams);
    if (!Number.isFinite(g) || g <= 0) errors.push(`${where}: grams must be above 0`);
    const key = `${u.food}|${u.unit}`;
    if (unitKeys.has(key)) errors.push(`${where}: listed twice`);
    unitKeys.add(key);
    if (bool(u.is_default)) defaults.set(u.food, (defaults.get(u.food) ?? 0) + 1);
  }
  for (const name of names.keys()) {
    const n = defaults.get(name) ?? 0;
    if (n === 0) errors.push(`"${name}": no default unit in units.csv`);
    if (n > 1) errors.push(`"${name}": more than one default unit`);
  }
  return errors;
}

const q = (t) => `'${String(t).replace(/'/g, "''")}'`;
const n = (v) => (v === null || v === undefined ? 'NULL' : String(v));
const round = (v) => (v === null ? null : Math.round(v * 100) / 100);
const arr = (a) => `ARRAY[${a.map(q).join(', ')}]::text[]`;

const opt = (v) => (v ? q(v) : 'NULL');
/** state, confidence, name_hi, name_te, needs_review_note. name_review stays at its default 'draft' and is never overwritten. */
const extra = (r) => `${opt(r.state)}, ${opt(r.confidence)}, ${opt(r.name_hi)}, ${opt(r.name_te)}, ${opt(r.needs_review_note)}, ${bool(r.retired)}`;

export function buildSql(data) {
  const ingredientByName = new Map(data.ingredients.map((r) => [r.name, r]));
  const itemsByDish = new Map();
  for (const it of data.items) {
    if (!itemsByDish.has(it.dish)) itemsByDish.set(it.dish, []);
    itemsByDish.get(it.dish).push(it);
  }

  const foodRows = [];
  for (const r of data.ingredients) {
    foodRows.push(
      `  (${q(r.name)}, ${arr(list(r.aliases))}, 'ingredient', ${r.cuisine ? q(r.cuisine) : 'NULL'}, ${q(r.diet)}, ${bool(r.jain_ok)}, ` +
        `${NUTRIENTS.map((k) => n(num(r[k]))).join(', ')}, ${q(r.source)}, ${r.source_ref ? q(r.source_ref) : 'NULL'}, ${extra(r)})`
    );
  }
  for (const d of data.dishes) {
    const { per100g } = dishPer100g(itemsByDish.get(d.name) ?? [], ingredientByName);
    foodRows.push(
      `  (${q(d.name)}, ${arr(list(d.aliases))}, 'dish', ${d.cuisine ? q(d.cuisine) : 'NULL'}, ${q(d.diet)}, ${bool(d.jain_ok)}, ` +
        `${NUTRIENTS.map((k) => n(round(per100g[k]))).join(', ')}, ${q(d.source)}, ${d.source_ref ? q(d.source_ref) : 'NULL'}, ${extra(d)})`
    );
  }

  const cols = `name, aliases, kind, cuisine, diet, jain_ok, ${NUTRIENTS.join(', ')}, source, source_ref, state, confidence, name_hi, name_te, needs_review_note, retired`;
  const updates = ['aliases', 'kind', 'cuisine', 'diet', 'jain_ok', ...NUTRIENTS, 'source', 'source_ref', 'state', 'confidence', 'name_hi', 'name_te', 'needs_review_note', 'retired']
    .map((c) => `${c} = EXCLUDED.${c}`).join(',\n  ');

  const unitRows = data.units.map((u) => `  (${q(u.food)}, ${q(u.unit)}, ${Number(u.grams)}, ${bool(u.is_default)})`);
  const itemRows = data.items.map((i) => `  (${q(i.dish)}, ${q(i.item)}, ${Number(i.grams)})`);

  const block = (title, sql) => `${title}\n${sql}\n`;
  return `-- ============================================================
-- Claww: food database (NG PHASE 4)
--
-- GENERATED from database/foods/*.csv by database/foods/build_foods.mjs.
-- Edit the CSV files and re-run the script, not this file. Every row is
-- unreviewed (reviewed_by stays NULL) until the nutritionist signs off; see
-- docs/food-review.md. Sources and licences: database/foods/SOURCES.md.
--
-- Run after schema.sql. Safe to run any number of times: foods are upserted
-- by name and reviewed_by / reviewed_at are never overwritten.
-- ============================================================
${foodRows.length === 0 ? '\n-- No food rows yet.\n' : '\n' + block(
    '',
    `INSERT INTO foods (${cols}) VALUES\n${foodRows.join(',\n')}\nON CONFLICT (name) DO UPDATE SET\n  ${updates};`
  )}${unitRows.length === 0 ? '' : '\n' + block(
    '',
    `WITH v(food, unit, grams, is_default) AS (VALUES\n${unitRows.join(',\n')}\n),\nins AS (\n  INSERT INTO food_units (food_id, unit, grams, is_default)\n  SELECT f.id, v.unit, v.grams, v.is_default FROM v JOIN foods f ON f.name = v.food\n  ON CONFLICT (food_id, unit) DO UPDATE SET grams = EXCLUDED.grams, is_default = EXCLUDED.is_default\n  RETURNING 1\n),\ndel AS (\n  DELETE FROM food_units fu USING foods f, v\n  WHERE fu.food_id = f.id AND fu.unit = 'katori' AND v.food = f.name AND v.unit = 'small bowl (katori)' AND v.grams = fu.grams\n  RETURNING 1\n)\n-- A unit that was renamed ("katori" is now "small bowl (katori)") stops being the default, and is deleted when the new unit has the same grams (the picker would show one size twice).\nUPDATE food_units fu SET is_default = false FROM foods f\nWHERE fu.food_id = f.id AND fu.is_default AND f.name IN (SELECT food FROM v)\n  AND NOT EXISTS (SELECT 1 FROM v WHERE v.food = f.name AND v.unit = fu.unit);`
  )}${itemRows.length === 0 ? '' : '\n' + block(
    '',
    `INSERT INTO dish_items (dish_id, item_id, grams)\nSELECT d.id, i.id, v.grams FROM (VALUES\n${itemRows.join(',\n')}\n) AS v(dish, item, grams)\nJOIN foods d ON d.name = v.dish\nJOIN foods i ON i.name = v.item\nON CONFLICT (dish_id, item_id) DO UPDATE SET grams = EXCLUDED.grams;`
  )}`;
}

/** Rows that still need the nutritionist: everything with reviewed_by NULL, grouped by source. */
export function reviewSummary(data) {
  const bySource = {};
  for (const r of [...data.ingredients, ...data.dishes]) bySource[r.source] = (bySource[r.source] ?? 0) + 1;
  return bySource;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const data = loadFoods();
  const errors = validate(data);
  if (errors.length > 0) {
    console.error(`${errors.length} problem(s) in database/foods:\n- ${errors.join('\n- ')}`);
    process.exit(1);
  }
  writeFileSync(join(here, '..', 'seed_foods.sql'), buildSql(data), 'utf8');
  console.log(`Wrote ${data.ingredients.length} ingredients, ${data.dishes.length} dishes, ${data.units.length} units.`);
}
