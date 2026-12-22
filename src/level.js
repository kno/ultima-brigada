// Themes, tiles, parallax backgrounds and the level builder for the 10 levels (+ hidden bonus).
import { makeCanvas, rng, shade, bands, rr, ell, circ, cap, poly, ball, W, H, S, OUTLINE } from './gfx.js';

export const TS = 16;
export const T = { AIR: 0, SOLID: 1, PLAT: 2, SPIKE: 3, ICE: 4, CONV_L: 5, CONV_R: 6, BREAK: 7, ACID: 8, SECRET: 9, METAL: 10 };
export const isSolid = t => t === 1 || t === 4 || t === 5 || t === 6 || t === 7 || t === 9 || t === 10;

// Pastel cartoon palettes. sky: gradient stops; far/mid: parallax silhouettes; top: ground cap; body: ground fill.
export const THEMES = {
  jungle: { sky: ['#2f8fe0', '#5fb4f0', '#a8dcf8'], far: '#7aa6d0', mid: '#3a9a52', top: '#5cc23a', top2: '#9be056', body: '#7a4424', body2: '#b06a3a', dark: '#55301a', plat: '#c0844a', ceil: false, tech: false, grass: true },
  city: { sky: ['#f08a5a', '#f8b070', '#ffd8a0'], far: '#8a6a9a', mid: '#5a4a72', top: '#9a9aa8', top2: '#c8c8d4', body: '#5a5468', body2: '#857e94', dark: '#3a3448', plat: '#b08a64', ceil: false, tech: true },
  cave: { sky: ['#1e1440', '#2e2060', '#40307a'], far: '#3a2a6a', mid: '#271a4e', top: '#9a6ae0', top2: '#d0a8ff', body: '#3a2a66', body2: '#62509a', dark: '#241a44', plat: '#8a6ac8', ceil: true, tech: false },
  base: { sky: ['#0e1a40', '#203a70', '#3a5a98'], far: '#26407a', mid: '#18284e', top: '#6a9a4a', top2: '#9acc6a', body: '#4a5238', body2: '#727e5c', dark: '#30361f', plat: '#8a94b0', ceil: false, tech: true },
  desert: { sky: ['#4aa8e8', '#8ac8f0', '#f8e0b0'], far: '#e0a070', mid: '#c47a4a', top: '#f4cc70', top2: '#ffe8a8', body: '#b87a3c', body2: '#e8b070', dark: '#8a5424', plat: '#c0844a', ceil: false, tech: false },
  snow: { sky: ['#5aa0e0', '#90c4f0', '#d8ecfc'], far: '#8ab0d8', mid: '#4a78a8', top: '#ffffff', top2: '#ffffff', body: '#5e7aa8', body2: '#9ab4d8', dark: '#40587e', plat: '#c0844a', ceil: false, tech: false },
  factory: { sky: ['#3a2030', '#6a3a3a', '#b06a4a'], far: '#5a3a40', mid: '#3a2430', top: '#a89888', top2: '#d4c4b0', body: '#5a4a46', body2: '#84746a', dark: '#3a2e2a', plat: '#b08a64', ceil: true, tech: true },
  lab: { sky: ['#1a4a4a', '#2a7a70', '#5ab0a0'], far: '#2a5a5a', mid: '#1a3e40', top: '#d0e0e4', top2: '#ffffff', body: '#647884', body2: '#94a8b0', dark: '#44565e', plat: '#8ab0c0', ceil: true, tech: true },
  space: { sky: ['#0a0820', '#1a1440', '#2e2464'], far: '#3a3070', mid: '#221c4a', top: '#b0b8d8', top2: '#e8ecff', body: '#4e5478', body2: '#787ea4', dark: '#30365a', plat: '#8a94c8', ceil: true, tech: true },
  fortress: { sky: ['#3a0a20', '#7a1a30', '#d0504a'], far: '#5a1a30', mid: '#3a0e20', top: '#b06a6a', top2: '#e0a0a0', body: '#5a2e38', body2: '#86505a', dark: '#3a1820', plat: '#a86a5a', ceil: true, tech: true },
  bonus: { sky: ['#f8c040', '#ffd870', '#fff0b8'], far: '#f0b040', mid: '#d89020', top: '#ffd23f', top2: '#fff0a0', body: '#c88a20', body2: '#f0b040', dark: '#8a5a10', plat: '#ffc040', ceil: true, tech: false },
};
export const LEVEL_THEMES = ['jungle', 'city', 'cave', 'base', 'desert', 'snow', 'factory', 'lab', 'space', 'fortress'];

// ---------------- Tile sprites (hi-res, world units via scale) ----------------
const tileCache = {};
function tile(fn) { const [c, g] = makeCanvas(TS * S, TS * S); g.scale(S, S); fn(g); return c; }

export function tileSet(themeKey) {
  if (tileCache[themeKey]) return tileCache[themeKey];
  const th = THEMES[themeKey];
  const body = v => tile(g => {
    g.fillStyle = th.body; g.fillRect(0, 0, 16, 16);
    if (th.tech) {
      rr(g, 1, 1, 14, 14, 3, th.body2);
      rr(g, 1.5, 1.5, 13, 6, 2.5, shade(th.body, 0.08));
      circ(g, 3.5, 3.5, 0.9, th.dark); circ(g, 12.5, 3.5, 0.9, th.dark); circ(g, 3.5, 12.5, 0.9, th.dark); circ(g, 12.5, 12.5, 0.9, th.dark);
      if (v) cap(g, 5, 9, 11, 9, 0.5, th.dark);
    } else {
      g.fillStyle = th.dark; g.fillRect(0, 0, 16, 16);
      const stones = v ? [[4.5, 4, 4, 3.2], [12, 4.5, 3.6, 3.3], [8, 12, 5, 3.4], [0.5, 12, 2.2, 3]] : [[3.8, 4.5, 3.6, 3.4], [11.5, 4, 4.2, 3], [5, 12, 4.4, 3.2], [13, 12, 3, 3.2]];
      for (const [x, y, rx, ry] of stones) {
        ell(g, x, y + 0.6, rx, ry, shade(th.body2, -0.35));
        ell(g, x, y, rx * 0.95, ry * 0.9, th.body2);
        ell(g, x - rx * 0.25, y - ry * 0.3, rx * 0.5, ry * 0.35, shade(th.body2, 0.22));
      }
    }
  });
  const top = tile(g => {
    g.drawImage(body(0), 0, 0, 16, 16);
    if (th.grass) {
      g.fillStyle = OUTLINE; g.fillRect(0, 0, 16, 7.5);
      g.fillStyle = shade(th.top, -0.3); g.fillRect(0, 0.8, 16, 7);
      for (let x = 0; x <= 16; x += 3.2) { ell(g, x + 1.6, 7.8, 2.1, 2.6, OUTLINE); ell(g, x + 1.6, 7.2, 1.7, 2.3, shade(th.top, -0.3)); }
      g.fillStyle = th.top; g.fillRect(0, 0.8, 16, 5);
      for (let x = 0; x <= 16; x += 3.2) ell(g, x + 1.6, 5.6, 1.6, 1.6, th.top);
      g.fillStyle = th.top2; g.fillRect(0, 0.8, 16, 1.6);
      for (let x = 1; x < 16; x += 4) ell(g, x + 1, 3.2, 1.3, 0.7, th.top2);
    } else {
      g.fillStyle = OUTLINE; g.fillRect(0, 0, 16, 1.2);
      g.fillStyle = th.top; g.fillRect(0, 1.2, 16, 4);
      for (let x = 0; x <= 16; x += 4) circ(g, x + 2, 5.2, 2.3, OUTLINE);
      for (let x = 0; x <= 16; x += 4) circ(g, x + 2, 4.6, 2.2, th.top);
      g.fillStyle = th.top2; g.fillRect(0, 1.2, 16, 1.3);
      for (let x = 1; x < 16; x += 5) ell(g, x + 1, 2.8, 1.4, 0.6, th.top2);
    }
  });
  const plat = tile(g => {
    rr(g, 0, 0, 16, 7, 3, OUTLINE);
    rr(g, 0.6, 0.6, 14.8, 5.6, 2.6, th.plat);
    rr(g, 1.5, 1.2, 12, 1.4, 0.7, shade(th.plat, 0.4));
    cap(g, 4, 4.4, 12, 4.4, 0.35, shade(th.plat, -0.25));
    rr(g, 3, 6.5, 2.4, 3, 1, OUTLINE); rr(g, 10.6, 6.5, 2.4, 3, 1, OUTLINE);
  });
  const spike = tile(g => {
    for (let i = 0; i < 3; i++) {
      const x = 1 + i * 5;
      poly(g, [x - 0.8, 16, x + 2.5, 5, x + 5.8, 16], OUTLINE);
      poly(g, [x + 0.3, 15.5, x + 2.5, 7, x + 4.7, 15.5], '#e8e2f4');
      poly(g, [x + 2.5, 7, x + 4.7, 15.5, x + 3.2, 15.5], '#c0b6d4');
    }
    rr(g, 0, 14.5, 16, 1.5, 0.7, OUTLINE);
  });
  const ice = tile(g => {
    g.fillStyle = '#bfefff'; g.fillRect(0, 0, 16, 16);
    g.fillStyle = OUTLINE; g.fillRect(0, 0, 16, 1);
    g.fillStyle = '#f2fcff'; g.fillRect(0, 1, 16, 3);
    cap(g, 3, 7, 7, 5.5, 0.6, '#ffffff'); cap(g, 9, 11, 13, 9.5, 0.6, '#ffffff');
    g.fillStyle = '#9edcf4'; g.fillRect(0, 13, 16, 3);
  });
  const conv = dir => [0, 1, 2, 3].map(f => tile(g => {
    g.fillStyle = '#6a6480'; g.fillRect(0, 0, 16, 16);
    g.fillStyle = OUTLINE; g.fillRect(0, 0, 16, 1);
    rr(g, 0, 1, 16, 5, 2.5, '#8a84a2');
    for (let k = -1; k < 4; k++) {
      const x = ((k * 5 + (dir > 0 ? f : -f) * 1.25) % 20 + 20) % 20 - 2;
      poly(g, dir > 0 ? [x, 2, x + 2, 3.5, x, 5] : [x + 2, 2, x, 3.5, x + 2, 5], '#ffe08a');
    }
    for (const gx of [4.5, 11.5]) { circ(g, gx, 10.5, 3.2, '#a8a2c0'); circ(g, gx, 10.5, 1.3, '#5a5470'); const a = f * 0.8 * dir; cap(g, gx + Math.cos(a) * 2.4, 10.5 + Math.sin(a) * 2.4, gx - Math.cos(a) * 2.4, 10.5 - Math.sin(a) * 2.4, 0.5, '#5a5470'); }
  }));
  const brk = tile(g => {
    rr(g, 0, 0, 16, 16, 2.5, OUTLINE);
    rr(g, 1, 1, 14, 14, 2, '#f0c38e');
    rr(g, 2, 2, 12, 12, 1.5, '#e2ad74');
    cap(g, 3.5, 3.5, 12.5, 12.5, 1, '#f0c38e'); cap(g, 12.5, 3.5, 3.5, 12.5, 1, '#f0c38e');
    rr(g, 2, 2, 12, 1.2, 0.6, '#ffe0b8');
    circ(g, 3, 3, 0.7, '#a8784a'); circ(g, 13, 3, 0.7, '#a8784a'); circ(g, 3, 13, 0.7, '#a8784a'); circ(g, 13, 13, 0.7, '#a8784a');
  });
  const secret = tile(g => { g.drawImage(body(1), 0, 0, 16, 16); cap(g, 8, 2, 7, 6, 0.4, th.dark); cap(g, 7, 6, 9, 9, 0.4, th.dark); cap(g, 9, 9, 7.5, 13, 0.4, th.dark); });
  const acid = [0, 1, 2, 3].map(f => tile(g => {
    g.fillStyle = '#9af0b0'; g.fillRect(0, 0, 16, 16);
    g.fillStyle = '#c8ffd4'; g.beginPath(); g.moveTo(0, 2);
    for (let x = 0; x <= 16; x += 2) g.lineTo(x, 1.5 + Math.sin((x + f * 4) * 0.4) * 1);
    g.lineTo(16, 4); g.lineTo(0, 4); g.fill();
    for (let i = 0; i < 3; i++) { const by = 13 - ((f * 3 + i * 5) % 11); circ(g, 3 + i * 5, by, 1 + (i % 2) * 0.5, '#e8fff0'); }
  }));
  const metal = tile(g => {
    rr(g, 0, 0, 16, 16, 2, OUTLINE);
    rr(g, 0.8, 0.8, 14.4, 14.4, 2, '#b4b0cc');
    rr(g, 1.6, 1.6, 12.8, 5, 1.6, '#ccc8e0');
    for (const [x, y] of [[3.5, 3.5], [12.5, 3.5], [3.5, 12.5], [12.5, 12.5]]) { circ(g, x, y, 1.1, '#8a86a6'); circ(g, x - 0.3, y - 0.3, 0.4, '#ffffff'); }
  });
  tileCache[themeKey] = { top, body: [body(0), body(1)], plat, spike, ice, convL: conv(-1), convR: conv(1), brk, secret, acid, metal };
  return tileCache[themeKey];
}

// ---------------- Parallax backgrounds ----------------
const bgCache = {};
function outlined(g, path, fill, lw = 1.2) {
  g.beginPath(); path(g); g.fillStyle = fill; g.fill();
  g.lineWidth = lw; g.strokeStyle = shade(fill, -0.28); g.lineJoin = 'round'; g.stroke();
}
function cloud(g, x, y, s, c = '#ffffff') {
  const puffs = [[0, 0, 7], [7, -3, 8], [15, 0, 6.5], [7, 2, 7]];
  for (const [dx, dy, r] of puffs) circ(g, x + dx * s, y + dy * s + 0.8, r * s + 0.8, shade(c, -0.18));
  for (const [dx, dy, r] of puffs) circ(g, x + dx * s, y + dy * s, r * s, c);
  ell(g, x + 4 * s, y - 4 * s, 3 * s, 1.5 * s, '#ffffff');
}
function hillPath(base, amp, freq, ph = 0) {
  return g => {
    g.moveTo(0, H + 5);
    for (let x = 0; x <= 512; x += 4) g.lineTo(x, base - amp * (0.5 + 0.5 * Math.sin(x / 512 * Math.PI * 2 * freq + ph)) - amp * 0.35 * Math.sin(x / 512 * Math.PI * 2 * freq * 2 + 1 + ph));
    g.lineTo(512, H + 5); g.closePath();
  };
}

export function backgrounds(themeKey) {
  if (bgCache[themeKey]) return bgCache[themeKey];
  const th = THEMES[themeKey];
  const r = rng(themeKey.charCodeAt(1) * 131 + 7);
  const [sky, gs] = makeCanvas(W * S, H * S); gs.scale(S, S);
  bands(gs, 0, 0, W, H, th.sky, 12);
  const [far, gf] = makeCanvas(512 * S, H * S); gf.scale(S, S);
  const [mid, gm] = makeCanvas(512 * S, H * S); gm.scale(S, S);
  // wrap-aware helper: draw at x and x-512 so layers tile seamlessly
  const both = (fn, x) => { fn(x); if (x > 400) fn(x - 512); if (x < 100) fn(x + 512); };
  const night = themeKey === 'base' || themeKey === 'space' || themeKey === 'cave';
  if (night) for (let i = 0; i < 70; i++) { const x = r() * W, y = r() * H * 0.7, s = r() < 0.15 ? 1.2 : 0.6; circ(gs, x, y, s, r() < 0.2 ? '#fff4c0' : '#ffffff'); }
  else for (let i = 0; i < 5; i++) cloud(gs, r() * W, 20 + r() * 60, 0.6 + r() * 0.5, themeKey === 'fortress' ? '#f6c8cc' : '#ffffff');
  switch (themeKey) {
    case 'jungle': {
      // far: blue mountains, a cliff castle with a waterfall, misty pine forest
      outlined(gf, hillPath(120, 60, 2, 0.5), '#8fb4dc', 1);
      outlined(gf, hillPath(140, 40, 3, 2), '#6f9ccc', 1);
      const kx = 360;
      outlined(gf, g => { g.moveTo(kx - 50, H); g.quadraticCurveTo(kx - 46, 96, kx - 20, 92); g.lineTo(kx + 34, 90); g.quadraticCurveTo(kx + 56, 100, kx + 60, H); g.closePath(); }, '#6a9a78', 1);
      for (const [dx, w, h, roof] of [[-14, 12, 34, 1], [2, 16, 46, 1], [20, 12, 30, 1], [-2, 40, 18, 0]]) {
        rr(gf, kx + dx - 0.6, 92 - h - 0.6, w + 1.2, h + 1.2, 1, '#5a6a8a'); rr(gf, kx + dx, 92 - h, w, h, 1, '#d8d4e4');
        for (let wy = 92 - h + 6; wy < 88; wy += 9) rr(gf, kx + dx + w / 2 - 1.2, wy, 2.4, 4, 1.2, '#5a6a8a');
        if (roof) { poly(gf, [kx + dx - 2, 92 - h, kx + dx + w / 2, 92 - h - 14, kx + dx + w + 2, 92 - h], '#d0505a'); cap(gf, kx + dx + w / 2, 92 - h - 14, kx + dx + w / 2, 92 - h - 20, 0.4, '#5a6a8a'); poly(gf, [kx + dx + w / 2, 92 - h - 20, kx + dx + w / 2 + 5, 92 - h - 18.5, kx + dx + w / 2, 92 - h - 17], '#e04a5a'); }
      }
      rr(gf, kx + 8, 92, 9, H - 92, 2, '#bfeaff'); for (let y = 96; y < H; y += 7) cap(gf, kx + 10, y, kx + 10, y + 4, 0.5, '#ffffff'); cap(gf, kx + 14, 100, kx + 14, H, 0.5, '#e8faff');
      for (let i = 0; i < 46; i++) {
        const x = (i * 11.3 + r() * 6) % 512, h = 16 + r() * 22, y = 168 + r() * 10;
        both(xx => { poly(gf, [xx - 6, y, xx, y - h, xx + 6, y], '#4f8a8a'); poly(gf, [xx, y - h, xx + 6, y, xx + 2, y], '#3f7676'); }, x);
      }
      gf.fillStyle = '#4f8a8a'; gf.fillRect(0, 176, 512, 60);
      // mid: big round-canopy trees and pines
      for (let i = 0; i < 9; i++) {
        const x = i * 57 + r() * 20, h = 70 + r() * 40, w = 7 + r() * 3;
        both(xx => {
          rr(gm, xx - w / 2 - 0.8, H - h - 0.8, w + 1.6, h + 4, 3, OUTLINE); rr(gm, xx - w / 2, H - h, w, h + 4, 3, '#8a5432'); rr(gm, xx - w / 2 + 1.2, H - h, 2, h, 1, '#a8693e');
          cap(gm, xx, H - h + 26, xx - 14, H - h + 10, 2.2, '#8a5432'); cap(gm, xx, H - h + 30, xx + 12, H - h + 14, 2, '#8a5432');
          const clumps = [[-18, 0, 16], [0, -10, 19], [18, -2, 15], [-8, 10, 14], [10, 10, 14], [0, 4, 17]];
          for (const [dx, dy, rad] of clumps) circ(gm, xx + dx, H - h + dy + 1.4, rad + 1.4, OUTLINE);
          for (const [dx, dy, rad] of clumps) circ(gm, xx + dx, H - h + dy, rad, '#2f8a3a');
          for (const [dx, dy, rad] of clumps) circ(gm, xx + dx - 2, H - h + dy - 3, rad * 0.78, '#45a845');
          for (const [dx, dy, rad] of clumps) circ(gm, xx + dx - 4, H - h + dy - 6, rad * 0.4, '#7ccc4e');
        }, x);
      }
      for (let i = 0; i < 26; i++) { const x = r() * 512, rad = 7 + r() * 6; both(xx => { circ(gm, xx, H - 4 + 1.2, rad + 1.2, OUTLINE); circ(gm, xx, H - 4, rad, '#2f8a3a'); circ(gm, xx - 2, H - 6, rad * 0.6, '#55b84a'); }, x); }
      break;
    }
    case 'city': {
      for (let i = 0; i < 26; i++) {
        const x = r() * 512, w = 20 + r() * 24, h = 40 + r() * 80;
        both(xx => {
          rr(gf, xx, H - h - 20, w, h + 30, 4, shade(th.far, -0.2)); rr(gf, xx + 1, H - h - 19, w - 2, h + 28, 3.5, th.far);
          for (let wy = H - h - 12; wy < H - 30; wy += 9) for (let wx = xx + 4; wx < xx + w - 4; wx += 7) if (r() < 0.35) rr(gf, wx, wy, 3, 4, 1, r() < 0.5 ? '#ffe6a8' : shade(th.far, -0.15));
        }, x);
      }
      for (let i = 0; i < 8; i++) {
        const x = r() * 512, w = 40 + r() * 30, h = 70 + r() * 60;
        both(xx => {
          gm.beginPath(); gm.moveTo(xx, H + 5); gm.lineTo(xx, H - h + 8);
          for (let k = 0; k <= w; k += 6) gm.lineTo(xx + k, H - h + Math.abs(Math.sin(k * 0.25 + i)) * 16);
          gm.lineTo(xx + w, H + 5); gm.closePath(); gm.fillStyle = th.mid; gm.fill(); gm.lineWidth = 1.2; gm.strokeStyle = shade(th.mid, -0.3); gm.stroke();
          for (let wy = H - h + 24; wy < H - 20; wy += 14) for (let wx = xx + 6; wx < xx + w - 8; wx += 11) rr(gm, wx, wy, 5, 7, 2, r() < 0.12 ? '#ffb890' : shade(th.mid, -0.25));
        }, x);
      }
      break;
    }
    case 'cave': {
      for (let i = 0; i < 30; i++) { const x = r() * 512, h = 20 + r() * 50, w = 8 + r() * 10; both(xx => outlined(gf, g => { g.moveTo(xx, -2); g.quadraticCurveTo(xx + w / 2, h * 1.2, xx + w, -2); }, th.far), x); }
      for (let i = 0; i < 16; i++) {
        const x = r() * 512, h = 14 + r() * 26;
        both(xx => { for (const [dx, sc, c] of [[-5, 0.7, '#e6b8ff'], [0, 1, '#c79cff'], [5, 0.6, '#f2c8ff']]) outlined(gf, g => { g.moveTo(xx + dx - 4 * sc, H - 28); g.lineTo(xx + dx, H - 28 - h * sc); g.lineTo(xx + dx + 4 * sc, H - 28); }, c, 1); }, x);
      }
      outlined(gm, hillPath(205, 22, 4), th.mid);
      for (let i = 0; i < 18; i++) { const x = r() * 512, h = 30 + r() * 60, w = 12 + r() * 14; both(xx => outlined(gm, g => { g.moveTo(xx, -2); g.quadraticCurveTo(xx + w / 2, h * 1.3, xx + w, -2); }, th.mid), x); }
      break;
    }
    case 'base': {
      outlined(gf, hillPath(168, 34, 2), th.far);
      for (let i = 0; i < 5; i++) {
        const x = r() * 512;
        both(xx => { cap(gf, xx, 76, xx, 170, 1.2, '#4a5080'); for (let k = 0; k < 5; k++) cap(gf, xx - 7 + k, 84 + k * 16, xx + 7 - k, 84 + k * 16, 0.6, '#4a5080'); circ(gf, xx, 75, 2, '#ff9aa8'); }, x);
      }
      for (let i = 0; i < 6; i++) {
        const x = r() * 512, w = 50 + r() * 40;
        both(xx => { outlined(gm, g => g.roundRect(xx, 148, w, 80, 8), th.mid); outlined(gm, g => g.roundRect(xx + 8, 138, w - 16, 14, 6), shade(th.mid, 0.08)); for (let k = 8; k < w - 6; k += 13) rr(gm, xx + k, 160, 7, 4, 2, '#ffe08a'); }, x);
      }
      break;
    }
    case 'desert': {
      circ(gs, 300, 52, 30, '#fff6d8'); circ(gs, 300, 52, 22, '#fffbea');
      outlined(gf, hillPath(178, 32, 2), th.far); outlined(gf, hillPath(192, 18, 4, 1), shade(th.far, 0.06));
      for (let i = 0; i < 4; i++) {
        const x = r() * 512, w = 46 + r() * 40, h = 46 + r() * 36;
        both(xx => { outlined(gm, g => g.roundRect(xx, H - h - 10, w, h + 20, [10, 10, 2, 2]), th.mid); outlined(gm, g => g.roundRect(xx - 5, H - h - 12, w + 10, 7, 4), shade(th.mid, 0.12)); }, x);
      }
      for (let i = 0; i < 5; i++) { const x = r() * 512; both(xx => { cap(gm, xx, H - 10, xx, H - 36, 2.4, '#8fc888'); cap(gm, xx - 6, H - 24, xx - 6, H - 30, 1.6, '#8fc888'); cap(gm, xx - 6, H - 24, xx, H - 24, 1.6, '#8fc888'); }, x); }
      break;
    }
    case 'snow': {
      for (let i = 0; i < 6; i++) {
        const cx = r() * 512, hh = 80 + r() * 50, ww = 70 + r() * 50;
        both(xx => {
          outlined(gf, g => { g.moveTo(xx - ww, H); g.quadraticCurveTo(xx - ww * 0.3, H - hh * 0.6, xx, H - 30 - hh); g.quadraticCurveTo(xx + ww * 0.3, H - hh * 0.6, xx + ww, H); }, th.far);
          outlined(gf, g => { g.moveTo(xx - ww * 0.28, H - 30 - hh * 0.62); g.quadraticCurveTo(xx, H - 30 - hh * 1.04, xx + ww * 0.28, H - 30 - hh * 0.62); g.quadraticCurveTo(xx + ww * 0.1, H - 30 - hh * 0.5, xx, H - 30 - hh * 0.58); g.quadraticCurveTo(xx - ww * 0.12, H - 30 - hh * 0.5, xx - ww * 0.28, H - 30 - hh * 0.62); }, '#ffffff');
        }, cx);
      }
      for (let i = 0; i < 20; i++) {
        const x = r() * 512, h = 34 + r() * 24;
        both(xx => { rr(gm, xx - 1.5, H - 34, 3, 12, 1, '#a08068'); for (let k = 0; k < 3; k++) { const y = H - 34 - h + k * h * 0.3, w = 6 + k * 4; outlined(gm, g => { g.moveTo(xx - w, y + h * 0.36); g.quadraticCurveTo(xx, y - 3, xx + w, y + h * 0.36); g.closePath(); }, th.mid); ell(gm, xx, y + 4, w * 0.5, 1.6, '#ffffff'); } }, x);
      }
      break;
    }
    case 'factory': {
      for (let i = 0; i < 7; i++) {
        const x = r() * 512, w = 14 + r() * 10, h = 70 + r() * 70;
        both(xx => { outlined(gf, g => g.roundRect(xx, H - h, w, h + 10, [5, 5, 0, 0]), th.far); for (let k = 0; k < 3; k++) circ(gf, xx + w / 2 + k * 6, H - h - 8 - k * 10, 6 + k * 2, '#e8d0d0'); }, x);
      }
      for (let i = 0; i < 5; i++) { const y = 50 + r() * 110; rr(gm, 0, y, 512, 7, 3.5, shade(th.mid, -0.2)); rr(gm, 0, y, 512, 5.5, 3, th.mid); }
      for (let i = 0; i < 6; i++) {
        const x = r() * 512, y = 60 + r() * 100, rd = 12 + r() * 12;
        both(xx => { for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283; circ(gm, xx + Math.cos(a) * rd, y + Math.sin(a) * rd, 3.5, shade(th.mid, 0.1)); } circ(gm, xx, y, rd, shade(th.mid, 0.1)); circ(gm, xx, y, rd * 0.4, th.mid); }, x);
      }
      break;
    }
    case 'lab': {
      for (let x = 0; x < 512; x += 36) { outlined(gf, g => g.roundRect(x + 2, 28, 30, 150, 6), th.far); rr(gf, x + 6, 34, 22, 16, 4, '#d8fff0'); cap(gf, x + 9, 40, x + 18, 40, 0.8, '#6ec8a8'); }
      for (let i = 0; i < 7; i++) {
        const x = r() * 470;
        rr(gm, x - 3, 84, 32, 8, 3, '#a6b8c0'); rr(gm, x - 3, 164, 32, 16, 4, '#a6b8c0');
        outlined(gm, g => g.roundRect(x, 90, 26, 76, 10), '#b8f2dc');
        rr(gm, x + 3, 120, 20, 44, 8, '#8fe4c4');
        ball(gm, x + 13, 128, 6, '#9cd4a0');
        for (let b = 0; b < 4; b++) circ(gm, x + 6 + r() * 14, 96 + r() * 60, 1.2, '#ffffff');
      }
      break;
    }
    case 'space': {
      ball(gs, 90, 70, 34, '#b89cf0'); gs.strokeStyle = '#f0e0ff'; gs.lineWidth = 2; gs.beginPath(); gs.ellipse(90, 70, 56, 9, -0.3, 0, 7); gs.stroke();
      circ(gs, 310, 40, 8, '#ffd6e8');
      for (let x = 0; x < 512; x += 64) { rr(gf, x, -4, 12, H + 8, 4, th.far); rr(gf, x, 58, 64, 7, 3, th.far); rr(gf, x, 150, 64, 7, 3, th.far); }
      for (let x = 0; x < 512; x += 128) { outlined(gm, g => g.roundRect(x, -6, 20, H + 12, 6), th.mid); outlined(gm, g => g.roundRect(x + 20, -6, 108, 32, 8), th.mid); for (let k = 0; k < 6; k++) rr(gm, x + 5, 40 + k * 26, 10, 3, 1.5, '#ff9ab8'); }
      break;
    }
    case 'fortress': {
      for (let i = 0; i < 7; i++) {
        const x = r() * 512, w = 22 + r() * 18, h = 80 + r() * 80;
        both(xx => { outlined(gf, g => { g.moveTo(xx, H + 4); g.lineTo(xx, H - h); g.lineTo(xx + w / 2, H - h - 22); g.lineTo(xx + w, H - h); g.lineTo(xx + w, H + 4); g.closePath(); }, th.far); circ(gf, xx + w / 2, H - h + 18, 3, '#ffb0c0'); }, x);
      }
      for (let i = 0; i < 7; i++) {
        let x = r() * 512, y = H + 4;
        const pts = [[x, y]];
        for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 60; y -= 25 + r() * 15; pts.push([x, y]); }
        gm.lineCap = 'round'; gm.lineJoin = 'round';
        for (const [lw, c] of [[11, shade(th.mid, -0.3)], [8, th.mid]]) { gm.strokeStyle = c; gm.lineWidth = lw; gm.beginPath(); gm.moveTo(pts[0][0], pts[0][1]); for (const p of pts) gm.lineTo(p[0], p[1]); gm.stroke(); }
      }
      break;
    }
    case 'bonus': {
      for (let i = 0; i < 40; i++) { const x = r() * 512, y = r() * 180; poly(gf, [x, y - 4, x + 1.2, y - 1.2, x + 4, y, x + 1.2, y + 1.2, x, y + 4, x - 1.2, y + 1.2, x - 4, y, x - 1.2, y - 1.2], '#fff0a0'); }
      for (let x = 0; x < 512; x += 48) { outlined(gm, g => g.roundRect(x, 40, 18, H, 6), th.mid); }
      break;
    }
  }
  bgCache[themeKey] = { sky, far, mid };
  return bgCache[themeKey];
}

// ---------------- Level builder ----------------
const POOLS = [
  ['grunt', 'gunner', 'drone'],
  ['grunt', 'gunner', 'drone', 'mortar'],
  ['grunt', 'gunner', 'bat', 'crawler'],
  ['grunt', 'gunner', 'mortar', 'drone'],
  ['grunt', 'gunner', 'drone', 'mortar'],
  ['grunt', 'gunner', 'roller', 'drone'],
  ['grunt', 'gunner', 'drone', 'mortar'],
  ['mutant', 'gunner', 'crawler', 'drone'],
  ['grunt', 'gunner', 'jetpack', 'drone'],
  ['grunt', 'gunner', 'jetpack', 'mutant', 'drone', 'mortar'],
];
const AIR = new Set(['drone', 'bat', 'jetpack']);
const DECO = { jungle: ['bush', 'bush', 'mushroom', 'flower', 'rock', 'fence', 'tuft', 'tuft'], desert: ['cactus', 'rock', 'tuft'], snow: ['pine', 'rock', 'snowbush'], city: ['rubble', 'rubble', 'cone'], base: ['crate', 'tuft', 'rock'], cave: ['crystal', 'crystal', 'rock'] };
const BOSSES = ['treant', 'gunship', 'worm', 'sentinel', 'scorpion', 'titan', 'hammer', 'chimera', 'orbital', 'mother'];

class Builder {
  constructor(idx, theme) {
    this.idx = idx; this.theme = theme;
    this.maxW = 420; this.h = 15;
    this.tiles = new Uint8Array(this.maxW * this.h);
    this.x = 0; this.gy = 11;
    this.r = rng(1000 + idx * 7777);
    this.spawns = []; this.checkpoints = []; this.platforms = []; this.hazards = []; this.deco = []; this.secrets = [];
    this.pool = POOLS[idx] || POOLS[0];
    this.podKinds = ['M', 'L', 'F', 'R', 'S', 'B'];
  }
  set(x, y, t) { if (x >= 0 && x < this.maxW && y >= 0 && y < this.h) this.tiles[y * this.maxW + x] = t; }
  get(x, y) { return this.tiles[y * this.maxW + x]; }
  fill(x, y, w, h, t) { for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) this.set(x + i, y + j, t); }
  col(x, from, t = T.SOLID) { for (let y = from; y < this.h; y++) this.set(x, y, t); }
  ground(n, t = T.SOLID) {
    for (let i = 0; i < n; i++) {
      this.col(this.x + i, this.gy, T.SOLID); if (t !== T.SOLID) this.set(this.x + i, this.gy, t);
      const kinds = DECO[this.theme];
      if (kinds && this.r() < 0.16) this.deco.push({ kind: this.pick(kinds), x: (this.x + i) * TS + 8, y: this.gy * TS, v: this.r() });
    }
    this.x += n;
  }
  gap(n) { this.x += n; }
  ri(a, b) { return a + Math.floor(this.r() * (b - a + 1)); }
  pick(a) { return a[Math.floor(this.r() * a.length)]; }
  e(type, tx, ty = this.gy, o = {}) { this.spawns.push({ type, x: tx * TS + 8, y: ty * TS, ...o }); }
  enemy(tx, ty = this.gy) {
    const ground = this.pool.filter(t => !AIR.has(t));
    this.e(this.pick(ground), tx, ty);
  }
  air(tx) {
    const airs = this.pool.filter(t => AIR.has(t));
    if (airs.length) this.e(this.pick(airs), tx, this.gy - 5 - this.ri(0, 2));
  }
  pod(tx, kind) { this.e('pod', tx, this.gy - 6, { item: kind || this.pick(this.podKinds) }); }
  item(kind, tx, ty) { this.spawns.push({ type: 'item', item: kind, x: tx * TS + 8, y: ty * TS }); }
  cp() { this.checkpoints.push({ x: this.x * TS - 8, y: this.gy * TS }); }
  diff() { return this.idx; }
}

// Chunks: each writes columns starting at b.x
const CH = {
  start(b) { b.ground(16); b.deco.push({ kind: 'sign', x: 6 * TS, y: b.gy * TS }); },
  flat(b) {
    const n = b.ri(13, 18), x0 = b.x;
    b.ground(n);
    const k = 1 + (b.diff() > 3 ? 1 : 0) + (b.r() < 0.5 ? 1 : 0);
    for (let i = 0; i < k; i++) b.enemy(x0 + 5 + Math.floor((n - 6) * (i + 1) / (k + 1)));
    if (b.r() < 0.6) b.air(x0 + n - 2);
    if (b.r() < 0.35) b.fill(x0 + 3 + b.ri(0, 4), b.gy - 1, 1, 1, T.BREAK);
  },
  gap(b) {
    b.ground(b.ri(4, 6));
    const g = b.idx === 8 ? b.ri(3, 5) : b.ri(2, 3);
    if (b.theme === 'lab') { for (let i = 0; i < g; i++) { b.col(b.x + i, b.gy + 1, T.SOLID); b.set(b.x + i, b.gy + 1, T.ACID); } b.x += g; }
    else b.gap(g);
    const x0 = b.x; b.ground(b.ri(5, 7));
    b.enemy(x0 + 3);
    if (b.r() < 0.5) b.air(x0);
  },
  steps(b) {
    b.ground(4);
    b.gy -= 2; const x1 = b.x; b.ground(5); b.enemy(x1 + 3);
    b.gy -= 2; const x2 = b.x; b.ground(5); if (b.r() < 0.6) b.e('gunner', x2 + 3, b.gy);
    if (b.r() < 0.4) b.pod(x2 + 2);
    b.gy += 2; b.ground(4);
    b.gy += 2; b.ground(5);
  },
  plats(b) {
    const x0 = b.x; b.ground(17);
    b.fill(x0 + 3, b.gy - 3, 4, 1, T.PLAT);
    b.fill(x0 + 9, b.gy - 6, 5, 1, T.PLAT);
    b.e('gunner', x0 + 11, b.gy - 6);
    b.enemy(x0 + 15);
    if (b.r() < 0.7) b.item(b.pick(['M', 'L', 'F', 'R', 'B', 'S', 'H']), x0 + 12, b.gy - 7);
  },
  pitplats(b) {
    b.ground(3);
    const x0 = b.x, g = 11;
    b.fill(x0 + 1, b.gy - 1, 3, 1, T.PLAT);
    b.fill(x0 + 5, b.gy - 3, 3, 1, T.PLAT);
    b.fill(x0 + 8, b.gy - 1, 3, 1, T.PLAT);
    b.gap(g); b.air(x0 + 6);
    b.ground(5);
  },
  movers(b) {
    b.ground(3);
    const x0 = b.x, g = 15;
    b.platforms.push({ x: (x0 + 1) * TS, y: (b.gy) * TS, w: 3 * TS, dx: 4 * TS, dy: 0, period: 3.2, phase: 0 });
    b.platforms.push({ x: (x0 + 7) * TS, y: (b.gy - 1) * TS, w: 3 * TS, dx: 0, dy: -4 * TS, period: 2.6, phase: 1 });
    b.platforms.push({ x: (x0 + 11) * TS, y: (b.gy) * TS, w: 3 * TS, dx: 2 * TS, dy: 0, period: 2.4, phase: 2 });
    if (b.r() < 0.5) b.e('bat', x0 + 7, 3);
    b.gap(g);
    b.ground(5);
  },
  crates(b) {
    const x0 = b.x; b.ground(14);
    b.fill(x0 + 4, b.gy - 2, 2, 2, T.BREAK);
    b.fill(x0 + 9, b.gy - 3, 1, 3, T.BREAK);
    b.item(b.pick(['M', 'L', 'F', 'R', 'H']), x0 + 9, b.gy - 1);
    b.enemy(x0 + 12);
  },
  secret(b, warp = false) {
    const x0 = b.x; b.ground(16);
    // a rock mound with a hidden pocket; front face is breakable secret wall.
    // 3 tiles (48 px) tall: the lowest jump apex (anvil, 318^2 / (2 * 900) = 56 px) must clear it
    b.fill(x0 + 6, b.gy - 3, 6, 3, T.SOLID);
    b.fill(x0 + 8, b.gy - 2, 3, 2, T.AIR);
    b.fill(x0 + 7, b.gy - 2, 1, 2, T.SECRET);
    if (warp) b.spawns.push({ type: 'warp', x: (x0 + 9) * TS + 8, y: b.gy * TS });
    else { b.item('U', x0 + 9, b.gy - 1); b.item('S', x0 + 10, b.gy - 1); }
    b.secrets.push(x0 + 7);
    b.enemy(x0 + 14, b.gy);
    b.enemy(x0 + 9, b.gy - 3);
  },
  buildings(b) {
    const x0 = b.x; b.ground(24);
    for (const bx of [x0 + 2, x0 + 13]) {
      const bw = 8, bh = 8;
      b.deco.push({ kind: 'building', x: bx * TS, y: (b.gy - bh) * TS, w: bw * TS, h: bh * TS });
      b.fill(bx, b.gy - 4, bw, 1, T.PLAT);
      b.fill(bx, b.gy - bh, bw, 1, T.PLAT);
      b.e('window', bx + 2, b.gy - 5); b.e('window', bx + 6, b.gy - 1 - bh + 2);
      if (b.r() < 0.5) b.e('gunner', bx + 4, b.gy - bh);
    }
    b.hazards.push({ type: 'debris', x: (x0 + 6) * TS, w: 14 * TS });
    b.enemy(x0 + 11);
  },
  turrets(b) {
    const x0 = b.x; b.ground(16);
    b.fill(x0 + 6, b.gy - 3, 2, 3, T.METAL);
    b.e('turret', x0 + 7, b.gy - 3);
    b.e('mine', x0 + 3); b.e('mine', x0 + 11);
    b.enemy(x0 + 13);
    if (b.theme !== 'jungle') b.e('turret', x0 + 14, 2, { ceiling: true });
  },
  lasers(b) {
    const x0 = b.x; b.ground(15);
    b.hazards.push({ type: 'laser', x: (x0 + 4) * TS + 6, top: (b.gy - 7) * TS, bot: b.gy * TS, on: 1.2, off: 1.4, phase: 0 });
    b.hazards.push({ type: 'laser', x: (x0 + 9) * TS + 6, top: (b.gy - 7) * TS, bot: b.gy * TS, on: 1.2, off: 1.4, phase: 1.3 });
    b.fill(x0 + 6, b.gy - 3, 2, 1, T.PLAT);
    b.enemy(x0 + 13);
  },
  convoy(b) {
    const x0 = b.x; b.ground(30);
    b.e('buggy', x0 + 26, b.gy); b.e('buggy', x0 + 29, b.gy, { delay: 2.5 });
    b.fill(x0 + 12, b.gy - 2, 6, 2, T.SOLID);
    b.e('mortar', x0 + 15, b.gy - 2);
    b.air(x0 + 20);
  },
  dune(b) {
    const x0 = b.x; b.ground(4); b.gy -= 1; b.ground(4); b.gy -= 1; b.ground(6); b.e('mortar', b.x - 3, b.gy); b.gy += 1; b.ground(4); b.gy += 1; b.ground(4);
    b.e('buggy', x0 + 20, b.gy);
  },
  icefield(b) {
    const x0 = b.x; b.ground(20, T.ICE);
    b.fill(x0 + 5, 2, 10, 2, T.SOLID);
    for (const ix of [x0 + 6, x0 + 9, x0 + 12]) b.hazards.push({ type: 'icicle', x: ix * TS + 8, y: 4 * TS });
    b.e('roller', x0 + 19); b.enemy(x0 + 15);
  },
  iceplats(b) {
    b.ground(3, T.ICE);
    const x0 = b.x;
    b.fill(x0 + 1, b.gy, 3, 1, T.ICE); b.fill(x0 + 6, b.gy - 2, 3, 1, T.ICE); b.fill(x0 + 11, b.gy - 1, 3, 1, T.ICE);
    b.gap(15); b.air(x0 + 8);
    b.ground(5, T.ICE);
  },
  conveyor(b) {
    const x0 = b.x;
    b.ground(3); b.ground(8, T.CONV_R); b.ground(3); b.ground(8, T.CONV_L); b.ground(3);
    b.hazards.push({ type: 'crusher', x: (x0 + 6) * TS, w: 2 * TS, top: 2 * TS, bot: b.gy * TS, period: 2.6, phase: 0 });
    b.hazards.push({ type: 'crusher', x: (x0 + 17) * TS, w: 2 * TS, top: 2 * TS, bot: b.gy * TS, period: 2.6, phase: 1.3 });
    b.enemy(x0 + 12); b.air(x0 + 20);
  },
  acid(b) {
    b.ground(3);
    const x0 = b.x;
    for (let i = 0; i < 10; i++) { b.col(x0 + i, b.gy + 1); b.set(x0 + i, b.gy + 1, T.ACID); }
    b.fill(x0 + 2, b.gy - 2, 3, 1, T.PLAT); b.fill(x0 + 6, b.gy - 3, 3, 1, T.PLAT);
    b.x += 10; b.ground(6);
    b.e('mutant', x0 + 13); b.e('crawler', x0 + 6, 2);
  },
  void(b) {
    const x0 = b.x;
    b.ground(5); b.gap(4); b.gy -= 1; b.ground(4); b.gap(4); b.gy += 1; b.ground(6);
    b.e('jetpack', x0 + 10, b.gy - 6); b.enemy(x0 + 20);
  },
  tunnel(b) {
    const x0 = b.x; b.ground(18);
    b.fill(x0 + 2, 2, 14, 3, T.SOLID);
    b.e('crawler', x0 + 6, 5, { ceiling: true }); b.e('crawler', x0 + 12, 5, { ceiling: true });
    b.e('bat', x0 + 9, 5); b.enemy(x0 + 15);
  },
  cp(b) { b.ground(2); b.cp(); b.ground(3); },
  arena(b) {
    b.ground(3);
    b.arenaX = b.x * TS;
    b.ground(24);
    b.fill(b.x, 0, 2, b.h, T.METAL);
    b.x += 2;
  },
};

const PLANS = [
  ['start', 'flat', 'gap', 'plats', 'crates', 'cp', 'steps', 'flat', 'secret', 'gap', 'cp', 'pitplats', 'flat', 'plats', 'cp', 'arena'],
  ['start', 'flat', 'buildings', 'gap', 'cp', 'buildings', 'crates', 'steps', 'cp', 'secret', 'buildings', 'gap', 'flat', 'cp', 'arena'],
  ['start', 'flat', 'movers', 'tunnel', 'cp', 'gap', 'movers', 'crates', 'secret', 'cp', 'tunnel', 'movers', 'plats', 'cp', 'arena'],
  ['start', 'flat', 'turrets', 'lasers', 'cp', 'steps', 'turrets', 'crates', 'cp', 'lasers', 'secret', 'turrets', 'gap', 'cp', 'arena'],
  ['start', 'flat', 'convoy', 'dune', 'cp', 'gap', 'convoy', 'secret', 'cp', 'dune', 'plats', 'convoy', 'cp', 'arena'],
  ['start', 'icefield', 'iceplats', 'flat', 'cp', 'icefield', 'warp', 'gap', 'cp', 'iceplats', 'icefield', 'steps', 'cp', 'arena'],
  ['start', 'conveyor', 'flat', 'turrets', 'cp', 'conveyor', 'crates', 'gap', 'cp', 'secret', 'conveyor', 'plats', 'cp', 'arena'],
  ['start', 'flat', 'acid', 'tunnel', 'cp', 'acid', 'crates', 'plats', 'cp', 'secret', 'acid', 'flat', 'cp', 'arena'],
  ['start', 'void', 'flat', 'movers', 'cp', 'void', 'turrets', 'void', 'cp', 'secret', 'movers', 'void', 'cp', 'arena'],
  ['start', 'flat', 'lasers', 'conveyor', 'cp', 'turrets', 'acid', 'icefield', 'cp', 'void', 'secret', 'buildings', 'cp', 'movers', 'flat', 'cp', 'arena'],
];

export function buildLevel(idx) {
  if (idx === 'bonus') return buildBonus();
  const theme = LEVEL_THEMES[idx];
  const b = new Builder(idx, theme);
  for (const c of PLANS[idx]) {
    if (c === 'warp') CH.secret(b, true);
    else CH[c](b);
    // guarantee weapon pods regularly
    if (c === 'flat' || c === 'gap') { if (b.r() < 0.55) b.pod(b.x - 4); }
  }
  const w = b.x;
  const tiles = new Uint8Array(w * b.h);
  for (let y = 0; y < b.h; y++) for (let x = 0; x < w; x++) tiles[y * w + x] = b.tiles[y * b.maxW + x];
  if (THEMES[theme].ceil) for (let x = 0; x < w; x++) { if (!tiles[x]) tiles[x] = T.SOLID; if (!tiles[w + x] && x % 7 !== 3) tiles[w + x] = T.SOLID; }
  b.spawns.sort((a, c) => a.x - c.x);
  return {
    idx, theme, w, h: b.h, tiles, spawns: b.spawns, checkpoints: b.checkpoints, platforms: b.platforms, hazards: b.hazards, deco: b.deco,
    arenaX: b.arenaX, boss: BOSSES[idx], gravity: idx === 8 ? 0.55 : 1, startX: 3 * TS, startY: 11 * TS,
  };
}

function buildBonus() {
  const b = new Builder(99, 'bonus');
  b.pool = [];
  b.ground(6);
  const x0 = b.x;
  b.ground(60);
  for (let i = 0; i < 9; i++) b.fill(x0 + 2 + i * 6, b.gy - 3 - (i % 3) * 2, 3, 1, T.PLAT);
  for (let i = 0; i < 56; i += 2) b.item('G', x0 + i + 1, b.gy - 1 - ((i / 2) % 4 === 0 ? 4 : 0));
  for (let i = 0; i < 9; i++) b.item('G', x0 + 3 + i * 6, b.gy - 4 - (i % 3) * 2);
  b.item('U', x0 + 56, b.gy - 6); b.item('U', x0 + 30, b.gy - 8);
  b.fill(b.x, 0, 2, b.h, T.METAL); b.x += 2;
  const w = b.x;
  const tiles = new Uint8Array(w * b.h);
  for (let y = 0; y < b.h; y++) for (let x = 0; x < w; x++) tiles[y * w + x] = b.tiles[y * b.maxW + x];
  for (let x = 0; x < w; x++) tiles[x] = T.SOLID;
  return { idx: 'bonus', theme: 'bonus', w, h: b.h, tiles, spawns: b.spawns, checkpoints: [], platforms: [], hazards: [], deco: [], arenaX: null, boss: null, gravity: 1, startX: 3 * TS, startY: 11 * TS, timer: 30 };
}
