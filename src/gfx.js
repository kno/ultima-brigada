// Rendering core: 2x pixel grid, comic sprite pipeline (crisp edges + pastel + thick outline),
// rounded text and cartoon drawing primitives. Game logic works in world units (384x216 view).
export const S = 3; // device pixels per world unit
export const W = 384, H = 216;
export const OUTLINE = '#2a2138';

export const canvas = document.getElementById('game');
canvas.width = W * S; canvas.height = H * S;
export const ctx = canvas.getContext('2d', { alpha: false });
ctx.imageSmoothingEnabled = false;

export function beginFrame() {
  ctx.setTransform(S, 0, 0, S, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.globalAlpha = 1;
}

// ---------- AI illustrated art (see src/assets.js) ----------
export const ART = {};
// Draw an art image with its bottom-center at (x, y), scaled to world height h.
export function drawArt(name, x, y, h, flip = false, flash = false, rot = 0, anchor = 'bottom') {
  const img = ART[name];
  if (!img) return false;
  let im = flash ? flashOf(img) : img;
  if (flip) im = flipped(im);
  const w = h * im.width / im.height;
  ctx.save();
  ctx.translate(x, anchor === 'center' ? y : y - h / 2);
  if (rot) ctx.rotate(rot);
  ctx.drawImage(im, -w / 2, -h / 2, w, h);
  ctx.restore();
  return true;
}

export function fitCanvas() {
  const s = Math.min(window.innerWidth / (W * S), window.innerHeight / (H * S));
  const scale = s;
  canvas.style.width = Math.floor(W * S * scale) + 'px';
  canvas.style.height = Math.floor(H * S * scale) + 'px';
}

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingEnabled = false;
  return [c, g];
}

const snap = v => Math.round(v * S) / S;

// ---------- Text (rounded comic font with outline) ----------
const FONT = '"Arial Rounded MT Bold","Varela Round","Nunito","Baloo 2","Trebuchet MS",Verdana,sans-serif';
export function textWidth(str, scale = 1) {
  ctx.font = `900 ${8 * scale}px ${FONT}`;
  return ctx.measureText(String(str).toUpperCase()).width;
}
// Draw text with its top at y. align: 'l' | 'c' | 'r'.
export function text(str, x, y, color = '#fff', align = 'l', scale = 1, shadow = OUTLINE) {
  str = String(str).toUpperCase();
  ctx.font = `900 ${8 * scale}px ${FONT}`;
  ctx.textBaseline = 'top';
  ctx.textAlign = { l: 'left', c: 'center', r: 'right' }[align] || 'left';
  if (shadow) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.4 * Math.max(1, scale * 0.7);
    ctx.strokeStyle = shadow;
    ctx.strokeText(str, x, y + 0.5);
  }
  ctx.fillStyle = color;
  ctx.fillText(str, x, y + 0.5);
  ctx.textAlign = 'left';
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

// ---------- Color helpers ----------
export function shade(hex, f) {
  const n = parseInt(hex.slice(1, 7), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  if (f >= 0) { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; }
  else { r *= 1 + f; g *= 1 + f; b *= 1 + f; }
  return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}
function pastelPx(d, i) {
  const r = d[i], g = d[i + 1], b = d[i + 2];
  const l = 0.3 * r + 0.59 * g + 0.11 * b;
  // soften saturation a bit, then lift toward a warm white
  const k = 0.02, lift = 0.03;
  let nr = r + (l - r) * k, ng = g + (l - g) * k, nb = b + (l - b) * k;
  nr += (255 - nr) * lift; ng += (248 - ng) * lift; nb += (246 - nb) * lift;
  d[i] = nr; d[i + 1] = ng; d[i + 2] = nb;
}
export function pastelizeCanvas(g, w, h) {
  const id = g.getImageData(0, 0, w, h), d = id.data;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3]) pastelPx(d, i);
  g.putImageData(id, 0, 0);
}

// ---------- Sprite pipeline ----------
const PAD = 2; // world units of padding around each sprite (room for the outline)
const spriteCache = new Map();
const RING = [];
for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const d = dx * dx + dy * dy; if (d > 0 && d <= 6.5) RING.push([dx, dy]); }

// draw(g) paints in world units with (0,0) at the sprite's top-left; size w x h.
export function sprite(key, w, h, draw, outline = OUTLINE) {
  let s = spriteCache.get(key);
  if (s) return s;
  const cw = (w + PAD * 2) * S, ch = (h + PAD * 2) * S;
  const [c, g] = makeCanvas(cw, ch);
  g.setTransform(S, 0, 0, S, PAD * S, PAD * S);
  draw(g);
  g.setTransform(1, 0, 0, 1, 0, 0);
  const id = g.getImageData(0, 0, cw, ch), d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 110) d[i + 3] = 0;
    else { d[i + 3] = 255; pastelPx(d, i); }
  }
  g.putImageData(id, 0, 0);
  if (outline) {
    const [sil, sg] = makeCanvas(cw, ch);
    sg.drawImage(c, 0, 0);
    sg.globalCompositeOperation = 'source-in';
    sg.fillStyle = outline; sg.fillRect(0, 0, cw, ch);
    const [o, og] = makeCanvas(cw, ch);
    for (const [dx, dy] of RING) og.drawImage(sil, dx, dy);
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

const flashCache = new Map();
export function flashOf(img) {
  let f = flashCache.get(img);
  if (f) return f;
  const [c, g] = makeCanvas(img.width, img.height);
  g.drawImage(img, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillRect(0, 0, c.width, c.height);
  flashCache.set(img, c);
  return c;
}

// Draw a sprite centered on x with its bottom (feet) at y.
export function drawSprite(img, x, y, flip = false, flash = false, scale = 1) {
  let im = flash ? flashOf(img) : img;
  if (flip) im = flipped(im);
  const w = im.width / S * scale, h = im.height / S * scale;
  ctx.drawImage(im, snap(x - w / 2), snap(y - h + (PAD - 1) * scale), w, h);
}
// Draw a sprite centered on (x, y).
export function drawSpriteC(img, x, y, flip = false, flash = false, rot = 0) {
  let im = flash ? flashOf(img) : img;
  if (flip) im = flipped(im);
  const w = im.width / S, h = im.height / S;
  if (!rot) { ctx.drawImage(im, snap(x - w / 2), snap(y - h / 2), w, h); return; }
  ctx.save(); ctx.translate(snap(x), snap(y)); ctx.rotate(rot); ctx.drawImage(im, -w / 2, -h / 2, w, h); ctx.restore();
}

export function rect(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(snap(x), snap(y), snap(w), snap(h)); }

// ---------- Cartoon primitives (world units, any 2D context) ----------
export function rr(g, x, y, w, h, r, c) {
  g.fillStyle = c; g.beginPath();
  if (g.roundRect) g.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); else g.rect(x, y, w, h);
  g.fill();
}
export function ell(g, cx, cy, rx, ry, c, rot = 0) { g.fillStyle = c; g.beginPath(); g.ellipse(cx, cy, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, Math.PI * 2); g.fill(); }
export function circ(g, cx, cy, r, c) { ell(g, cx, cy, r, r, c); }
// shaded ball: base + soft shadow lower-right + highlight upper-left
export function ball(g, cx, cy, rx, c, ry = rx) {
  ell(g, cx, cy, rx, ry, shade(c, -0.22));
  ell(g, cx - rx * 0.12, cy - ry * 0.14, rx * 0.86, ry * 0.84, c);
  ell(g, cx - rx * 0.38, cy - ry * 0.42, rx * 0.3, ry * 0.2, shade(c, 0.55), -0.5);
}
export function cap(g, x1, y1, x2, y2, r, c) {
  g.strokeStyle = c; g.lineWidth = r * 2; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
}
export function line(g, x1, y1, x2, y2, wdt, c) {
  g.strokeStyle = c; g.lineWidth = wdt; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
}
export function poly(g, pts, c) {
  g.fillStyle = c; g.beginPath(); g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.closePath(); g.fill();
}
// shaded rounded box
export function box(g, x, y, w, h, r, c) {
  rr(g, x, y, w, h, r, shade(c, -0.2));
  rr(g, x, y, w, h - Math.min(2, h * 0.2), r, c);
  rr(g, x + w * 0.12, y + 1, w * 0.5, Math.max(1, h * 0.18), Math.min(r, 2), shade(c, 0.4));
}

// Soft banded vertical gradient (cartoon sky).
export function bands(g, x, y, w, h, colors, n = 10) {
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1) * (colors.length - 1);
    const a = Math.floor(t), f = t - a;
    const c0 = colors[a], c1 = colors[Math.min(colors.length - 1, a + 1)];
    g.fillStyle = mix(c0, c1, f);
    g.fillRect(x, y + Math.floor(h * i / n), w, Math.ceil(h / n) + 1);
  }
}
export function mix(a, b, f) {
  const na = parseInt(a.slice(1, 7), 16), nb = parseInt(b.slice(1, 7), 16);
  const ch = s => Math.round(((na >> s) & 255) * (1 - f) + ((nb >> s) & 255) * f);
  return '#' + [16, 8, 0].map(s => ch(s).toString(16).padStart(2, '0')).join('');
}

// Rounded panel used by HUD and menus.
export function panel(x, y, w, h, fill = 'rgba(20,28,56,0.88)', border = '#f2c14e', r = 5) {
  ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill();
  if (border) { ctx.strokeStyle = border; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.roundRect(x + 0.7, y + 0.7, w - 1.4, h - 1.4, r); ctx.stroke(); }
}
export function heart(x, y, s, c) {
  ctx.fillStyle = c; ctx.beginPath();
  ctx.moveTo(x, y + s * 0.3);
  ctx.bezierCurveTo(x, y - s * 0.1, x - s * 0.55, y - s * 0.1, x - s * 0.55, y + s * 0.3);
  ctx.bezierCurveTo(x - s * 0.55, y + s * 0.6, x, y + s * 0.75, x, y + s);
  ctx.bezierCurveTo(x, y + s * 0.75, x + s * 0.55, y + s * 0.6, x + s * 0.55, y + s * 0.3);
  ctx.bezierCurveTo(x + s * 0.55, y - s * 0.1, x, y - s * 0.1, x, y + s * 0.3);
  ctx.fill();
}
export function dot(x, y, r, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, Math.max(0.5, r), 0, Math.PI * 2); ctx.fill(); }

// Seeded RNG
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
