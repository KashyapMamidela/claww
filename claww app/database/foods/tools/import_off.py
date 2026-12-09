"""Open Food Facts India subset -> ingredients_off.csv and units_off.csv (Plan 5, task 5).

Run from the "claww app" folder, with -I, on a folder of page_N.json files fetched from the OFF search API
(countries_tags_en=india). The files are untrusted data: only fields are read, nothing is executed.

    python -I database/foods/tools/import_off.py <folder with page_*.json>

Only products with energy, protein, carbohydrate and fat per 100 g are kept, a name, a barcode and a known diet
(from OFF's own ingredient analysis). state = packaged, source = off, source_ref = barcode. The data is
(c) Open Food Facts contributors, ODbL 1.0 (see SOURCES.md for the attribution).
"""
import csv
import json
import re
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent
COLUMNS = ['kcal_100g', 'protein_100g', 'carbs_100g', 'fat_100g', 'fibre_100g', 'iron_mg_100g', 'calcium_mg_100g',
           'vitc_mg_100g', 'b12_ug_100g', 'sodium_mg_100g', 'sugar_100g', 'cost_inr_100g']


def norm(s):
    return re.sub(r'[^a-z0-9]+', ' ', s.lower()).strip()


def num(v):
    try:
        x = float(v)
    except (TypeError, ValueError):
        return None
    return x if x >= 0 else None


def diet_of(tags):
    tags = tags or []
    if 'en:non-vegetarian' in tags:
        return 'nonveg'
    if 'en:vegan' in tags:
        return 'vegan'
    if 'en:vegetarian' in tags:
        return 'veg'
    return None


def clean_name(p):
    brand = (p.get('brands') or '').split(',')[0].strip()
    name = (p.get('product_name_en') or p.get('product_name') or '').strip()
    if not name:
        return None
    full = name if not brand or norm(brand) in norm(name) else f'{brand} {name}'
    full = re.sub(r'\s+', ' ', full)[:80].strip()
    return full if len(full) >= 3 and full.isprintable() else None


def main(folder):
    seen = set()
    rows, units = [], []
    pages = skipped_pages = 0
    for f in sorted(folder.glob('page_*.json'), key=lambda p: int(re.findall(r'\d+', p.name)[0])):
        try:
            data = json.loads(f.read_text(encoding='utf-8'))
        except ValueError:
            skipped_pages += 1  # OFF sometimes answers a busy HTML page instead of JSON; not retried
            continue
        pages += 1
        for p in data.get('products', []):
            n = p.get('nutriments') or {}
            kcal, pro, carb, fat = (num(n.get(k)) for k in ('energy-kcal_100g', 'proteins_100g', 'carbohydrates_100g', 'fat_100g'))
            code = str(p.get('code') or '').strip()
            name = clean_name(p)
            diet = diet_of(p.get('ingredients_analysis_tags'))
            if None in (kcal, pro, carb, fat) or not code.isdigit() or not name or diet is None:
                continue
            if kcal > 900 or pro + carb + fat > 100.5:
                continue
            est = 4 * pro + 4 * carb + 9 * fat
            if abs(kcal - est) > 15 and abs(kcal - est) / max(kcal, est, 1) > 0.25:
                continue  # energy the macros do not explain: left out rather than guessed
            key = norm(name)
            if key in seen:
                continue
            seen.add(key)
            fibre = num(n.get('fiber_100g'))
            sodium = num(n.get('sodium_100g'))
            sugar = num(n.get('sugars_100g'))
            vals = [kcal, pro, carb, fat, fibre, None, None, None, None, None if sodium is None else sodium * 1000, sugar, None]
            rows.append([name, '', '', diet, 'false'] + ['' if v is None else round(v, 2) for v in vals] + ['off', code, 'packaged', 'medium'])
            units.append([name, 'g', 1, 'true'])
            serving = num(p.get('serving_quantity'))
            if serving and 3 <= serving <= 1000:
                units.append([name, 'serving', round(serving, 1), 'false'])
    q = lambda x: '"' + str(x).replace('"', '""') + '"' if re.search(r'[",]', str(x)) else str(x)
    nl = chr(10)
    with open(OUT / 'ingredients_off.csv', 'w', encoding='utf-8', newline='') as f:
        f.write('name,aliases,cuisine,diet,jain_ok,' + ','.join(COLUMNS) + ',source,source_ref,state,confidence' + nl)
        for r in rows:
            f.write(','.join(q(x) for x in r) + nl)
    with open(OUT / 'units_off.csv', 'w', encoding='utf-8', newline='') as f:
        f.write('food,unit,grams,is_default' + nl)
        for r in units:
            f.write(','.join(q(x) for x in r) + nl)
    print(f'Read {pages} JSON pages ({skipped_pages} non-JSON pages skipped). Wrote {len(rows)} packaged foods.')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit('usage: python -I import_off.py <folder with page_*.json>')
    main(Path(sys.argv[1]))
