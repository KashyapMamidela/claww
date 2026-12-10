import { describe, expect, it } from 'vitest';
import { decideSave, foodInsertFor } from './breakdownSave';
import type { ScanFood, ScanItem } from './scanMath';

const food = (id: number, name: string, kcal: number, protein: number): ScanFood => ({
  id, name, aliases: [], kind: 'ingredient', kcal100g: kcal, protein100g: protein, carbs100g: 0, fat100g: 0,
  fibre100g: null, ironMg100g: null, calciumMg100g: null, vitcMg100g: null, b12Ug100g: null, sodiumMg100g: null, units: [{ unit: 'g', grams: 1, isDefault: true }],
});
const item = (f: ScanFood | null, grams: number): ScanItem => ({ key: 'k', heard: f?.name ?? 'mystery', food: f, qty: grams, unit: 'g', grams });

describe('decideSave', () => {
  it('saves public when every ingredient maps to a food and the model is at least 0.6 sure', () => {
    expect(decideSave({ name: 'Ragi dosa', modelConfidence: 0.6, allMatched: true, existingNames: ['Idli'] })).toEqual({ action: 'save', visibility: 'public', source: 'breakdown', confidence: 'estimated' });
  });
  it('saves private to that user when an ingredient is unknown or the model is under 0.6', () => {
    expect(decideSave({ name: 'X', modelConfidence: 0.9, allMatched: false, existingNames: [] }).visibility).toBe('private');
    expect(decideSave({ name: 'X', modelConfidence: 0.59, allMatched: true, existingNames: [] }).visibility).toBe('private');
  });
  it('never duplicates a name that already exists after normalising', () => {
    expect(decideSave({ name: 'Masala  Dosa!', modelConfidence: 0.9, allMatched: true, existingNames: ['masala dosa'] }).action).toBe('duplicate');
  });
});

describe('foodInsertFor', () => {
  it('computes the dish per 100 g from its ingredients and gives it one serving unit', () => {
    const rice = food(1, 'Rice', 130, 2.7);
    const dal = food(2, 'Dal', 100, 7);
    const r = foodInsertFor('Rice and dal', [item(rice, 100), item(dal, 100)], { userId: 'u1', visibility: 'private' });
    expect(r.food.kcal_100g).toBeCloseTo(115, 1);
    expect(r.food.protein_100g).toBeCloseTo(4.85, 1);
    expect(r.food).toMatchObject({ kind: 'dish', source: 'breakdown', confidence: 'estimated', visibility: 'private', created_by: 'u1', reviewed_by: undefined });
    expect(r.units).toEqual([{ unit: 'serving', grams: 200, is_default: true }]);
    expect(r.dishItems).toEqual([{ item_id: 1, grams: 100 }, { item_id: 2, grams: 100 }]);
  });
  it('refuses an item with no matched food, naming it', () => {
    expect(() => foodInsertFor('Mystery', [item(null, 50)], { userId: 'u1', visibility: 'private' })).toThrow(/mystery/);
  });
});
