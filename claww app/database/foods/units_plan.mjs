// Household units for every food (plan 5b, round 2). Called by loadFoods: the CSVs keep only what was authored, this adds the
// units a person actually says ("1 small bowl", "a glass") and cleans the default grams. Pure: rows in, rows out.

export const BOWL = 'small bowl (katori)';
const RENAME = { katori: BOWL };

const SETS = {
  bowl: [[BOWL, 150], ['big bowl', 250], ['cup', 200], ['tbsp', 15]],
  rice: [['plate', 300], ['bowl', 200], ['cup', 150], ['serving spoon', 60]],
  drink: [['glass', 250], ['cup', 150]],
};
const BOWL_CATS = new Set(['curry', 'dal', 'dry_veg', 'dry_nonveg', 'side', 'soup', 'salad']);

// Dry staples listed raw (raw rice, dal, flours) are weighed, or measured by the spoon, never by bowl or cup: a cup of raw rice is not what a person eats.
const DRY_STAPLE = /\b(rice|dal|atta|flour|besan|poha|dalia|semolina|oats|millet|ragi|lentil)\b/i;

const clean = (g) => (g >= 50 ? Math.round(g / 5) * 5 : Math.round(g));

/** Which set a food gets: by category, then by the unit it is already measured in. */
export function setFor(category, defUnit) {
  if (category === 'drink' || defUnit === 'glass') return 'drink';
  if (category === 'rice_dish' || defUnit === 'plate') return 'rice';
  if (BOWL_CATS.has(category) || defUnit === BOWL || defUnit === 'katori' || defUnit === 'bowl') return 'bowl';
  return null;
}

export function completeUnits(units, foods) {
  const category = new Map(foods.map((f) => [f.name, f.category ?? '']));
  const dry = new Set(foods.filter((f) => f.state === 'raw' && DRY_STAPLE.test(f.name)).map((f) => f.name));
  const by = new Map();
  for (const u of units) {
    const row = { ...u, unit: RENAME[u.unit] ?? u.unit };
    by.set(row.food, [...(by.get(row.food) ?? []), row]);
  }
  const out = [];
  for (const [food, rows] of by) {
    let def = rows.find((r) => String(r.is_default) === 'true') ?? rows[0];
    if (def.unit !== 'g') def.grams = String(clean(Number(def.grams)));
    if (dry.has(food)) {
      const kept = rows.filter((r) => /^(g|tsp|tbsp)$/.test(r.unit));
      for (const r of kept) r.is_default = r.unit === 'g' ? 'true' : 'false';
      rows.length = 0;
      rows.push(...kept);
      if (!rows.some((r) => r.unit === 'g')) rows.push({ food, unit: 'g', grams: '1', is_default: 'false' });
      if (!rows.some((r) => String(r.is_default) === 'true')) rows.find((r) => r.unit === 'g').is_default = 'true';
      def = rows.find((r) => String(r.is_default) === 'true');
    }
    const have = new Set(rows.map((r) => r.unit));
    const add = (unit, grams) => { if (!have.has(unit)) { have.add(unit); rows.push({ food, unit, grams: String(grams), is_default: 'false' }); } };
    const set = dry.has(food) ? null : setFor(category.get(food), def.unit);
    if (dry.has(food)) { add('tsp', 5); add('tbsp', 15); }
    else if (set) for (const [u, g] of SETS[set]) add(u, g);
    else if (def.unit !== 'g') {
      const g = Number(def.grams);
      if (/^(piece|slice)$/.test(def.unit)) add(`2 ${def.unit}s`, g * 2);
      else if (def.unit === 'handful') add('2 handfuls', g * 2);
      else add(`2 ${def.unit}`, g * 2);
    }
    if (!have.has('g')) rows.push({ food, unit: 'g', grams: '1', is_default: 'false' });
    // A food that is only measured in grams still needs one household unit.
    if (rows.filter((r) => r.unit !== 'g').length === 0) add('serving', 100);
    // An old default row ("katori") is renamed above, so only one default remains.
    const defaults = rows.filter((r) => String(r.is_default) === 'true');
    for (const r of defaults.slice(1)) r.is_default = 'false';
    out.push(...rows);
  }
  return out;
}
