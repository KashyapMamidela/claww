import { describe, expect, it } from 'vitest';
// @ts-ignore plain ESM JavaScript
import { loadFoods } from '../../database/foods/build_foods.mjs';
import { foodsForLookup } from './foodsFixture';
import { chipParts, resolveChip, SUGGESTIONS } from './describeChips';

describe('describe-screen chips (R27)', () => {
  it('splits a label into its foods', () => {
    expect(chipParts('Dal, rice and sabzi')).toEqual(['Dal', 'rice', 'sabzi']);
    expect(chipParts('Chai and 2 biscuits')).toEqual(['Chai', '2 biscuits']);
  });
  it('each resolved food shares a word with what the chip says (no loose wrong food)', () => {
    const foods = foodsForLookup(loadFoods());
    const loose: string[] = [];
    for (const { label } of Object.values(SUGGESTIONS).flat()) {
      const res = resolveChip(label, foods)!;
      chipParts(label).forEach((part, i) => {
        const r = res[i];
        const words = part.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2 && !['half', 'plate', 'handful', 'katori'].includes(w));
        const hay = [r.food.name, ...r.food.aliases].join(' ').toLowerCase();
        if (!words.some((w) => hay.includes(w.slice(0, 4)))) loose.push(`${part} -> ${r.food.name}`);
      });
    }
    expect(loose).toEqual([]);
  }, 30000);
  it('every chip resolves each of its foods to a real food', () => {
    const foods = foodsForLookup(loadFoods());
    const bad = Object.values(SUGGESTIONS).flat().map((s) => s.label).filter((l) => !resolveChip(l, foods));
    expect(bad).toEqual([]);
  }, 30000);
});
