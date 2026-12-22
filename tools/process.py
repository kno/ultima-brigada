"""Turn raw AI images (assets/raw/*.png) into game-ready WebP files (assets/img/).

Sprites are generated on a flat magenta background: it is keyed out, edges are
de-spilled, the image is trimmed and resized per asset group.
Usage: python3 tools/process.py [name-filter]
"""
import json
import os
import sys
from collections import Counter
from typing import cast

from PIL import Image, ImageDraw

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
RAW = os.path.join(ROOT, 'assets', 'raw')
OUT = os.path.join(ROOT, 'assets', 'img')
# target height in pixels per group (None = keep size)
SIZES = {'sheet': 200, 'hero': 200, 'enemy': 170, 'boss': 420, 'prop': 110, 'ground': 512, 'bg': None, 'story': None}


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


def split_columns(img, count):
    """Split a keyed sprite sheet into its first `count` figures (runs of columns with real content)."""
    w, h = img.size
    solid = img.getchannel('A').point(lambda v: 255 if v > 128 else 0)
    density = list(solid.resize((w, 1), Image.Resampling.BOX).get_flattened_data())
    filled = [d * h / 255 >= 4 for d in density]  # at least ~4 opaque pixels: ignore stray specks
    runs, start = [], None
    for x, on in enumerate(filled + [False]):
        if on and start is None:
            start = x
        elif not on and start is not None:
            runs.append([start, x])
            start = None
    runs = [r for r in runs if r[1] - r[0] > w * 0.04]
    # merge runs separated by tiny gaps (a scarf or gun tip detached from its body)
    merged = []
    for r in runs:
        if merged and r[0] - merged[-1][1] < w * 0.003:
            merged[-1][1] = r[1]
        else:
            merged.append(r)
    # figures drawn touching each other: split the widest run at its thinnest column
    while 0 < len(merged) < count:
        wide = max(merged, key=lambda r: r[1] - r[0])
        a, b = wide[0] + (wide[1] - wide[0]) * 3 // 10, wide[0] + (wide[1] - wide[0]) * 7 // 10
        cut = min(range(a, b), key=lambda x: density[x])
        i = merged.index(wide)
        merged[i:i + 1] = [[wide[0], cut], [cut, wide[1]]]
    frames = []
    for x0, x1 in merged[:count]:
        cell = img.crop((x0, 0, x1, h))
        mask = cell.getchannel('A').point(lambda v: 255 if v > 128 else 0)
        rows = list(mask.resize((1, h), Image.Resampling.BOX).get_flattened_data())
        body = [y for y, d in enumerate(rows) if d * cell.width / 255 >= 4]  # skip rows holding only specks
        if body:
            cell = cell.crop((0, body[0], cell.width, body[-1] + 1))
        frames.append(cell)
    return frames


def torso_center(frame):
    """Horizontal center of the head/torso (top 45% of the opaque rows), stable across a walk cycle."""
    box = frame.getbbox()
    top = frame.crop((0, box[1], frame.width, box[1] + int((box[3] - box[1]) * 0.45)))
    col = [top.crop((x, 0, x + 1, top.height)).getchannel('A').getbbox() is not None for x in range(top.width)]
    xs = [x for x, on in enumerate(col) if on]
    return (xs[0] + xs[-1]) / 2 if xs else frame.width / 2


def border_color(img):
    """Most common color along the image border (corners can be vignetted)."""
    w, h = img.size
    strip = [img.crop((0, 0, w, 2)), img.crop((0, h - 2, w, h)), img.crop((0, 0, 2, h)), img.crop((w - 2, 0, w, h))]
    counts = Counter(c for part in strip for c in part.get_flattened_data())
    return cast(tuple[int, int, int], counts.most_common(1)[0][0])


def process_sheet(job):
    """Cut a horizontal sheet into equally-scaled frames sharing one canvas, feet on the bottom edge."""
    src = os.path.join(RAW, job['name'] + '.png')
    if not os.path.exists(src):
        return {}
    try:
        with Image.open(src) as raw:
            sheet = key_magenta(raw)
            bg = border_color(raw.convert('RGB'))
        # sheets carry isolated background specks the border flood fill cannot reach
        sheet.putdata([
            (r, g, b, 0) if a and abs(r - bg[0]) + abs(g - bg[1]) + abs(b - bg[2]) < 70 else (r, g, b, a)
            for r, g, b, a in cast(list[tuple[int, int, int, int]], list(sheet.get_flattened_data()))
        ])
    except OSError as exc:
        print('cannot read', src, exc)
        return {}
    frames = split_columns(sheet, job['frames'])
    if len(frames) < job['frames']:
        print('sheet has too few figures', job['name'], len(frames))
        return {}
    tall = max(f.height for f in frames)
    centers = [torso_center(f) for f in frames]
    half = max(max(c, f.width - c) for c, f in zip(centers, frames, strict=True))
    target = job.get('size', SIZES['sheet'])
    scale = target / tall
    out = {}
    for i, (f, c) in enumerate(zip(frames, centers, strict=True), 1):
        cell = Image.new('RGBA', (int(half * 2) + 2, tall), (0, 0, 0, 0))
        cell.alpha_composite(f, (int(half - c) + 1, tall - f.height))
        cell = cell.resize((max(1, round(cell.width * scale)), target), Image.Resampling.LANCZOS)
        name = f"{job['out']}{i}"
        try:
            cell.save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=88, method=6)
        except OSError as exc:
            print('cannot save', name, exc)
            continue
        out[name] = list(cell.size)
    return out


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
        names = [f"{job['out']}{i}" for i in range(1, job['frames'] + 1)] if job['group'] == 'sheet' else [job['name']]
        if only and only not in job['name']:
            for name in names:
                try:
                    with Image.open(os.path.join(OUT, name + '.webp')) as done:
                        manifest[name] = list(done.size)
                except OSError:
                    pass
            continue
        if job['group'] == 'sheet':
            cut = process_sheet(job)
            manifest.update(cut)
            print('ok', job['name'], len(cut), 'frames', flush=True)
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
