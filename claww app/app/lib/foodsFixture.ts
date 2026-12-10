import type { Food } from './foodLookup';
// @ts-ignore build script is plain ESM JavaScript
import { dishPer100g } from '../../database/foods/build_foods.mjs';

// Turns the build script's CSV data into the app's Food shape, for tests.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function foodsForLookup(d: any): Food[] {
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

