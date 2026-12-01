import { describe, expect, it, vi } from 'vitest';
import { classifyOff, ean13Valid, lookupBarcode, parseOffProduct, portion } from './barcode';

const json = { status: 1, product: { product_name: 'Peanut Butter', brands: 'Pintola, Other', serving_quantity: '32', nutriments: { 'energy-kcal_100g': 620, proteins_100g: 28, carbohydrates_100g: 14, fat_100g: 50 } } };

describe('barcode (Premium F9)', () => {
  it('reads a product', () => {
    const p = parseOffProduct('8906', json)!;
    expect(p.name).toBe('Peanut Butter');
    expect(p.brand).toBe('Pintola');
    expect(p.per100).toEqual({ kcal: 620, protein: 28, carbs: 14, fat: 50 });
    expect(p.servingG).toBe(32);
  });
  it('falls back to kJ and rejects products with no nutrition or name', () => {
    expect(parseOffProduct('1', { status: 1, product: { product_name: 'X', nutriments: { energy_100g: 1000 } } })!.per100.kcal).toBe(239);
    expect(parseOffProduct('1', { status: 1, product: { product_name: 'X', nutriments: {} } })).toBeNull();
    expect(parseOffProduct('1', { status: 0 })).toBeNull();
    expect(parseOffProduct('1', { status: 1, product: { nutriments: { 'energy-kcal_100g': 100 } } })).toBeNull();
  });
  it('scales a portion', () => {
    const p = parseOffProduct('8906', json)!;
    expect(portion(p, 32)).toEqual({ calories: 198, protein_g: 9, carbs_g: 4.5, fats_g: 16 });
  });
});

describe('barcode status (v2 plan 3: BC1, BC3, R82)', () => {
  it('checks the check digit of EAN-13, EAN-8 and UPC-A', () => {
    expect(ean13Valid('8941966191542')).toBe(false);
    expect(ean13Valid('8941966191543')).toBe(true);
    expect(ean13Valid('96385074')).toBe(true); // EAN-8
    expect(ean13Valid('036000291452')).toBe(true); // UPC-A
    expect(ean13Valid('12345')).toBe(false);
    expect(ean13Valid('89419661915ab')).toBe(false);
  });

  it('classifies a product JSON', () => {
    expect(classifyOff('1', json).status).toBe('found');
    // a name with no energy at all (a KitKat-style entry)
    expect(classifyOff('1', { status: 1, product: { product_name: 'KitKat', nutriments: {} } })).toEqual({ status: 'no_nutrition', name: 'KitKat' });
    expect(classifyOff('1', { status: 0 })).toEqual({ status: 'not_found' });
    expect(classifyOff('1', { status: 1, product: { nutriments: {} } })).toEqual({ status: 'not_found' });
  });

  it('an invalid check digit answers invalid without any request', async () => {
    const fetchImpl = vi.fn();
    expect(await lookupBarcode('8941966191542', fetchImpl as unknown as typeof fetch)).toEqual({ status: 'invalid' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('a found product comes back as found', async () => {
    const fetchImpl = (async () => ({ ok: true, json: async () => json })) as unknown as typeof fetch;
    const r = await lookupBarcode('5901234123457', fetchImpl);
    expect(r.status).toBe('found');
  });

  it('a request that fails answers offline', async () => {
    const fetchImpl = (async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof fetch;
    expect(await lookupBarcode('4006381333931', fetchImpl)).toEqual({ status: 'offline' });
  });

  it('a request that never answers is offline after the timeout', async () => {
    vi.useFakeTimers();
    try {
      const fetchImpl = ((_url: string, init?: RequestInit) =>
        new Promise((_res, rej) => init?.signal?.addEventListener('abort', () => rej(new Error('aborted'))))) as unknown as typeof fetch;
      const p = lookupBarcode('8941966191543', fetchImpl, 8000);
      await vi.advanceTimersByTimeAsync(8000);
      expect(await p).toEqual({ status: 'offline' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('a 404 from the database answers not_found', async () => {
    const fetchImpl = (async () => ({ ok: false, status: 404, json: async () => ({ status: 0 }) })) as unknown as typeof fetch;
    expect(await lookupBarcode('96385074', fetchImpl)).toEqual({ status: 'not_found' });
  });
});

describe('UPC-E (Plan 3 verifier bug 2)', () => {
  it('reads a real UPC-E code by its expanded UPC-A (04252614 is 042100005264)', () => {
    expect(ean13Valid('042100005264')).toBe(true); // the UPC-A it expands to
    expect(ean13Valid('04252614')).toBe(true);
  });
  it('still refuses a UPC-E code with a wrong check digit', () => {
    expect(ean13Valid('04252615')).toBe(false);
  });
  it('expands every UPC-E ending pattern (codes built from valid UPC-A codes)', () => {
    expect(ean13Valid(upcAToUpcE('012300000451'))).toBe(true); // last digit 3
    expect(ean13Valid(upcAToUpcE('012340000053'))).toBe(true); // last digit 4
    expect(ean13Valid(upcAToUpcE('012345000058'))).toBe(true); // last digit 5
    expect(ean13Valid(upcAToUpcE('012345000065'))).toBe(true); // last digit 6
    expect(upcAToUpcE('012300000451')).toHaveLength(8); // the helper really compressed it
  });
  it('EAN-8 still works', () => {
    expect(ean13Valid('96385074')).toBe(true);
  });
});

/** Test helper: compress a valid UPC-A to UPC-E by the standard rules. */
function upcAToUpcE(a: string): string {
  const n = a[0];
  const m = a.slice(1, 6);
  const p = a.slice(6, 11);
  const c = a[11];
  if (/^\d\d[012]00$/.test(m) && /^00\d{3}$/.test(p)) return `${n}${m[0]}${m[1]}${p.slice(2)}${m[2]}${c}`;
  if (/^\d{3}00$/.test(m) && /^000\d\d$/.test(p)) return `${n}${m.slice(0, 3)}${p.slice(3)}3${c}`;
  if (/^\d{4}0$/.test(m) && /^0000\d$/.test(p)) return `${n}${m.slice(0, 4)}${p[4]}4${c}`;
  if (/^0000[5-9]$/.test(p)) return `${n}${m}${p[4]}${c}`;
  return a;
}
