// Plan 5 task 5a: builds master_list.csv + breakdowns.csv from the generator files in tools/master/. Deterministic.
// Run from the "claww app" folder: node database/foods/tools/gen_master.mjs   (then node database/foods/build_foods.mjs)
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { FOODS, dishes, stats, csvRow, autoAliases, draftName, ingredientGrams, ingredientInfo } from './master/core.mjs';
import './master/veg.mjs';
import './master/nonveg.mjs';
import './master/staples.mjs';
import './master/tiffin.mjs';
import './master/more.mjs';
import './master/words.mjs';
import './master/added.mjs';
import { methodFor, isBatterDish } from './master/methods.mjs';
import { finishedWeights, yieldHint } from '../../../supabase/functions/_shared/recipeMath.ts';

const NL = String.fromCharCode(10);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
// Named portions from the nutritionist pre-review (one bajji is 40 g, not 131 g; 2 tbsp of chutney is 30 g).
const NAMED = {
  'masala chai': ['cup', 170], 'rajma chawal': ['plate', 350], 'chole bhature': ['plate', 360], 'tomato chutney': ['2 tbsp', 30], 'mint chutney': ['2 tbsp', 30],
  'grilled chicken': ['serving', 150], 'banana bajji': ['piece', 40], 'aloo bonda': ['piece', 50], 'murukku': ['piece', 15],
};
/** [unit, grams] of the default portion: by dish name first, then by category. */
function portionFor(d, whole) {
  const n = d.name.toLowerCase();
  if (d.c === 'rice_dish') return ['plate', /biryani|pulao|pulav/.test(n) ? 300 : 250];
  if (['curry', 'dal', 'dry_veg', 'dry_nonveg'].includes(d.c)) return ['katori', 150];
  if (d.c === 'plate') return ['plate', /roti|chapati|paratha|naan/.test(n) ? 280 : 350];
  if (d.c === 'drink') return d.u[0] === 'peg' ? ['peg', 30] : d.u[0] === 'cup' ? ['cup', clamp(whole, 150, 180)] : ['glass', 250];
  if (NAMED[n]) return NAMED[n];
  if (/thepla/i.test(n)) return ['thepla', 43];
  if (d.c === 'bread') return [d.u[0], clamp(whole, 40, 140)];
  if (d.c === 'tiffin') return [d.u[0], clamp(whole, 40, 200)];
  const R = { fruit: [60, 250], fruit_dish: [100, 250], sweet: [15, 150], snack: [15, 200], soup: [180, 250], salad: [100, 200], global_food: [100, 300], side: [20, 150] }[d.c];
  return [d.u[0] === 'katori' ? 'serving' : d.u[0], R ? Math.round(clamp(whole, R[0], R[1])) : Math.round(whole)];
}
const mHead = 'name,aliases,name_hi,name_te,category,region,diet,typical_unit,typical_grams,extra_units';
const bHead = 'dish,ingredient,household_qty,household_unit,grams,method';
const ml = [mHead];
const bl = [bHead];
const ORDER = ['vegan', 'veg', 'egg', 'nonveg'];
const info = ingredientInfo();
for (const d of dishes) {
  if (/^chole bhature$/i.test(d.name)) d.c = 'plate'; // a real plate is 2 bhature and a katori of chole
  const aliases = [...new Set([...(d.al ?? []), ...autoAliases(d.name)])].filter((a) => a && a !== d.name.toLowerCase()).slice(0, 8);
  const byIng = new Map();
  for (const [ing, qty, unit] of d.items) {
    const gr = unit === 'g' ? qty : qty * (ingredientGrams().get(`${ing}|${unit}`) ?? 0);
    const prev = byIng.get(ing);
    if (!prev) byIng.set(ing, [ing, qty, unit, gr]);
    else byIng.set(ing, [ing, prev[2] === unit ? prev[1] + qty : prev[3] + gr, prev[2] === unit ? unit : 'g', prev[3] + gr]);
  }
  const rows = [...byIng.values()].map(([ing, qty, unit, gr]) => [ing, qty, unit, Math.round(gr * 10) / 10]);
  const methods = rows.map((r) => methodFor(d.name, r[0]));
  const hints = rows.map((r, i) => (methods[i] === 'none' ? undefined : yieldHint(r[0], methods[i], isBatterDish(d.name))));
  // The portion is the finished (cooked) weight, so raw rows are scaled by what they weigh after cooking.
  const rawWhole = rows.reduce((a, r) => a + r[3], 0);
  const finished = finishedWeights(rows.map((r, i) => ({ grams: r[3], method: methods[i], per100: { fat: methods[i] === 'fried' ? 100 : 0 } })), hints).reduce((a, w) => a + w.weight, 0);
  const whole = rawWhole;
  // The breakdown is written for a pot; a logged serving is one household portion, so scale every row down to it.
  const [pUnit, pGrams] = portionFor(d, whole);
  const k = pGrams / finished;
  for (const r of rows) { r[1] = Math.round(r[1] * k * 100) / 100; r[3] = Math.round(r[3] * k * 10) / 10; }
  const total = pGrams;
  const diet = ORDER[Math.max(...rows.map((r) => ORDER.indexOf(info.get(r[0])?.diet ?? 'nonveg')))];
  const unit = pUnit;
  const extra = '';
  ml.push(csvRow([d.name, aliases.join('|'), draftName(d.name, 'hi'), draftName(d.name, 'te'), d.c, d.r, diet, unit, total, extra]));
  for (const r of rows) bl.push(csvRow([d.name, ...r, methods[rows.indexOf(r)]]));
}
writeFileSync(join(FOODS, 'master_list.csv'), ml.join(NL) + NL);
writeFileSync(join(FOODS, 'breakdowns.csv'), bl.join(NL) + NL);
console.log(`master list: ${dishes.length} names, ${bl.length - 1} breakdown rows, duplicates dropped: ${stats.duplicates}`);
if (stats.unknownIngredients.size) { console.log('UNKNOWN ingredients/units:', [...stats.unknownIngredients].join('; ')); process.exitCode = 1; }
