import { describe, expect, it } from 'vitest';
import { foodToDraftItem, looksLikeHerb, startAmount, scanItemToDraft, searchWordFor, toLocalIso } from './draftBuild';
import { draftTotals } from './mealDraft';
import type { Food } from './foodLookup';

const roti = { id: 5, name: 'Roti', kcal100g: 300, protein100g: 9, carbs100g: 50, fat100g: 7, fibre100g: null, ironMg100g: null, calciumMg100g: null, vitcMg100g: null, b12Ug100g: null, sodiumMg100g: null, sugar100g: null, costInr100g: null, units: [{ unit: 'piece', grams: 40, isDefault: true }] } as unknown as Food;

describe('draftBuild', () => {
  it('a food becomes an item in its default unit with grams from the unit', () => {
    const i = foodToDraftItem(roti, 2, undefined, 'k');
    expect(i.unit).toBe('piece');
    expect(i.grams).toBe(80);
    expect(draftTotals({ name: 'x', mealType: 'Lunch', at: '', servings: 1, source: 'search', items: [i] }).totals.kcal).toBeCloseTo(240, 0);
  });
  it('an unmatched scan item has no numbers, so the total is incomplete (D3)', () => {
    const i = scanItemToDraft({ key: 'a', heard: 'green chutney', food: null, qty: 1, unit: 'tbsp', grams: 15 });
    expect(i.per100).toBeNull();
    expect(draftTotals({ name: 'x', mealType: 'Lunch', at: '', servings: 1, source: 'scan', items: [i] }).incomplete).toBe(true);
  });
  it('the search word skips count words, and herbs are recognised (R24)', () => {
    expect(searchWordFor('chicken pieces')).toBe('chicken');
    expect(looksLikeHerb('Fresh coriander')).toBe(true);
    expect(looksLikeHerb('Paneer')).toBe(false);
  });
  it('the local time keeps the clock the user sees', () => {
    expect(toLocalIso(new Date(2026, 11, 11, 7, 5, 9))).toBe('2026-12-11T07:05:09');
  });
});

import { draftFromLog } from './draftBuild';
describe('draftFromLog', () => {
  it('keeps the saved meal type, name and id (D9)', () => {
    const d = draftFromLog({ id: 'abc', description: 'Lunch thali', meal_type: 'Dinner', logged_at: new Date(2026, 11, 10, 20, 30).toISOString() }, []);
    expect(d.mealType).toBe('Dinner');
    expect(d.name).toBe('Lunch thali');
    expect(d.id).toBe('abc');
    expect(d.source).toBe('edit');
    expect(d.at.startsWith('2026-12-10T20:30')).toBe(true);
  });
});

describe('startAmount (remember the last quantity)', () => {
  it('starts at what the person logged last time, if it is still a unit of the food', () => {
    expect(startAmount(roti, { qty: 3, unit: 'piece' })).toEqual({ qty: 3, unit: 'piece' });
  });
  it('falls back to the usual start when nothing is remembered or the unit is gone', () => {
    expect(startAmount(roti, null)).toEqual({ qty: 1, unit: 'piece' });
    expect(startAmount(roti, { qty: 3, unit: 'katori' })).toEqual({ qty: 1, unit: 'piece' });
    expect(startAmount(roti, { qty: 0, unit: 'piece' })).toEqual({ qty: 1, unit: 'piece' });
  });
});
