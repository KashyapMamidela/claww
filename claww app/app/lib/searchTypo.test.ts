import { describe, expect, it } from 'vitest';
import { correctQuery, fold, searchFoods, stripFiller, within, type Food } from './foodLookup';

const f = (id: number, name: string, aliases: string[] = []): Food => ({
  id, name, aliases, kind: 'dish', cuisine: null, diet: 'veg', jainOk: false, kcal100g: 100, protein100g: 5, carbs100g: 10, fat100g: 3, fibre100g: null, ironMg100g: null,
  calciumMg100g: null, vitcMg100g: null, b12Ug100g: null, sodiumMg100g: null, sugar100g: null, costInr100g: null, units: [{ unit: 'serving', grams: 100, isDefault: true }], reviewed: false,
});
const foods = [f(1, 'Paneer butter masala'), f(2, 'Chicken curry'), f(3, 'Palak paneer'), f(4, 'Pav bhaji'), f(5, 'Chai')];

describe('typo tolerance (edit distance 1 on words of 5+ letters)', () => {
  it('measures one slip, including a swapped pair', () => {
    expect(within('chiken', 'chicken', 1)).toBe(true);
    expect(within('panner', 'paneer', 1)).toBe(true);
    expect(within('chiknn', 'chicken', 1)).toBe(false);
  });
  it('fixes unknown long words and leaves short and known ones alone', () => {
    expect(correctQuery(foods, 'chiken curry')).toBe('chicken curry');
    expect(correctQuery(foods, 'chai')).toBe('chai');
    expect(correctQuery(foods, 'pav')).toBe('pav');
  });
  it('finds the food through spelling variants', () => {
    expect(searchFoods(foods, 'panner butter masala', 3)[0].name).toBe('Paneer butter masala');
    expect(searchFoods(foods, 'paalak paneer', 3)[0].name).toBe('Palak paneer');
    expect(searchFoods(foods, 'paw bhaji', 3)[0].name).toBe('Pav bhaji');
  });
  it('folds spellings', () => {
    expect(fold('paalak')).toBe(fold('palak'));
    expect(fold('gobhi')).toBe(fold('gobi'));
  });
});

describe('filler words', () => {
  it('drops quantity and measure words and "of"', () => {
    expect(stripFiller('a cup of chai')).toBe('chai');
    expect(stripFiller('half plate maggi')).toBe('maggi');
    expect(stripFiller('handful of almonds')).toBe('almonds');
    expect(stripFiller('chicken biryani')).toBe('chicken biryani');
  });
});

import { parseQuery } from './foodLookup';
describe('quantity words (task 7)', () => {
  it('reads "a cup of chai" as 1 cup of chai', () => {
    expect(parseQuery('a cup of chai')).toMatchObject({ qty: 1, unitWord: 'cup', text: 'chai' });
  });
  it('reads "one katori dal" as 1 katori of dal, and "half plate maggi" as half a plate', () => {
    expect(parseQuery('one katori dal')).toMatchObject({ qty: 1, unitWord: 'katori', text: 'dal' });
    expect(parseQuery('half plate maggi')).toMatchObject({ qty: 0.5, unitWord: 'plate', text: 'maggi' });
  });
  it('leaves "2 roti" and "200g paneer" unchanged', () => {
    expect(parseQuery('2 roti')).toMatchObject({ qty: 2, unitWord: 'roti', text: 'roti' });
    expect(parseQuery('200g paneer')).toMatchObject({ qty: 200, unitWord: 'g', text: 'paneer' });
  });
});
