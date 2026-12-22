"""Turn raw AI images (assets/raw/*.png) into game-ready WebP files (assets/img/).

Sprites are generated on a flat magenta background: it is keyed out, edges are
de-spilled, the image is trimmed and resized per asset group.
Usage: python3 tools/process.py [name-filter]
"""
import json
import os
import sys

from PIL import Image, ImageDraw

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
RAW = os.path.join(ROOT, 'assets', 'raw')
OUT = os.path.join(ROOT, 'assets', 'img')
# target height in pixels per group (None = keep size)
SIZES = {'hero': 200, 'enemy': 170, 'boss': 420, 'prop': 110, 'ground': 512, 'bg': None, 'story': None}


def key_magenta(img):
    """Remove the flat background by flood-filling from the borders with its own color."""
    img = img.convert('RGBA')
    w, h = img.size
    px = img.load()
    seeds = [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1), (w // 2, 0), (w // 2, h - 1), (0, h // 2), (w - 1, h // 2)]
    bg = px[0, 0]
    for seed in seeds:
        if sum(abs(px[seed][i] - bg[i]) for i in range(3)) < 90:
            ImageDraw.floodfill(img, seed, (0, 0, 0, 0), thresh=70)
    # soften and de-spill the remaining background-tinted rim
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if px[x - 1, y][3] == 0 or px[x + 1, y][3] == 0 or px[x, y - 1][3] == 0 or px[x, y + 1][3] == 0:
                d = abs(r - bg[0]) + abs(g - bg[1]) + abs(b - bg[2])
                if d < 160:
                    px[x, y] = (r, g, b, max(0, min(255, int(255 * (d - 40) / 120))))
    return img


def process(job):
    src = os.path.join(RAW, job['name'] + '.png')
    if not os.path.exists(src):
        return None
    try:
        img = Image.open(src)
        img.load()
    except OSError as exc:
        print('cannot read', src, exc)
        return None
    group = job['group']
    if group in ('bg', 'story'):
        out = img.convert('RGB')
    else:
        out = key_magenta(img)
        box = out.getbbox()
        if box:
            out = out.crop(box)
    target = SIZES[group]
    if target and out.height > target:
        out = out.resize((max(1, round(out.width * target / out.height)), target), Image.Resampling.LANCZOS)
    dst = os.path.join(OUT, job['name'] + '.webp')
    try:
        out.save(dst, 'WEBP', quality=88, method=6)
    except OSError as exc:
        print('cannot save', dst, exc)
        return None
    return out.size


def main():
    only = sys.argv[1] if len(sys.argv) > 1 else ''
    try:
        os.makedirs(OUT, exist_ok=True)
        with open(os.path.join(ROOT, 'tools', 'assets.json'), encoding='utf8') as f:
            jobs = json.load(f)
    except (OSError, ValueError) as exc:
        sys.exit(f'Cannot read tools/assets.json: {exc}')
    manifest = {}
    for job in jobs:
        dst = os.path.join(OUT, job['name'] + '.webp')
        if only and only not in job['name']:
            if os.path.exists(dst):
                try:
                    with Image.open(dst) as done:
                        manifest[job['name']] = list(done.size)
                except OSError:
                    pass
            continue
        size = process(job)
        if size:
            manifest[job['name']] = list(size)
            print('ok', job['name'], size, flush=True)
    try:
        with open(os.path.join(OUT, 'manifest.json'), 'w', encoding='utf8') as f:
            json.dump(manifest, f)
    except OSError as exc:
        sys.exit(f'Cannot write manifest: {exc}')
    print('manifest', len(manifest))


if __name__ == '__main__':
    main()
