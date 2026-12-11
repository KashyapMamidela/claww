// NG PHASE 4: pure food lookup. Search by name and alias, units for a food, nutrients for qty x unit.
// No I/O so Vitest can test it; lib/foodDb.ts loads the rows from Supabase and caches them.

export interface FoodUnit {
  unit: string;
  grams: number;
  isDefault: boolean;
}

export interface Food {
  id: number;
  name: string;
  aliases: string[];
  kind: 'ingredient' | 'dish';
  cuisine: string | null;
  diet: 'veg' | 'egg' | 'nonveg' | 'vegan' | null;
  jainOk: boolean;
  kcal100g: number;
  protein100g: number;
  carbs100g: number;
  fat100g: number;
  fibre100g: number | null;
  ironMg100g: number | null;
  calciumMg100g: number | null;
  vitcMg100g: number | null;
  b12Ug100g: number | null;
  sodiumMg100g: number | null;
  sugar100g: number | null;
  costInr100g: number | null;
  units: FoodUnit[];
  /** True once the nutritionist has signed the row off. */
  reviewed: boolean;
}

export interface Nutrients {
  grams: number;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fibreG: number | null;
  ironMg: number | null;
  calciumMg: number | null;
  vitcMg: number | null;
  b12Ug: number | null;
  sodiumMg: number | null;
  sugarG: number | null;
  costInr: number | null;
}

export function normalise(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** "katoris" -> "katori", "glasses" -> "glass", "g" stays "g". */
function singular(word: string): string {
  if (word.length <= 3) return word;
  if (word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (word.endsWith('sses') || word.endsWith('shes') || word.endsWith('ches')) return word.slice(0, -2);
  if (word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
  return word;
}

const FRACTIONS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };

const NUMBER_WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, half: 0.5, quarter: 0.25 };

function parseNumber(token: string): number | null {
  if (NUMBER_WORDS[token.toLowerCase()] !== undefined) return NUMBER_WORDS[token.toLowerCase()];
  if (FRACTIONS[token] !== undefined) return FRACTIONS[token];
  const mixed = token.match(/^(\d+)([½¼¾⅓⅔])$/);
  if (mixed) return Number(mixed[1]) + FRACTIONS[mixed[2]];
  if (/^\d+\/\d+$/.test(token)) {
    const [a, b] = token.split('/').map(Number);
    return b > 0 ? a / b : null;
  }
  if (/^\d+(\.\d+)?$/.test(token)) return Number(token);
  return null;
}

export interface ParsedQuery {
  qty: number | null;
  /** A word right after the number that may be a unit ("katori" in "1 katori dal"); the caller checks it against the food's units. */
  unitWord: string | null;
  /** What is left to search for, normalised. */
  text: string;
}

/**
 * "2 roti" -> qty 2, unitWord "roti", text "roti" (roti is also the food, so the search uses the text and the
 * caller falls back to the default unit); "1 katori dal" -> qty 1, unitWord "katori", text "dal";
 * "200g paneer" -> qty 200, unitWord "g"; "chai" -> no quantity.
 */
export function parseQuery(input: string): ParsedQuery {
  const compact = input.trim().replace(/^(\d+(?:\.\d+)?)([a-zA-Z]+)\b/, '$1 $2');
  const tokens = compact.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return { qty: null, unitWord: null, text: '' };
  const qty = parseNumber(tokens[0]);
  if (qty === null) return { qty: null, unitWord: null, text: normalise(compact) };
  const rest = tokens.slice(1);
  if (rest.length === 0) return { qty, unitWord: null, text: '' };
  const unitWord = singular(normalise(rest[0]));
  // Only a real measure word is dropped from the search ("1 katori dal" -> dal); "3 idli sambar" keeps idli.
  const textTokens = rest.length > 1 && (MEASURE_WORDS.has(unitWord) || unitWord === 'g') ? rest.slice(1) : rest;
  return { qty, unitWord: unitWord || null, text: stripFiller(normalise(textTokens.join(' '))) };
}

const MEASURE_WORDS = new Set(['katori', 'bowl', 'cup', 'glass', 'plate', 'piece', 'slice', 'tsp', 'tbsp', 'spoon', 'scoop', 'serving', 'handful', 'ml', 'gram', 'kg', 'litre', 'liter', 'pack', 'packet', 'bottle', 'can', 'small', 'large', 'medium', 'big']);
const SIZE_WORDS = new Set(['a', 'an', 'one', 'two', 'three', 'four', 'half', 'full', 'some', 'little', 'small', 'big', 'large', 'medium', 'quarter']);
const FILLER = new Set(['of', 'the', 'with', 'and', 'in', 'a', 'an']);

/** "a cup of chai" -> "chai", "half plate maggi" -> "maggi", "handful of almonds" -> "almonds", "pesarattu with upma" -> "pesarattu upma". */
export function stripFiller(text: string): string {
  const words = text.split(' ').filter(Boolean);
  let i = 0;
  while (i < words.length - 1 && (SIZE_WORDS.has(words[i]) || MEASURE_WORDS.has(singular(words[i])) || FILLER.has(words[i]))) i++;
  return words.slice(i).filter((w, k) => k === 0 || !FILLER.has(w)).join(' ');
}

/** Spelling-insensitive form: aa/ee/oo/ii shorten, doubled letters collapse, aspirates drop their h, w is v, a trailing y/i/e/ai blur. "paalak" = "palak", "gobhi" = "gobi", "paneer" = "panir". */
export function fold(word: string): string {
  return word
    .replace(/(.)\1+/g, '$1')
    .replace(/([bdgk])h/g, '$1')
    .replace(/w/g, 'v')
    .replace(/iy/g, 'i');
}

/** Edit distance, stopping early once it passes `max`. */
export function within(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  // one swapped neighbour pair ("panner" for "paneer") counts as one slip
  if (max >= 1 && a.length === b.length) {
    const d = [...a].map((c, i) => (c === b[i] ? -1 : i)).filter((i) => i >= 0);
    if (d.length === 2 && d[1] === d[0] + 1 && a[d[0]] === b[d[1]] && a[d[1]] === b[d[0]]) return true;
  }
  const prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (Math.min(...cur) > max) return false;
    for (let j = 0; j <= b.length; j++) prev[j] = cur[j];
  }
  return prev[b.length] <= max;
}

/**
 * Rank a query against a food. 0 means no match. Exact name or alias beats a prefix, which beats whole
 * words, which beats a substring; ties go to the shorter name, and a dish beats an ingredient, since what
 * people log is mostly dishes.
 */
export function matchScore(food: Food, query: string): number {
  const q = normalise(query);
  if (!q) return 0;
  const name = normalise(food.name);
  const aliases = food.aliases.map(normalise);
  const words = q.split(' ');
  const wordsOf = (s: string) => s.split(' ');

  let best = 0;
  const consider = (s: string, exact: number, prefix: number, wordHit: number, sub: number) => {
    if (s === q) best = Math.max(best, exact);
    else if (s.startsWith(q)) best = Math.max(best, prefix);
    else if (words.every((w) => wordsOf(s).some((t) => t.startsWith(w)))) best = Math.max(best, wordHit);
    else if (s.includes(q)) best = Math.max(best, sub);
  };
  consider(name, 100, 70, 50, 30);
  for (const a of aliases) consider(a, 90, 60, 45, 25);
  if (best === 0) return 0;
  const lengthBonus = Math.max(0, 10 - Math.floor(name.length / 4)) / 10; // < 1, only breaks ties
  const kindBonus = food.kind === 'dish' ? 0.5 : 0;
  return best + lengthBonus + kindBonus;
}

const foldText = (t: string) => t.split(' ').map(fold).join(' ');
const vocabCache = new WeakMap<Food[], Map<string, string>>();

/** Every word of every name and alias, folded -> the most common spelling of it. */
function vocabularyOf(foods: Food[]): Map<string, string> {
  let v = vocabCache.get(foods);
  if (v) return v;
  const counts = new Map<string, number>();
  for (const f of foods) for (const t of [f.name, ...f.aliases]) for (const w of normalise(t).split(' ')) if (w.length >= 2) counts.set(w, (counts.get(w) ?? 0) + 1);
  v = new Map();
  for (const [w, c] of [...counts].sort((a, b) => b[1] - a[1])) if (!v.has(fold(w))) v.set(fold(w), w);
  // Keep the exact spellings too, so a word that exists is never "corrected".
  for (const w of counts.keys()) if (!v.has(w)) v.set(w, w);
  vocabCache.set(foods, v);
  return v;
}

/** Fixes each unknown word of 5+ letters that is one edit from a known word ("chiken" -> "chicken"). Known and short words are left alone. */
export function correctQuery(foods: Food[], q: string): string {
  const vocab = vocabularyOf(foods);
  const known = new Set(vocab.values());
  return q
    .split(' ')
    .map((w) => {
      if (w.length < 5 || known.has(w)) return w;
      const f = vocab.get(fold(w));
      if (f) return f;
      for (const k of known) if (k.length >= 5 && within(w, k, 1)) return k;
      return w;
    })
    .join(' ');
}

const nameCache = new WeakMap<Food, { names: string[]; folded: string[]; squashed: string[] }>();
function namesOf(f: Food) {
  let c = nameCache.get(f);
  if (!c) {
    const names = [f.name, ...f.aliases].map(normalise);
    c = { names, folded: names.map(foldText), squashed: names.map((n) => n.replace(/ /g, '')) };
    nameCache.set(f, c);
  }
  return c;
}

function rank(foods: Food[], q: string, useCounts: Record<number, number>) {
  const folded = foldText(q);
  const squashed = q.replace(/ /g, '');
  return foods
    .map((f) => {
      let s = matchScore(f, q);
      if (s === 0) {
        // Same word spelled differently ("paalak paneer"), or run together ("vadapav").
        const c = namesOf(f);
        if (c.folded.some((n) => n === folded)) s = 88;
        else if (squashed.length >= 5 && c.squashed.some((n) => n === squashed)) s = 86;
        else if (c.folded.some((n) => n.startsWith(folded) || folded.split(' ').every((w) => n.split(' ').some((t) => t.startsWith(w))))) s = 40;
      }
      return { f, s };
    })
    .filter((x) => x.s > 0);
}

/** Last resort: foods that share some of the words, the first word counting double ("pesarattu upma" finds Pesarattu). */
function partial(foods: Food[], q: string) {
  const words = foldText(q).split(' ').filter((w) => w.length >= 3);
  if (words.length < 2) return [];
  return foods
    .map((f) => {
      const hay = [f.name, ...f.aliases].map((t) => foldText(normalise(t)).split(' '));
      let best = 0;
      for (const tokens of hay) {
        const hit = words.reduce((acc, w, i) => acc + (tokens.some((t) => t === w) ? (i === 0 ? 2 : 1) : 0), 0);
        const miss = tokens.filter((t) => !words.includes(t)).length;
        best = Math.max(best, hit * 10 - miss);
      }
      return { f, s: best > 0 ? 1 + best / 100 : 0 };
    })
    .filter((x) => x.s > 1);
}

export function searchFoods(foods: Food[], query: string, limit = 8, useCounts: Record<number, number> = {}): Food[] {
  const { text } = parseQuery(query);
  // Unknown words of 5+ letters that are one slip from a known word are fixed first ("panner" -> "paneer").
  const q = correctQuery(foods, stripFiller(text || normalise(query)));
  let hits = rank(foods, q, useCounts);
  if (hits.length === 0) hits = partial(foods, q);
  return hits
    .sort((a, b) => b.s - a.s || (useCounts[b.f.id] ?? 0) - (useCounts[a.f.id] ?? 0) || a.f.name.localeCompare(b.f.name))
    .slice(0, limit)
    .map((x) => x.f);
}

export function defaultUnit(food: Food): FoodUnit {
  return food.units.find((u) => u.isDefault) ?? food.units[0] ?? { unit: 'g', grams: 100, isDefault: true };
}

/** Units a food can be measured in, default first, always ending with grams. */
export function unitsFor(food: Food): FoodUnit[] {
  const def = defaultUnit(food);
  const rest = food.units.filter((u) => u.unit !== def.unit && u.unit !== 'g');
  return [def, ...rest, { unit: 'g', grams: 1, isDefault: false }].filter((u, i, all) => all.findIndex((x) => x.unit === u.unit) === i);
}

/** A unit by the word a person says: the whole label first, then any word of it ("katori" or "bowl" finds "small bowl (katori)"). */
export function findUnit(food: Food, word: string): FoodUnit | undefined {
  const w = singular(normalise(word));
  const label = (u: FoodUnit) => singular(normalise(u.unit));
  return food.units.find((u) => label(u) === w) ?? food.units.find((u) => normalise(u.unit).split(' ').map(singular).includes(w));
}

/** "1 small bowl (katori) · 150 g" for the unit picker; grams read "grams". */
/** The short name people say: no brackets, no size word ("small bowl (katori)" -> "bowl"). Search still knows katori. */
export function unitName(unit: string): string {
  return unit.replace(/\s*\(.*?\)/g, '').replace(/^(small|medium|large|big)\s+/i, '').trim() || unit;
}

/** The unit picker lists units only (roti, bowl, cup, grams), never amounts. */
export function unitLabel(u: FoodUnit): string {
  return u.unit === 'g' ? 'grams' : unitName(u.unit);
}

/** Quick quantity chips: half, one, one and a half, two of a unit; 50 / 100 / 150 / 200 for grams. */
export function quickQuantities(unit: string): { label: string; qty: number }[] {
  return unit === 'g'
    ? [50, 100, 150, 200].map((q) => ({ label: `${q} g`, qty: q }))
    : [{ label: '½', qty: 0.5 }, { label: '1', qty: 1 }, { label: '1½', qty: 1.5 }, { label: '2', qty: 2 }];
}

/** Grams for `qty` of `unitWord` (or the default unit when the word is not one of the food's units). */
export function gramsFor(food: Food, qty: number, unitWord?: string | null): number {
  const word = unitWord ? singular(normalise(unitWord)) : null;
  if (word === 'g' || word === 'gm' || word === 'gram' || word === 'gms') return qty;
  const unit = word ? findUnit(food, word) : undefined;
  return qty * (unit ?? defaultUnit(food)).grams;
}

const scale = (v: number | null, grams: number, digits: number): number | null => {
  if (v === null) return null;
  const f = 10 ** digits;
  return Math.round(((v * grams) / 100) * f) / f;
};

export function nutrientsFor(food: Food, grams: number): Nutrients {
  return {
    grams: Math.round(grams * 10) / 10,
    kcal: scale(food.kcal100g, grams, 0) ?? 0,
    proteinG: scale(food.protein100g, grams, 1) ?? 0,
    carbsG: scale(food.carbs100g, grams, 1) ?? 0,
    fatG: scale(food.fat100g, grams, 1) ?? 0,
    fibreG: scale(food.fibre100g, grams, 1),
    ironMg: scale(food.ironMg100g, grams, 2),
    calciumMg: scale(food.calciumMg100g, grams, 0),
    vitcMg: scale(food.vitcMg100g, grams, 1),
    b12Ug: scale(food.b12Ug100g, grams, 2),
    sodiumMg: scale(food.sodiumMg100g, grams, 0),
    sugarG: scale(food.sugar100g, grams, 1),
    costInr: scale(food.costInr100g, grams, 1),
  };
}

export interface Resolved {
  food: Food;
  qty: number;
  unit: string;
  nutrients: Nutrients;
}

/** "2 roti" or "1 katori dal" -> the best matching food with quantity, unit and nutrients; null when nothing matches. */
export function resolveFood(foods: Food[], input: string, useCounts: Record<number, number> = {}): Resolved | null {
  const parsed = parseQuery(input);
  const food = searchFoods(foods, input, 1, useCounts)[0];
  if (!food) return null;
  const qty = parsed.qty ?? 1;
  const word = parsed.unitWord;
  const matchesUnit = word && (word === 'g' || findUnit(food, word));
  const unit = matchesUnit ? (word === 'g' ? 'g' : (findUnit(food, word)?.unit ?? 'g')) : defaultUnit(food).unit;
  const grams = gramsFor(food, qty, matchesUnit ? word : null);
  return { food, qty, unit, nutrients: nutrientsFor(food, grams) };
}

/** The foods to keep on the phone: the most used first, then the rest in name order, up to `max`. */
export function pickCacheSet(foods: Food[], useCounts: Record<number, number>, max = 200): Food[] {
  return [...foods]
    .sort((a, b) => (useCounts[b.id] ?? 0) - (useCounts[a.id] ?? 0) || a.name.localeCompare(b.name))
    .slice(0, max);
}

/**
 * v2 plan 3 (R55): the full list when the fetch worked, else the saved set, else nothing. The saved 200 is only the
 * offline fallback: using it while online (as the 24 h cache did) hid every food outside the 200 most used.
 */
export function chooseFoodList(i: { online: Food[] | null; cached: Food[] | null }): Food[] {
  if (i.online) return i.online;
  return i.cached ?? [];
}
