"""One-off extraction of the owner's master exercise library PDF into raw/master_243.json.

Run:  python -I database/exercises/tools/import_master_pdf.py "<path to 6052.pdf>"

The PDF path is an argument; the PDF is never stored in the repo. Needs `pdftotext` (poppler) on the PATH.
(The plan named pypdf; pypdf is not installed and installing it is a download, so poppler's pdftotext is used.)

The PDF's table text is column-scrambled across pages, so only what reads reliably is taken: each exercise NAME
and the section it sits in. Equipment, muscles, pattern and level are drafted by build_library_draft.mjs from the
name and are marked unreviewed.
"""
import json, re, subprocess, sys, pathlib

if len(sys.argv) != 2:
    sys.exit('usage: import_master_pdf.py <pdf path>')

text = subprocess.run(['pdftotext', '-layout', sys.argv[1], '-'], capture_output=True, text=True, encoding='utf-8', errors='replace', check=True).stdout

SECTIONS = ['Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps', 'Forearms', 'Core', 'Glutes', 'Quadriceps', 'Hamstrings', 'Calves',
            'Adductors / abductors', 'Hip flexors', 'Neck', 'Serratus anterior', 'Cardio', 'Mobility', 'Flexibility', 'Recovery']
SKIP = re.compile(r'^(Exercise|Equipment|Primary|Pattern|CLAWw|Page \d|Each row|\d+\. )|emphasis$|region$|thickness$|width$|^Exercise catalogue', re.I)
out, seen, section = [], set(), None
started = False
for raw in text.split('\n'):
    if '2. Exercise catalogue' in raw:
        started = True
        continue
    if not started or not raw.strip():
        continue
    if re.search(r'Page \d+$', raw) or raw.startswith('CLAWw'):
        continue
    lead = len(raw) - len(raw.lstrip())
    first = re.split(r'\s{2,}', raw.strip())[0].strip()
    if lead > 6 or not first:
        continue
    if first in SECTIONS and ('Equipment' in raw or len(raw.strip()) == len(first) or lead == 0):
        section = first
        if raw.strip() == first:
            continue
    if SKIP.search(first) or first in SECTIONS:
        continue
    if not re.match(r"^[A-Za-z][A-Za-z0-9 /()\-',+&.]+$", first) or len(first) < 4 or len(first) > 60:
        continue
    if first.lower() in seen:
        continue
    seen.add(first.lower())
    out.append({'name': first, 'section': section})

dest = pathlib.Path(__file__).resolve().parent.parent / 'raw' / 'master_243.json'
dest.parent.mkdir(exist_ok=True)
dest.write_text(json.dumps(out, indent=1, ensure_ascii=False) + '\n', encoding='utf-8')
print(len(out), 'unique names ->', dest)
