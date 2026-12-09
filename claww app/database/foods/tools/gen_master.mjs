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

const NL = String.fromCharCode(10);
const mHead = 'name,aliases,name_hi,name_te,category,region,diet,typical_unit,typical_grams,extra_units';
const bHead = 'dish,ingredient,household_qty,household_unit,grams';
const ml = [mHead];
const bl = [bHead];
const ORDER = ['vegan', 'veg', 'egg', 'nonveg'];
const info = ingredientInfo();
for (const d of dishes) {
  const aliases = [...new Set([...(d.al ?? []), ...autoAliases(d.name)])].filter((a) => a && a !== d.name.toLowerCase()).slice(0, 8);
  const byIng = new Map();
  for (const [ing, qty, unit] of d.items) {
    const gr = unit === 'g' ? qty : qty * (ingredientGrams().get(`${ing}|${unit}`) ?? 0);
    const prev = byIng.get(ing);
    if (!prev) byIng.set(ing, [ing, qty, unit, gr]);
    else byIng.set(ing, [ing, prev[2] === unit ? prev[1] + qty : prev[3] + gr, prev[2] === unit ? unit : 'g', prev[3] + gr]);
  }
  const rows = [...byIng.values()].map(([ing, qty, unit, gr]) => [ing, qty, unit, Math.round(gr * 10) / 10]);
  const total = Math.round(rows.reduce((a, r) => a + r[3], 0));
  const diet = ORDER[Math.max(...rows.map((r) => ORDER.indexOf(info.get(r[0])?.diet ?? 'nonveg')))];
  const unit = d.u[0] === 'katori' ? 'serving' : d.u[0];
  const extra = d.u[0] === 'katori' ? 'katori=' + d.u[1] : '';
  ml.push(csvRow([d.name, aliases.join('|'), draftName(d.name, 'hi'), draftName(d.name, 'te'), d.c, d.r, diet, unit, total, extra]));
  for (const r of rows) bl.push(csvRow([d.name, ...r]));
}
writeFileSync(join(FOODS, 'master_list.csv'), ml.join(NL) + NL);
writeFileSync(join(FOODS, 'breakdowns.csv'), bl.join(NL) + NL);
console.log(`master list: ${dishes.length} names, ${bl.length - 1} breakdown rows, duplicates dropped: ${stats.duplicates}`);
if (stats.unknownIngredients.size) { console.log('UNKNOWN ingredients/units:', [...stats.unknownIngredients].join('; ')); process.exitCode = 1; }
