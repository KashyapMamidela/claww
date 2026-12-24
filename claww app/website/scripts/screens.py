"""Crops phone captures into public/screens/*.webp, 640 px wide at most.

Usage: python scripts/screens.py <folder with player.png, hurt.png, eat.png ...>
Full 1080 px captures only; the status bar (top 75 px) is cut off. Then set w, h and clean in src/screens.ts.
"""
import sys
from pathlib import Path
from PIL import Image

out = Path(__file__).parent.parent / 'public' / 'screens'
out.mkdir(parents=True, exist_ok=True)
for png in sorted(Path(sys.argv[1]).glob('*.png')):
    im = Image.open(png).convert('RGB')
    im = im.crop((0, 75, im.width, im.height))
    im = im.resize((640, round(im.height * 640 / im.width)), Image.LANCZOS)
    im.save(out / f'{png.stem}.webp', quality=80, method=6)
    print(png.stem, im.size)
