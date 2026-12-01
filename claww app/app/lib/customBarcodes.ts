// v2 plan 3 (BC2): labels the user typed for a packet the database doesn't know, per 100 g, kept on the phone so the
// next scan of the same packet needs no typing. The storage is passed in, so Vitest can run this without native code.
import type { KeyValueStore } from './profileStore';

export interface CustomLabel {
  name: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

const KEY = 'claww.customBarcodes.v1';
const MAX_KCAL_PER_100G = 900; // pure fat is about 900

export function labelValid(l: CustomLabel): boolean {
  const nums = [l.kcal, l.protein, l.carbs, l.fat];
  return l.name.trim().length > 0 && nums.every((n) => Number.isFinite(n) && n >= 0) && l.kcal <= MAX_KCAL_PER_100G;
}

async function readAll(kv: KeyValueStore): Promise<Record<string, CustomLabel>> {
  try {
    const raw = await kv.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, CustomLabel>) : {};
  } catch {
    return {};
  }
}

export async function getCustomBarcode(kv: KeyValueStore, code: string): Promise<CustomLabel | null> {
  return (await readAll(kv))[code] ?? null;
}

/** False when the values are impossible (nothing saved). */
export async function saveCustomBarcode(kv: KeyValueStore, code: string, label: CustomLabel): Promise<boolean> {
  if (!labelValid(label)) return false;
  const all = await readAll(kv);
  all[code] = { ...label, name: label.name.trim() };
  try {
    await kv.setItem(KEY, JSON.stringify(all));
    return true;
  } catch {
    return false;
  }
}
