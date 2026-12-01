import { describe, expect, it } from 'vitest';
import { getCustomBarcode, labelValid, saveCustomBarcode } from './customBarcodes';
import type { KeyValueStore } from './profileStore';

function memoryKv(): KeyValueStore {
  const data = new Map<string, string>();
  return {
    getItem: async (k) => data.get(k) ?? null,
    setItem: async (k, v) => void data.set(k, v),
    removeItem: async (k) => void data.delete(k),
  };
}

const label = { name: 'Home granola', kcal: 450, protein: 10, carbs: 60, fat: 18 };

describe('customBarcodes (v2 plan 3, BC2)', () => {
  it('saves a label and gives it back for the same code', async () => {
    const kv = memoryKv();
    expect(await saveCustomBarcode(kv, '8941966191543', label)).toBe(true);
    expect(await getCustomBarcode(kv, '8941966191543')).toEqual(label);
    expect(await getCustomBarcode(kv, '5901234123457')).toBeNull();
  });

  it('keeps earlier labels when another is saved', async () => {
    const kv = memoryKv();
    await saveCustomBarcode(kv, '8941966191543', label);
    await saveCustomBarcode(kv, '5901234123457', { ...label, name: 'Bar' });
    expect((await getCustomBarcode(kv, '8941966191543'))?.name).toBe('Home granola');
    expect((await getCustomBarcode(kv, '5901234123457'))?.name).toBe('Bar');
  });

  it('refuses impossible values', async () => {
    const kv = memoryKv();
    expect(labelValid({ ...label, protein: -1 })).toBe(false);
    expect(labelValid({ ...label, kcal: 901 })).toBe(false);
    expect(labelValid({ ...label, name: '  ' })).toBe(false);
    expect(labelValid({ ...label, fat: Number.NaN })).toBe(false);
    expect(await saveCustomBarcode(kv, '8941966191543', { ...label, kcal: 1200 })).toBe(false);
    expect(await getCustomBarcode(kv, '8941966191543')).toBeNull();
  });

  it('a broken saved list reads as nothing saved', async () => {
    const kv = memoryKv();
    await kv.setItem('claww.customBarcodes.v1', '{nope');
    expect(await getCustomBarcode(kv, '8941966191543')).toBeNull();
    expect(await saveCustomBarcode(kv, '8941966191543', label)).toBe(true);
  });
});
