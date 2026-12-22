// Low-level graphics: internal canvas, bitmap font, sprite cache with auto-outline.
export const W = 384, H = 216;

export const canvas = document.getElementById('game');
export const ctx = canvas.getContext('2d', { alpha: false });
ctx.imageSmoothingEnabled = false;

export function fitCanvas() {
  const s = Math.max(1, Math.min(window.innerWidth / W, window.innerHeight / H));
  const scale = s >= 2 ? Math.floor(s) : s; // integer scale when possible
  canvas.style.width = Math.floor(W * scale) + 'px';
  canvas.style.height = Math.floor(H * scale) + 'px';
}

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  return [c, g];
}

// ---------- Bitmap font 5x7 ----------
const G = {
  A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30], C: [14, 17, 16, 16, 16, 17, 14],
  D: [30, 17, 17, 17, 17, 17, 30], E: [31, 16, 16, 30, 16, 16, 31], F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15], H: [17, 17, 17, 31, 17, 17, 17], I: [14, 4, 4, 4, 4, 4, 14],
  J: [7, 2, 2, 2, 2, 18, 12], K: [17, 18, 20, 24, 20, 18, 17], L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17], N: [17, 17, 25, 21, 19, 17, 17], O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16], Q: [14, 17, 17, 17, 21, 18, 13], R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4], U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4], W: [17, 17, 17, 21, 21, 21, 10], X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4], Z: [31, 1, 2, 4, 8, 16, 31],
  0: [14, 17, 19, 21, 25, 17, 14], 1: [4, 12, 4, 4, 4, 4, 14], 2: [14, 17, 1, 2, 4, 8, 31],
  3: [31, 2, 4, 2, 1, 17, 14], 4: [2, 6, 10, 18, 31, 2, 2], 5: [31, 16, 30, 1, 1, 17, 14],
  6: [6, 8, 16, 30, 17, 17, 14], 7: [31, 1, 2, 4, 8, 8, 8], 8: [14, 17, 17, 14, 17, 17, 14],
  9: [14, 17, 17, 15, 1, 2, 12],
  '.': [0, 0, 0, 0, 0, 12, 12], ',': [0, 0, 0, 0, 12, 4, 8], '!': [4, 4, 4, 4, 4, 0, 4],
  '¡': [4, 0, 4, 4, 4, 4, 4], '?': [14, 17, 1, 2, 4, 0, 4], '¿': [4, 0, 4, 8, 16, 17, 14],
  ':': [0, 12, 12, 0, 12, 12, 0], '-': [0, 0, 0, 31, 0, 0, 0], '+': [0, 4, 4, 31, 4, 4, 0],
  '/': [1, 1, 2, 4, 8, 16, 16], '(': [2, 4, 8, 8, 8, 4, 2], ')': [8, 4, 2, 2, 2, 4, 8],
  "'": [4, 4, 8, 0, 0, 0, 0], '"': [10, 10, 0, 0, 0, 0, 0], '>': [8, 4, 2, 1, 2, 4, 8],
  '<': [2, 4, 8, 16, 8, 4, 2], '%': [24, 25, 2, 4, 8, 19, 3], '*': [0, 4, 21, 14, 21, 4, 0],
  '=': [0, 0, 31, 0, 31, 0, 0], '#': [10, 10, 31, 10, 31, 10, 10], '_': [0, 0, 0, 0, 0, 0, 31],
  '♥': [0, 10, 31, 31, 14, 4, 0], '★': [4, 4, 31, 14, 14, 27, 17], '▶': [8, 12, 14, 15, 14, 12, 8],
  '◀': [2, 6, 14, 30, 14, 6, 2], '▲': [0, 4, 14, 31, 0, 0, 0], '▼': [0, 0, 0, 31, 14, 4, 0],
  'x': [0, 0, 17, 10, 4, 10, 17], ' ': [0, 0, 0, 0, 0, 0, 0],
};
const ACC = { 'Á': 'A', 'É': 'E', 'Í': 'I', 'Ó': 'O', 'Ú': 'U', 'Ü': 'U', 'Ñ': 'N' };
const fontCache = new Map();

function glyphCanvas(ch, color) {
  const key = ch + color;
  let c = fontCache.get(key);
  if (c) return c;
  const [cv, g] = makeCanvas(6, 10);
  g.fillStyle = color;
  const base = ACC[ch] || ch;
  const rows = G[base] || G['?'];
  for (let y = 0; y < 7; y++) for (let x = 0; x < 5; x++) if (rows[y] & (16 >> x)) g.fillRect(x, y + 2, 1, 1);
  if (ACC[ch]) {
    if (ch === 'Ñ') { g.fillRect(1, 0, 2, 1); g.fillRect(3, 0, 1, 1); g.fillRect(0, 1, 1, 1); }
    else if (ch === 'Ü') { g.fillRect(1, 0, 1, 1); g.fillRect(3, 0, 1, 1); }
    else { g.fillRect(2, 0, 2, 1); g.fillRect(2, 1, 1, 1); }
  }
  fontCache.set(key, cv);
  return cv;
}

export function textWidth(str, scale = 1) { return str.length * 6 * scale; }

// Draw text; align: 'l' | 'c' | 'r'. Uppercases automatically. Optional shadow.
export function text(str, x, y, color = '#fff', align = 'l', scale = 1, shadow = '#000') {
  str = String(str).toUpperCase();
  const w = textWidth(str, scale);
  let sx = align === 'c' ? Math.round(x - w / 2) : align === 'r' ? x - w : x;
  for (const ch of str) {
    if (ch !== ' ') {
      if (shadow) ctx.drawImage(glyphCanvas(ch, shadow), sx + scale, y + scale - 2 * scale, 6 * scale, 10 * scale);
      ctx.drawImage(glyphCanvas(ch, color), sx, y - 2 * scale, 6 * scale, 10 * scale);
    }
    sx += 6 * scale;
  }
}

// Word-wrap a string into lines of max chars.
export function wrap(str, max) {
  const words = str.split(' ');
  const lines = []; let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > max) { lines.push(cur.trim()); cur = w; }
    else cur += ' ' + w;
  }
  if (cur.trim()) lines.push(cur.trim());
  return lines;
}

// ---------- Sprite cache with automatic 1px outline ----------
const spriteCache = new Map();
const [tmpC, tmpG] = makeCanvas(256, 256);

// draw(g) paints the sprite at offset (1,1) inside a (w+2)x(h+2) canvas; we add the outline.
export function sprite(key, w, h, draw, outline = '#0c0a14') {
  let s = spriteCache.get(key);
  if (s) return s;
  const [c, g] = makeCanvas(w + 2, h + 2);
  g.save(); g.translate(1, 1); draw(g); g.restore();
  if (outline) {
    tmpG.clearRect(0, 0, w + 2, h + 2);
    tmpG.globalCompositeOperation = 'source-over';
    tmpG.drawImage(c, 0, 0);
    tmpG.globalCompositeOperation = 'source-in';
    tmpG.fillStyle = outline; tmpG.fillRect(0, 0, w + 2, h + 2);
    tmpG.globalCompositeOperation = 'source-over';
    const [o, og] = makeCanvas(w + 2, h + 2);
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) og.drawImage(tmpC, 0, 0, w + 2, h + 2, dx, dy, w + 2, h + 2);
    og.drawImage(c, 0, 0);
    s = o;
  } else s = c;
  spriteCache.set(key, s);
  return s;
}

const flipCache = new Map();
export function flipped(img) {
  let f = flipCache.get(img);
  if (f) return f;
  const [c, g] = makeCanvas(img.width, img.height);
  g.translate(img.width, 0); g.scale(-1, 1); g.drawImage(img, 0, 0);
  flipCache.set(img, c);
  return c;
}

// White silhouette version (hit flash)
const flashCache = new Map();
export function flashOf(img) {
  let f = flashCache.get(img);
  if (f) return f;
  const [c, g] = makeCanvas(img.width, img.height);
  g.drawImage(img, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  flashCache.set(img, c);
  return c;
}

// Draw sprite centered horizontally on x, bottom at y (feet), optionally flipped.
export function drawSprite(img, x, y, flip = false, flash = false) {
  let im = flash ? flashOf(img) : img;
  if (flip) im = flipped(im);
  ctx.drawImage(im, Math.round(x - im.width / 2), Math.round(y - im.height));
}

// ---------- Color helpers ----------
export function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  if (f >= 0) { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; }
  else { r *= 1 + f; g *= 1 + f; b *= 1 + f; }
  return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

export function rect(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }

// Ordered dither helper for retro gradients
export const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export function ditherBands(g, x, y, w, h, colors) {
  const n = colors.length - 1;
  for (let yy = 0; yy < h; yy++) {
    const t = yy / h * n;
    const i = Math.min(n - 1, Math.floor(t));
    const f = t - i;
    for (let xx = 0; xx < w; xx++) {
      const th = (BAYER[(yy & 3) * 4 + (xx & 3)] + 0.5) / 16;
      g.fillStyle = f > th ? colors[i + 1] : colors[i];
      g.fillRect(x + xx, y + yy, 1, 1);
    }
  }
}

// Seeded RNG
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
