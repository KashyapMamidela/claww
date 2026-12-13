import { describe, expect, it } from 'vitest';
// @ts-ignore plain ESM JavaScript
import { dishPer100g, loadFoods } from '../../../database/foods/build_foods.mjs';
import {
  applyContext, candidateChips, DEFAULT_CONTEXT, gramsFor, matchFood, MATCH_THRESHOLD, OIL_FOOD, parseModelOutput, resolveItems, roundQty, routeScan,
  setQuantity, totalsOf, type ModelOutput, type ScanFood,
} from './scanMath.ts';
import { AllVisionProvidersFailed, callVisionProviders, openAiCompatibleProvider, stripJsonFence, type VisionProvider } from './vision.ts';

// The real food database (113 ingredients, 86 dishes) as ScanFood rows.
function loadScanFoods(): ScanFood[] {
  const d = loadFoods();
  const byName = new Map(d.ingredients.map((r: Record<string, string>) => [r.name, r]));
  const num = (v: string | null | undefined) => (v === '' || v === undefined || v === null ? null : Number(v));
  const out: ScanFood[] = [];
  let id = 1;
  const units = (name: string) => d.units.filter((u: Record<string, string>) => u.food === name).map((u: Record<string, string>) => ({ unit: u.unit, grams: Number(u.grams), isDefault: u.is_default === 'true' }));
  for (const r of d.ingredients as Record<string, string>[]) {
    out.push({
      id: id++, name: r.name, aliases: r.aliases ? r.aliases.split('|') : [], kind: 'ingredient',
      kcal100g: Number(r.kcal_100g), protein100g: Number(r.protein_100g), carbs100g: Number(r.carbs_100g), fat100g: Number(r.fat_100g),
      fibre100g: num(r.fibre_100g), ironMg100g: num(r.iron_mg_100g), calciumMg100g: num(r.calcium_mg_100g), vitcMg100g: num(r.vitc_mg_100g), b12Ug100g: num(r.b12_ug_100g), sodiumMg100g: num(r.sodium_mg_100g),
      units: units(r.name),
    });
  }
  for (const r of d.dishes as Record<string, string>[]) {
    const items = d.items.filter((i: Record<string, string>) => i.dish === r.name);
    const { per100g } = dishPer100g(items, byName) as unknown as { per100g: Record<string, number | null> };
    out.push({
      id: id++, name: r.name, aliases: r.aliases ? r.aliases.split('|') : [], kind: 'dish',
      kcal100g: per100g.kcal_100g ?? 0, protein100g: per100g.protein_100g ?? 0, carbs100g: per100g.carbs_100g ?? 0, fat100g: per100g.fat_100g ?? 0,
      fibre100g: per100g.fibre_100g, ironMg100g: per100g.iron_mg_100g, calciumMg100g: per100g.calcium_mg_100g, vitcMg100g: per100g.vitc_mg_100g, b12Ug100g: per100g.b12_ug_100g, sodiumMg100g: per100g.sodium_mg_100g,
      units: units(r.name),
    });
  }
  return out;
}
const FOODS = loadScanFoods();
const oil = FOODS.find((f) => f.name === OIL_FOOD)!;

describe('matching what the model heard to foods', () => {
  const cases: [string, string][] = [
    ['fried rice', 'Vegetable fried rice'],
    ['chicken fried rice', 'Chicken fried rice'],
    ['chapati', 'Roti'],
    ['rotis', 'Roti'],
    ['idly', 'Idli'],
    ['sambhar', 'Sambar'],
    ['boiled egg', 'Boiled eggs'],
    ['chai', 'Chai with sugar'],
    ['curd', 'Curd, plain'],
    ['dal', 'Dal tadka'],
    // From the first live scan of a salad bowl: these all came back "not in the database".
    ['red bell pepper', 'Capsicum, red'],
    ['yellow bell pepper', 'Capsicum, yellow'],
    ['shredded purple cabbage', 'Cabbage, red'],
    ['mixed greens', 'Lettuce and salad greens'],
    ['avocado', 'Avocado'],
    ['chickpeas', 'Chickpeas, boiled'],
    ['sliced avocado', 'Avocado'],
    ['green bell pepper', 'Capsicum, green'],
    ['chopped cabbage', 'Cabbage'],
    ['cherry tomatoes', 'Tomato'],
    ['cherry tomato', 'Tomato'],
    ['rice', 'Rice, cooked'],
    ['white rice', 'Rice, cooked'],
    ['raw rice', 'Rice, white, raw'],
    ['pickle', 'Pickle'],
  ];
  for (const [heard, expected] of cases) {
    it(`"${heard}" is ${expected}`, () => {
      const m = matchFood(heard, FOODS);
      expect(m).not.toBeNull();
      expect(m!.food.name).toBe(expected);
      expect(m!.score).toBeGreaterThanOrEqual(MATCH_THRESHOLD);
    });
  }
  it('a unit a gram-only food lacks uses a typical weight, not 1 gram per unit', () => {
    const avocado = FOODS.find((f) => f.name === 'Avocado')!;
    const greens = FOODS.find((f) => f.name === 'Lettuce and salad greens')!;
    const rice = FOODS.find((f) => f.name === 'Rice, cooked')!;
    expect(gramsFor(greens, 1, 'handful').grams).toBe(30);
    expect(gramsFor(avocado, 1, 'piece').grams).toBe(136);
    const peppers = FOODS.find((f) => f.name === 'Capsicum, red')!;
    expect(gramsFor(peppers, 2, 'tbsp').grams).toBe(30);
    // A food that has its own household unit keeps using it.
    expect(gramsFor(rice, 1, 'katori').grams).toBeGreaterThan(100);
  });

  it('keeps the model gram estimate and uses it only where the food has no household unit for what was named', () => {
    const parsed = parseModelOutput({ isFood: true, isAppropriate: true, dish: 'Salad', confidence: 0.9, candidates: [], items: [
      { name: 'mixed greens', quantity: 2, unit: 'cup', grams: 60 },
      { name: 'roti', quantity: 2, unit: 'roti', grams: 90 },
      { name: 'avocado', quantity: 1, unit: 'piece', grams: 5000 },
    ] });
    expect(parsed!.items[0].grams).toBe(60);
    expect(parsed!.items[2].grams).toBeUndefined(); // an impossible weight is dropped
    const out = resolveItems(parsed!.items, FOODS);
    // greens have no "cup" unit and are measured in grams: the model's 60 g is used, not "2 cups = 2 g" or 400 g
    expect(out[0]).toMatchObject({ unit: 'g', grams: 60 });
    // roti has its own household unit: the household conversion stays (2 x 40 g), the model's 90 g is ignored
    expect(out[1].grams).toBe(80);
    // avocado: the model's 5000 g was impossible and dropped, so the household piece stands
    expect(out[2].grams).toBe(136);
  });

  it('when the household conversion and the model gram estimate disagree a lot, what the model sees wins', () => {
    const avocadoSlices = resolveItems([{ name: 'avocado', quantity: 1, unit: 'piece', grams: 40 }], FOODS)[0];
    expect(avocadoSlices).toMatchObject({ unit: 'g', grams: 40 }); // 136 g vs 40 g
    const roti = resolveItems([{ name: 'roti', quantity: 2, unit: 'roti', grams: 90 }], FOODS)[0];
    expect(roti.grams).toBe(80); // 80 g vs 90 g agree: keep the household unit
    const wholeAvocado = resolveItems([{ name: 'avocado', quantity: 1, unit: 'piece', grams: 150 }], FOODS)[0];
    expect(wholeAvocado.grams).toBe(136);
  });

  it('no oil adds no oil line at all, any other level adds one', () => {
    const base = resolveItems([{ name: 'avocado', quantity: 1, unit: 'g', grams: 60 }], FOODS);
    const none = applyContext(base, { ...DEFAULT_CONTEXT, oil: 'none' }, oil);
    expect(none.some((i) => i.hidden)).toBe(false);
    const light = applyContext(base, { ...DEFAULT_CONTEXT, oil: 'light' }, oil);
    expect(light.filter((i) => i.hidden).length).toBe(1);
  });

  it('something that is not in the database does not match', () => {
    // quinoa is in the database now (USDA, cooked), so the absent food here is one it still does not hold
    expect(matchFood('durian tabbouleh', FOODS)).toBeNull();
    expect(matchFood('', FOODS)).toBeNull();
  });
  it('household units convert to grams, and an unknown unit falls back to the default', () => {
    const roti = FOODS.find((f) => f.name === 'Roti')!;
    expect(gramsFor(roti, 2, 'roti').grams).toBe(80);
    expect(gramsFor(roti, 2, 'pieces').grams).toBe(80);
    expect(gramsFor(roti, 100, 'grams')).toEqual({ grams: 100, unit: 'g' });
    const rice = FOODS.find((f) => f.name === 'Rice, cooked')!;
    expect(gramsFor(rice, 1.5, 'bowl').grams).toBe(225);
    expect(gramsFor(rice, 1, 'furlong').grams).toBe(150);
  });
});

describe('resolving items', () => {
  const items = [
    { name: 'fried rice', quantity: 1.5, unit: 'katori' },
    { name: 'egg', quantity: 1, unit: 'piece' },
    { name: 'cooking oil', quantity: 3, unit: 'tsp' },
    { name: 'mystery garnish', quantity: 1, unit: 'piece' },
  ];
  it('drops the oil the model mentions (oil comes from "how oily?") and keeps unmatched items for the user', () => {
    const r = resolveItems(items, FOODS);
    expect(r.map((i) => i.heard)).toEqual(['fried rice', 'egg', 'mystery garnish']);
    expect(r[0].food).not.toBeNull();
    expect(r[2].food).toBeNull();
    expect(r[1].grams).toBe(50);
  });
});

describe('oil and portion math', () => {
  const base = resolveItems([{ name: 'chicken fried rice', quantity: 1, unit: 'plate' }, { name: 'boiled egg', quantity: 1, unit: 'piece' }], FOODS);
  it('light, normal and heavy add 1, 2 and 3 tsp of oil as a hidden line', () => {
    for (const [oilLevel, tsp] of [['light', 1], ['normal', 2], ['heavy', 3]] as const) {
      const out = applyContext(base, { ...DEFAULT_CONTEXT, oil: oilLevel }, oil);
      const line = out.find((i) => i.key === 'oil')!;
      expect(line.hidden).toBe(true);
      expect(line.qty).toBe(tsp);
      expect(line.grams).toBe(tsp * 5);
    }
  });
  it('heavy oil adds calories, a larger portion scales items in valid steps', () => {
    const normal = totalsOf(applyContext(base, { ...DEFAULT_CONTEXT, oil: 'normal' }, oil)).kcal;
    const heavy = totalsOf(applyContext(base, { ...DEFAULT_CONTEXT, oil: 'heavy' }, oil)).kcal;
    expect(heavy - normal).toBeGreaterThan(40);
    const large = applyContext(base, { ...DEFAULT_CONTEXT, portion: 'large' }, oil);
    for (const i of large.filter((x) => !x.hidden)) {
      const step = i.unit === 'plate' || i.unit === 'katori' ? 0.5 : 1;
      expect(Math.abs(i.qty / step - Math.round(i.qty / step))).toBeLessThan(1e-9);
    }
    expect(totalsOf(large).kcal).toBeGreaterThan(totalsOf(applyContext(base, DEFAULT_CONTEXT, oil)).kcal);
    expect(totalsOf(applyContext(base, { ...DEFAULT_CONTEXT, portion: 'shared' }, oil)).kcal).toBeLessThan(totalsOf(applyContext(base, DEFAULT_CONTEXT, oil)).kcal);
  });
  it('does not change the model items in place', () => {
    const copy = JSON.stringify(base);
    applyContext(base, { place: 'restaurant', oil: 'heavy', portion: 'large' }, oil);
    expect(JSON.stringify(base)).toBe(copy);
  });
  it('a stepper changes grams and calories from the database', () => {
    const rice = base[0];
    const more = setQuantity(rice, rice.qty + 0.5);
    expect(more.grams).toBeGreaterThan(rice.grams);
    expect(totalsOf([more]).kcal).toBeGreaterThan(totalsOf([rice]).kcal);
    expect(roundQty(0.2, 'katori')).toBe(0.5);
    expect(roundQty(2.2, 'tsp')).toBe(2);
  });
});

describe('model output validation and confidence routing', () => {
  const good = { isFood: true, isAppropriate: true, dish: 'Chicken fried rice', items: [{ name: 'fried rice', quantity: 1, unit: 'plate' }], confidence: 0.8, candidates: ['Egg fried rice', 'Chicken fried rice', 'Veg pulao'] };
  it('accepts a well-formed answer and drops bad items', () => {
    const o = parseModelOutput({ ...good, items: [...good.items, { name: '', quantity: 1 }, { name: 'x', quantity: -2 }, { name: 'y', quantity: 500 }] })!;
    expect(o.items).toHaveLength(1);
    expect(parseModelOutput({ ...good, confidence: 7 })!.confidence).toBe(1);
    expect(parseModelOutput({ isFood: 'yes' })).toBeNull();
    expect(parseModelOutput({ ...good, items: [] })).toBeNull();
    expect(parseModelOutput({ ...good, confidence: 'high' })).toBeNull();
    expect(parseModelOutput(null)).toBeNull();
  });
  it('routes: ok, not sure under 0.5 or with no match, blocked', () => {
    const o = parseModelOutput(good) as ModelOutput;
    expect(routeScan(o, 3)).toBe('ok');
    expect(routeScan({ ...o, confidence: 0.49 }, 3)).toBe('not_sure');
    expect(routeScan({ ...o, confidence: 0.5 }, 3)).toBe('ok');
    expect(routeScan(o, 0)).toBe('not_sure');
    expect(routeScan({ ...o, isFood: false }, 0)).toBe('blocked_not_food');
    expect(routeScan({ ...o, isAppropriate: false }, 3)).toBe('blocked_inappropriate');
  });
  it('the Not sure chips are up to four distinct dishes', () => {
    const o = parseModelOutput(good) as ModelOutput;
    expect(candidateChips(o)).toEqual(['Egg fried rice', 'Chicken fried rice', 'Veg pulao']);
    expect(candidateChips({ ...o, candidates: ['A', 'B', 'C', 'D', 'E'] })).toHaveLength(4);
  });
});

describe('vision providers: order, timeout and validation', () => {
  const ok = (name: string, text: string, delay = 0): VisionProvider => ({ name, call: () => new Promise((r) => setTimeout(() => r(text), delay)) });
  const fail = (name: string): VisionProvider => ({ name, call: () => Promise.reject(new Error('HTTP 503')) });
  const parse = (t: string) => (t === 'bad' ? null : t.toUpperCase());

  it('the first provider that answers wins and the rest are not called', async () => {
    let called = 0;
    const second: VisionProvider = { name: 'backup', call: () => { called += 1; return Promise.resolve('b'); } };
    const r = await callVisionProviders([ok('groq', 'a'), second], 's', 'u', 'img', parse);
    expect(r.provider).toBe('groq');
    expect(r.value).toBe('A');
    expect(called).toBe(0);
  });
  it('if Groq fails the backup answers, and both attempts are recorded', async () => {
    const r = await callVisionProviders([fail('groq'), ok('backup', 'b')], 's', 'u', 'img', parse);
    expect(r.provider).toBe('backup');
    expect(r.attempts.map((a) => [a.provider, a.ok])).toEqual([['groq', false], ['backup', true]]);
  });
  it('a provider that times out moves on within the timeout, and the whole thing stays inside two timeouts', async () => {
    const started = Date.now();
    const r = await callVisionProviders([ok('slow', 'a', 400), ok('backup', 'b', 10)], 's', 'u', 'img', parse, 80);
    expect(r.provider).toBe('backup');
    expect(Date.now() - started).toBeLessThan(400);
    expect(r.attempts[0].error).toContain('timed out');
  });
  it('an answer that fails validation counts as a failure', async () => {
    const r = await callVisionProviders([ok('groq', 'bad'), ok('backup', 'b')], 's', 'u', 'img', parse);
    expect(r.provider).toBe('backup');
    expect(r.attempts[0].error).toContain('validation');
  });
  it('all failing is reported with every attempt', async () => {
    await expect(callVisionProviders([fail('groq'), fail('backup')], 's', 'u', 'img', parse)).rejects.toBeInstanceOf(AllVisionProvidersFailed);
  });
  it('the backup provider speaks the OpenAI chat format', async () => {
    let seen: { url: string; body: Record<string, unknown>; auth: string } | null = null;
    const fakeFetch = (async (url: string, init: { body: string; headers: Record<string, string> }) => {
      seen = { url, body: JSON.parse(init.body), auth: init.headers.Authorization };
      return { ok: true, json: async () => ({ choices: [{ message: { content: '{"x":1}' } }] }) };
    }) as unknown as typeof fetch;
    const p = openAiCompatibleProvider({ name: 'backup:test', url: 'https://example.test/v1/chat/completions', key: 'k', model: 'm' }, fakeFetch);
    expect(await p.call('sys', 'user', 'data:image/jpeg;base64,AAA', new AbortController().signal)).toBe('{"x":1}');
    expect(seen!.auth).toBe('Bearer k');
    expect(seen!.body.model).toBe('m');
  });

  it('repeats once without JSON mode when the provider rejects it, and removes a code fence', async () => {
    const bodies: Record<string, unknown>[] = [];
    const fakeFetch = (async (_url: string, init: { body: string }) => {
      const body = JSON.parse(init.body);
      bodies.push(body);
      if (body.response_format) return { ok: false, status: 400, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: '```json\n{"x":2}\n```' } }] }) };
    }) as unknown as typeof fetch;
    const p = openAiCompatibleProvider({ name: 'backup:test', url: 'https://example.test', key: 'k', model: 'm' }, fakeFetch);
    expect(await p.call('s', 'u', 'data:image/jpeg;base64,AAA', new AbortController().signal)).toBe('{"x":2}');
    expect(bodies.length).toBe(2);
    expect(bodies[0].response_format).toBeDefined();
    expect(bodies[1].response_format).toBeUndefined();
  });

  it('retries without thinking and JSON mode together when the provider rejects them', async () => {
    const bodies: Record<string, unknown>[] = [];
    const fakeFetch = (async (_url: string, init: { body: string }) => {
      const body = JSON.parse(init.body);
      bodies.push(body);
      if (body.reasoning_effort) return { ok: false, status: 400, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: '{"x":3}' } }] }) };
    }) as unknown as typeof fetch;
    const p = openAiCompatibleProvider({ name: 'g', url: 'https://example.test', key: 'k', model: 'm', reasoningEffort: 'low' }, fakeFetch);
    expect(await p.call('s', 'u', 'data:image/jpeg;base64,AAA', new AbortController().signal)).toBe('{"x":3}');
    expect(bodies[0].reasoning_effort).toBe('low');
    expect(bodies[1].reasoning_effort).toBeUndefined();
    expect(bodies[1].response_format).toBeUndefined();
  });

  it('gives each provider its own time limit and moves on at once when one fails', async () => {
    const order: string[] = [];
    const slow: VisionProvider = { name: 'slow', timeoutMs: 30, call: () => new Promise(() => {}) };
    const bad: VisionProvider = { name: 'bad', call: async () => { order.push('bad'); throw new Error('HTTP 429'); } };
    const good: VisionProvider = { name: 'good', call: async () => { order.push('good'); return '{"ok":true}'; } };
    const r = await callVisionProviders([slow, bad, good], 's', 'u', 'img', (t) => JSON.parse(t), 5000);
    expect(r.provider).toBe('good');
    expect(r.attempts.map((x) => x.provider)).toEqual(['slow', 'bad', 'good']);
    expect(order).toEqual(['bad', 'good']);
  });

  it('stops starting new providers once the total deadline has passed', async () => {
    const a: VisionProvider = { name: 'a', call: async () => { await new Promise((r) => setTimeout(r, 40)); throw new Error('x'); } };
    const b: VisionProvider = { name: 'b', call: async () => '{"ok":true}' };
    await expect(callVisionProviders([a, b], 's', 'u', 'img', (t) => JSON.parse(t), 1000, 10)).rejects.toBeInstanceOf(AllVisionProvidersFailed);
  });

  it('hedged: a slow first provider does not hold the answer up, the next one starts after the hedge delay', async () => {
    const slow: VisionProvider = { name: 'slow', call: () => new Promise((r) => setTimeout(() => r('{"from":"slow"}'), 500)) };
    const fast: VisionProvider = { name: 'fast', call: async () => '{"from":"fast"}' };
    const started = Date.now();
    const r = await callVisionProviders([slow, fast], 's', 'u', 'img', (x) => JSON.parse(x), 2000, 28000, 30);
    expect(r.provider).toBe('fast');
    expect(Date.now() - started).toBeLessThan(300);
  });

  it('hedged: a failure starts the next provider at once, and all failing reports every attempt', async () => {
    const bad = (name: string): VisionProvider => ({ name, call: async () => { throw new Error('HTTP 503'); } });
    await expect(callVisionProviders([bad('a'), bad('b'), bad('c')], 's', 'u', 'img', (x) => JSON.parse(x), 2000, 28000, 1000)).rejects.toBeInstanceOf(AllVisionProvidersFailed);
    const ok: VisionProvider = { name: 'ok', call: async () => '{"x":1}' };
    const r = await callVisionProviders([bad('a'), ok], 's', 'u', 'img', (x) => JSON.parse(x), 2000, 28000, 5000);
    expect(r.provider).toBe('ok');
  });

  it('stripJsonFence leaves plain JSON alone', () => {
    expect(stripJsonFence('{"a":1}')).toBe('{"a":1}');
    expect(stripJsonFence('```\n{"a":1}\n```')).toBe('{"a":1}');
  });
});

// Plan 6 task 5: diet-aware scanning (R26, R23), curry before plain ingredient (D8), no loose wrong food (D4).
describe('scanner rules: diet, curry, strict matches', () => {
  const food = (id: number, name: string, kind: 'ingredient' | 'dish', diet: 'veg' | 'nonveg' | 'vegan' | 'egg' | null, aliases: string[] = []): ScanFood => ({
    id, name, aliases, kind, diet, kcal100g: 100, protein100g: 5, carbs100g: 10, fat100g: 3, fibre100g: null, ironMg100g: null, calciumMg100g: null, vitcMg100g: null, b12Ug100g: null, sodiumMg100g: null,
    units: [{ unit: 'katori', grams: 150, isDefault: true }],
  });
  const foods = [
    food(1, 'Chicken', 'ingredient', 'nonveg'), food(2, 'Soya chunks', 'ingredient', 'vegan'), food(3, 'Paneer', 'ingredient', 'veg'),
    food(4, 'Potato', 'ingredient', 'vegan'), food(5, 'Aloo sabzi', 'dish', 'vegan', ['potato fry']), food(6, 'Egg', 'ingredient', 'egg'),
  ];
  const veg = { dietaryRestrictions: ['Vegetarian'], avoid: [] as string[] };

  it('a vegetarian never gets chicken: the first allowed candidate is used and marked check this (R26, R23)', () => {
    const [r] = resolveItems([{ name: 'chicken pieces', quantity: 1, unit: 'katori', candidates: ['soya chunks', 'paneer'] }], foods, veg);
    expect(r.food?.name).toBe('Soya chunks');
    expect(r.check).toBe(true);
    expect(r.choices).toEqual(['Soya chunks', 'Paneer']);
  });
  it('with no allowed candidate the item is left for the person to pick, never chicken', () => {
    const [r] = resolveItems([{ name: 'chicken pieces', quantity: 1, unit: 'katori' }], foods, veg);
    expect(r.food).toBeNull();
  });
  it('a non-vegetarian still gets chicken, and an eggetarian gets egg but a vegetarian does not', () => {
    expect(resolveItems([{ name: 'chicken', quantity: 1, unit: 'katori' }], foods, { dietaryRestrictions: [], avoid: [] })[0].food?.name).toBe('Chicken');
    expect(resolveItems([{ name: 'egg', quantity: 1, unit: 'katori' }], foods, veg)[0].food).toBeNull();
    expect(resolveItems([{ name: 'egg', quantity: 1, unit: 'katori' }], foods, { dietaryRestrictions: ['Eggetarian'], avoid: [] })[0].food?.name).toBe('Egg');
  });
  it('foods on the avoid list are never chosen', () => {
    expect(resolveItems([{ name: 'paneer', quantity: 1, unit: 'katori' }], foods, { dietaryRestrictions: [], avoid: ['paneer'] })[0].food).toBeNull();
  });
  it('look-alike candidates become choice chips even when the first guess is allowed', () => {
    const [r] = resolveItems([{ name: 'paneer', quantity: 1, unit: 'katori', candidates: ['soya chunks'] }], foods, veg);
    expect(r.food?.name).toBe('Paneer');
    expect(r.choices).toContain('Soya chunks');
  });
  it('potato curry in a bowl is a curry dish, not plain potato (D8)', () => {
    expect(matchFood('potato curry', foods)?.food.name).toBe('Aloo sabzi');
  });
  it('a dish name never becomes its first ingredient: paneer butter masala is not Paneer (D4)', () => {
    expect(matchFood('paneer butter masala', foods)).toBeNull();
  });
  it('a plain name still matches the plain food, and descriptor words are ignored', () => {
    expect(matchFood('chicken pieces', foods)?.food.name).toBe('Chicken');
    expect(matchFood('boiled potato', foods)?.food.name).toBe('Potato');
  });
  it('the model output keeps up to 3 candidates per item', () => {
    const out = parseModelOutput({ isFood: true, isAppropriate: true, dish: 'x', confidence: 0.9, candidates: [], items: [{ name: 'chicken', quantity: 1, unit: 'katori', candidates: ['a', 'b', 'c', 'd'] }] });
    expect(out?.items[0].candidates).toEqual(['a', 'b', 'c']);
  });
});
