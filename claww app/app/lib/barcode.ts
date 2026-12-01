// Premium F9: packaged food by barcode. Looks the code up in Open Food Facts (a free public database, no key; only the
// barcode leaves the phone) and turns its per-100 g numbers into a meal. Pure parsing here, the fetch in `lookupBarcode`.

export interface BarcodeProduct {
  code: string;
  name: string;
  brand: string | null;
  /** Per 100 g. */
  per100: { kcal: number; protein: number; carbs: number; fat: number };
  /** Grams in one serving when the label says so. */
  servingG: number | null;
}

const num = (v: unknown): number | null => {
  const n = typeof v === 'string' ? parseFloat(v) : typeof v === 'number' ? v : NaN;
  return Number.isFinite(n) && n >= 0 ? n : null;
};

/** Open Food Facts' product JSON to our shape, or null when the product has no usable nutrition. */
export function parseOffProduct(code: string, json: any): BarcodeProduct | null {
  const p = json?.product;
  if (json?.status === 0 || !p) return null;
  const n = p.nutriments ?? {};
  const kcal = num(n['energy-kcal_100g']) ?? (num(n['energy_100g']) !== null ? Math.round((num(n['energy_100g']) as number) / 4.184) : null);
  if (kcal === null) return null;
  const name = String(p.product_name || p.generic_name || '').trim();
  if (!name) return null;
  const serving = num(p.serving_quantity);
  return {
    code,
    name,
    brand: p.brands ? String(p.brands).split(',')[0].trim() || null : null,
    per100: { kcal: Math.round(kcal), protein: num(n.proteins_100g) ?? 0, carbs: num(n.carbohydrates_100g) ?? 0, fat: num(n.fat_100g) ?? 0 },
    servingG: serving && serving > 0 ? Math.round(serving) : null,
  };
}

/** The numbers for `grams` of the product, rounded for a meal log. */
export function portion(p: BarcodeProduct, grams: number) {
  const f = grams / 100;
  return {
    calories: Math.round(p.per100.kcal * f),
    protein_g: Math.round(p.per100.protein * f * 10) / 10,
    carbs_g: Math.round(p.per100.carbs * f * 10) / 10,
    fats_g: Math.round(p.per100.fat * f * 10) / 10,
  };
}

// v2 plan 3 (BC1, BC3, R82): every scan ends in one of five answers, so the screen can always say what happened.
export type BarcodeResult =
  | { status: 'found'; product: BarcodeProduct }
  | { status: 'no_nutrition'; name: string }
  | { status: 'not_found' }
  | { status: 'offline' }
  | { status: 'invalid' };

/** Weights 3 and 1 from the right (the check digit excluded); the total plus the check digit must be a multiple of 10. */
function checkDigitOk(code: string): boolean {
  const digits = code.split('').map(Number);
  const check = digits.pop() as number;
  const sum = digits.reverse().reduce((s, d, i) => s + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

/** UPC-E is a compressed UPC-A (number system 0 or 1); its check digit belongs to the expanded 12-digit code. */
function expandUpcE(code: string): string | null {
  if (!/^[01]\d{7}$/.test(code)) return null;
  const [n, d1, d2, d3, d4, d5, d6, c] = code.split('');
  if (d6 === '0' || d6 === '1' || d6 === '2') return `${n}${d1}${d2}${d6}0000${d3}${d4}${d5}${c}`;
  if (d6 === '3') return `${n}${d1}${d2}${d3}00000${d4}${d5}${c}`;
  if (d6 === '4') return `${n}${d1}${d2}${d3}${d4}00000${d5}${c}`;
  return `${n}${d1}${d2}${d3}${d4}${d5}0000${d6}${c}`;
}

/** EAN-13, EAN-8, UPC-A and UPC-E each end in a check digit. An 8-digit code is right if it is a valid EAN-8 or a valid UPC-E. */
export function ean13Valid(code: string): boolean {
  if (!/^\d+$/.test(code) || ![8, 12, 13].includes(code.length)) return false;
  if (checkDigitOk(code)) return true;
  const expanded = code.length === 8 ? expandUpcE(code) : null;
  return expanded !== null && checkDigitOk(expanded);
}

/** Open Food Facts' answer to a status: found, a name with no nutrition, or nothing. */
export function classifyOff(code: string, json: any): BarcodeResult {
  const product = parseOffProduct(code, json);
  if (product) return { status: 'found', product };
  const name = String(json?.product?.product_name || json?.product?.generic_name || '').trim();
  if (json?.status !== 0 && name) return { status: 'no_nutrition', name };
  return { status: 'not_found' };
}

const cache = new Map<string, BarcodeResult>();

export async function lookupBarcode(code: string, fetchImpl: typeof fetch = fetch, timeoutMs = 8000): Promise<BarcodeResult> {
  if (!ean13Valid(code)) return { status: 'invalid' };
  const hit = cache.get(code);
  if (hit) return hit;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=product_name,generic_name,brands,nutriments,serving_quantity`, { signal: controller.signal });
    if (res.status === 404) {
      cache.set(code, { status: 'not_found' });
      return { status: 'not_found' };
    }
    if (!res.ok) return { status: 'offline' }; // the database is unreachable or failing: same next steps as no signal
    const out = classifyOff(code, await res.json());
    cache.set(code, out);
    return out;
  } catch {
    return { status: 'offline' };
  } finally {
    clearTimeout(timer);
  }
}
