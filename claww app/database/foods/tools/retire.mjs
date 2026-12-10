// Plan 5b task 5: decides which dishes are retired (hidden from search and plans, never deleted) and which duplicates are
// merged into another food. Writes retired.csv (food,reason,merged_into). Deterministic; run after gen_master.mjs.
// Run from the "claww app" folder: node database/foods/tools/retire.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseCsv } from '../build_foods.mjs';
import { FOODS, csvRow } from './master/core.mjs';

const names = [...parseCsv(readFileSync(join(FOODS, 'master_list.csv'), 'utf8')), ...parseCsv(readFileSync(join(FOODS, 'dishes.csv'), 'utf8'))].map((r) => r.name);
const RULES = [
  [/manchurian with roti/i, 'auto-generated combination nobody eats'],
  [/(coconut|jaggery) roti roll/i, 'auto-generated combination nobody eats'],
  [/kadhi style/i, 'auto-generated "Vegetable Kadhi Style" family'],
  [/^(pomfret|squid|crab|mackerel)\b.*(noodles|fried rice|manchurian|chilli|schezwan|hakka|65|lollipop|garlic)/i, 'seafood variant of an Indo-Chinese dish'],
];
const MERGES = [
  [/^(.*) biryani \(brown rice\)$/i, (m) => `${m[1]} biryani`, 'brown-rice copy of the family template'],
  [/^toned milk$/i, () => 'Milk', 'same as Milk, which is now toned'],
  [/^almonds \(handful\)$/i, () => 'Almonds', 'same food as Almonds, whose unit is the handful'],
];
const rows = [];
for (const n of names) {
  const rule = RULES.find(([re]) => re.test(n));
  if (rule) { rows.push([n, rule[1], '']); continue; }
  for (const [re, into, why] of MERGES) {
    const m = n.match(re);
    if (m) { const target = into(m); if (names.includes(target) || target === 'Almonds') rows.push([n, why, names.find((x) => x.toLowerCase() === target.toLowerCase()) ?? target]); }
  }
}
writeFileSync(join(FOODS, 'retired.csv'), ['food,reason,merged_into', ...rows.map(csvRow)].join(String.fromCharCode(10)) + String.fromCharCode(10));
console.log(`retired ${rows.length} rows (${rows.filter((r) => r[2]).length} merged)`);
