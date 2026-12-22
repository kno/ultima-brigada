// Themes, tiles, parallax backgrounds and the level builder for the 10 levels (+ hidden bonus).
import { makeCanvas, ditherBands, rng, shade, W, H } from './gfx.js';

export const TS = 16;
export const T = { AIR: 0, SOLID: 1, PLAT: 2, SPIKE: 3, ICE: 4, CONV_L: 5, CONV_R: 6, BREAK: 7, ACID: 8, SECRET: 9, METAL: 10 };
export const isSolid = t => t === 1 || t === 4 || t === 5 || t === 6 || t === 7 || t === 9 || t === 10;

export const THEMES = {
  jungle: { sky: ['#0d2b2a', '#14504a', '#2a7d5f', '#8fcf8a'], far: '#1f5a4a', mid: '#123b30', top: '#56c23a', top2: '#8ee05a', body: '#6b4a2b', body2: '#54381f', dark: '#2e1d10', plat: '#8a5a2b', ceil: false },
  city: { sky: ['#1a1030', '#4a1f4a', '#a8423c', '#f08a3c'], far: '#2a1a3a', mid: '#1a1226', top: '#8d8d96', top2: '#b5b5bd', body: '#5d5a66', body2: '#4a4752', dark: '#26242c', plat: '#7a6a5a', ceil: false },
  cave: { sky: ['#07050f', '#140d26', '#24163f', '#2c1b4d'], far: '#1c1235', mid: '#110a22', top: '#8a6fd1', top2: '#c4a8ff', body: '#3d2f5c', body2: '#322649', dark: '#1a1229', plat: '#6a55a0', ceil: true },
  base: { sky: ['#050a18', '#0c1a33', '#18304f', '#2e4a6a'], far: '#14243a', mid: '#0c1628', top: '#7d8a6a', top2: '#a3b08a', body: '#4a5240', body2: '#3c4334', dark: '#20251a', plat: '#6a7380', ceil: false },
  desert: { sky: ['#ff9a3c', '#ffb85a', '#ffd88a', '#fff0c0'], far: '#d88a4a', mid: '#b5643a', top: '#f0c070', top2: '#ffe0a0', body: '#c98a4a', body2: '#b07438', dark: '#6a4020', plat: '#9a6a3a', ceil: false },
  snow: { sky: ['#9fc4e8', '#c4dcf2', '#e2eefa', '#f6fbff'], far: '#8aa8c8', mid: '#5f7f9f', top: '#f4fbff', top2: '#ffffff', body: '#7f97b0', body2: '#6a8099', dark: '#3a4a5c', plat: '#a07a50', ceil: false },
  factory: { sky: ['#140806', '#2a1008', '#40180a', '#5a2610'], far: '#2a1410', mid: '#1a0c08', top: '#9a8a7a', top2: '#c8b8a0', body: '#5a4a40', body2: '#4a3c34', dark: '#241a14', plat: '#8a6a3a', ceil: true },
  lab: { sky: ['#04120f', '#08221c', '#0e3a2e', '#145040'], far: '#0e2a24', mid: '#081a16', top: '#c8d8d8', top2: '#ffffff', body: '#6a7a80', body2: '#56646a', dark: '#2a3236', plat: '#7a9aa0', ceil: true },
  space: { sky: ['#000004', '#04040f', '#0a0a22', '#120f33'], far: '#2a2050', mid: '#161230', top: '#a0a8c0', top2: '#e0e8ff', body: '#505870', body2: '#40465a', dark: '#1e2230', plat: '#6a7aa0', ceil: true },
  fortress: { sky: ['#0a0204', '#2a0610', '#5a0c18', '#a0201c'], far: '#3a0a12', mid: '#200408', top: '#8a5a5a', top2: '#c08080', body: '#4a2a30', body2: '#3a2026', dark: '#1a0c10', plat: '#7a4a3a', ceil: true },
  bonus: { sky: ['#2a1a00', '#5a3a00', '#9a6a10', '#e0b040'], far: '#6a4a10', mid: '#3a2808', top: '#ffd84a', top2: '#fff0a0', body: '#b08020', body2: '#906818', dark: '#4a3408', plat: '#e0b040', ceil: true },
};
export const LEVEL_THEMES = ['jungle', 'city', 'cave', 'base', 'desert', 'snow', 'factory', 'lab', 'space', 'fortress'];

// ---------------- Tile sprites ----------------
const tileCache = {};
function px(g, x, y, c, w = 1, h = 1) { g.fillStyle = c; g.fillRect(x, y, w, h); }

export function tileSet(themeKey) {
  if (tileCache[themeKey]) return tileCache[themeKey];
  const th = THEMES[themeKey];
  const r = rng(themeKey.length * 977 + themeKey.charCodeAt(0));
  const mk = fn => { const [c, g] = makeCanvas(TS, TS); fn(g); return c; };
  const body = v => mk(g => {
    px(g, 0, 0, th.body, 16, 16);
    for (let i = 0; i < 14; i++) px(g, Math.floor(r() * 16), Math.floor(r() * 16), i % 2 ? th.body2 : th.dark, 1 + (r() < 0.3 ? 1 : 0), 1);
    if (themeKey === 'city' || themeKey === 'base' || themeKey === 'factory' || themeKey === 'space' || themeKey === 'lab' || themeKey === 'fortress') {
      px(g, 0, 0, th.body2, 16, 1); px(g, 0, 8, th.body2, 16, 1); px(g, v ? 4 : 11, 0, th.dark, 1, 8); px(g, v ? 12 : 3, 8, th.dark, 1, 8);
    }
  });
  const top = mk(g => {
    g.drawImage(body(0), 0, 0);
    px(g, 0, 0, th.top, 16, 4);
    px(g, 0, 0, th.top2, 16, 1);
    for (let x = 0; x < 16; x += 2) px(g, x, 4, th.top, 1, 1 + Math.floor(r() * 3));
    if (themeKey === 'jungle') for (let x = 1; x < 16; x += 5) px(g, x, -0, th.top2, 1, 1);
  });
  const plat = mk(g => {
    px(g, 0, 0, th.plat, 16, 5); px(g, 0, 0, shade(th.plat, 0.3), 16, 1); px(g, 0, 4, shade(th.plat, -0.4), 16, 1);
    px(g, 2, 5, shade(th.plat, -0.3), 2, 3); px(g, 12, 5, shade(th.plat, -0.3), 2, 3);
  });
  const spike = mk(g => {
    for (let i = 0; i < 4; i++) {
      for (let y = 0; y < 8; y++) { const w = Math.floor((y + 1) / 2); px(g, i * 4 + 2 - w, 8 + y, y < 2 ? '#fff' : '#b8bcc8', w * 2 || 1, 1); }
    }
    px(g, 0, 15, '#555', 16, 1);
  });
  const ice = mk(g => {
    px(g, 0, 0, '#9fe4ff', 16, 16); px(g, 0, 0, '#e8fbff', 16, 3);
    for (let i = 0; i < 4; i++) px(g, 2 + i * 4, 4 + (i % 2) * 3, '#ffffff', 2, 1);
    px(g, 0, 12, '#6ab8e0', 16, 4);
  });
  const conv = dir => [0, 1, 2, 3].map(f => mk(g => {
    px(g, 0, 0, '#2a2a30', 16, 16); px(g, 0, 0, '#5a5a66', 16, 5);
    for (let x = 0; x < 20; x += 5) { const xx = ((x + (dir > 0 ? f : -f) * 1.25) % 20 + 20) % 20 - 2; px(g, xx, 1, '#ffcc33', 2, 3); }
    px(g, 3, 9, '#777', 4, 4); px(g, 10, 9, '#777', 4, 4); px(g, 4 + (f % 2), 10, '#333', 2, 2); px(g, 11 + (f % 2), 10, '#333', 2, 2);
  }));
  const brk = mk(g => {
    px(g, 0, 0, '#9a6a3a', 16, 16); px(g, 0, 0, '#c8945a', 16, 1); px(g, 0, 0, '#c8945a', 1, 16);
    px(g, 15, 0, '#5a3a1a', 1, 16); px(g, 0, 15, '#5a3a1a', 16, 1);
    px(g, 2, 2, '#5a3a1a', 12, 1); px(g, 2, 13, '#5a3a1a', 12, 1);
    for (let i = 2; i < 14; i++) { px(g, i, i, '#7a4a22'); px(g, 15 - i, i, '#7a4a22'); }
  });
  const secret = mk(g => { g.drawImage(body(1), 0, 0); px(g, 7, 3, th.dark, 1, 4); px(g, 8, 7, th.dark, 1, 3); px(g, 6, 10, th.dark, 1, 3); });
  const acid = [0, 1, 2, 3].map(f => mk(g => {
    px(g, 0, 0, '#3aff6a', 16, 16); px(g, 0, 0, '#a8ffb0', 16, 2);
    for (let i = 0; i < 4; i++) px(g, (i * 5 + f * 2) % 16, 4 + ((i + f) % 3) * 3, '#1ab84a', 2, 2);
  }));
  const metal = mk(g => {
    px(g, 0, 0, '#6a7080', 16, 16); px(g, 0, 0, '#9aa0b0', 16, 1); px(g, 0, 0, '#9aa0b0', 1, 16);
    px(g, 15, 0, '#3a3e48', 1, 16); px(g, 0, 15, '#3a3e48', 16, 1);
    px(g, 3, 3, '#3a3e48', 2, 2); px(g, 11, 3, '#3a3e48', 2, 2); px(g, 3, 11, '#3a3e48', 2, 2); px(g, 11, 11, '#3a3e48', 2, 2);
  });
  tileCache[themeKey] = { top, body: [body(0), body(1)], plat, spike, ice, convL: conv(-1), convR: conv(1), brk, secret, acid, metal };
  return tileCache[themeKey];
}

// ---------------- Parallax backgrounds ----------------
const bgCache = {};
export function backgrounds(themeKey) {
  if (bgCache[themeKey]) return bgCache[themeKey];
  const th = THEMES[themeKey];
  const r = rng(themeKey.charCodeAt(1) * 131 + 7);
  const [sky, gs] = makeCanvas(W, H);
  ditherBands(gs, 0, 0, W, H, th.sky);
  const [far, gf] = makeCanvas(512, H);
  const [mid, gm] = makeCanvas(512, H);
  const p = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const wrapRect = (g, x, y, w, h, c) => { p(g, x, y, w, h, c); if (x + w > 512) p(g, x - 512, y, w, h, c); };
  const hills = (g, base, amp, c, freq, jag = 0) => {
    for (let x = 0; x < 512; x++) {
      const y = base - amp * (0.5 + 0.5 * Math.sin(x / 512 * Math.PI * 2 * freq)) - amp * 0.4 * Math.sin(x / 512 * Math.PI * 2 * freq * 2.7 + 1) - (jag ? (x % jag < jag / 2 ? x % jag : jag - x % jag) : 0);
      p(g, x, Math.floor(y), 1, H - Math.floor(y), c);
    }
  };
  switch (themeKey) {
    case 'jungle': {
      hills(gf, 150, 40, th.far, 3); hills(gf, 175, 25, shade(th.far, -0.2), 5);
      for (let i = 0; i < 14; i++) {
        const x = Math.floor(r() * 512), w = 6 + Math.floor(r() * 6);
        wrapRect(gm, x, 40, w, H, th.mid); wrapRect(gm, x + 1, 40, 1, H, shade(th.mid, 0.15));
        for (let k = 0; k < 6; k++) { const cx = x + w / 2 + (r() - 0.5) * 40, cy = 30 + r() * 40, rr = 12 + r() * 14; gm.fillStyle = shade(th.mid, r() * 0.1); gm.beginPath(); gm.arc(cx, cy, rr, 0, 7); gm.fill(); }
        for (let v = 0; v < 3; v++) { const vx = x + r() * 40 - 20; wrapRect(gm, vx, 40, 1, 40 + r() * 80, '#1e5a2a'); }
      }
      p(gm, 0, 0, 512, 34, th.mid);
      break;
    }
    case 'city': {
      for (let i = 0; i < 30; i++) {
        const x = Math.floor(r() * 512), w = 18 + Math.floor(r() * 26), h = 40 + Math.floor(r() * 90);
        wrapRect(gf, x, H - h - 20, w, h + 20, th.far);
        for (let wy = H - h - 14; wy < H - 30; wy += 8) for (let wx = x + 3; wx < x + w - 3; wx += 6) if (r() < 0.25) wrapRect(gf, wx, wy, 2, 3, r() < 0.5 ? '#ffb347' : '#5a3a5a');
      }
      for (let i = 0; i < 9; i++) {
        const x = Math.floor(r() * 512), w = 36 + Math.floor(r() * 30), h = 60 + Math.floor(r() * 70);
        // broken top
        for (let k = 0; k < w; k++) wrapRect(gm, x + k, H - h + Math.floor(Math.abs(Math.sin(k * 0.3 + i)) * 14), 1, h, th.mid);
        for (let wy = H - h + 18; wy < H - 20; wy += 12) for (let wx = x + 4; wx < x + w - 6; wx += 9) wrapRect(gm, wx, wy, 4, 6, r() < 0.15 ? '#ff7a3a' : '#0b0812');
      }
      break;
    }
    case 'cave': {
      for (let i = 0; i < 40; i++) { const x = r() * 512, h = 20 + r() * 50, w = 4 + r() * 8; gf.fillStyle = th.far; gf.beginPath(); gf.moveTo(x, 0); gf.lineTo(x + w, 0); gf.lineTo(x + w / 2, h); gf.fill(); }
      for (let i = 0; i < 18; i++) { const x = r() * 512, h = 10 + r() * 30, w = 6 + r() * 8; gf.fillStyle = '#5a3f9a'; gf.beginPath(); gf.moveTo(x, H - 30); gf.lineTo(x + w / 2, H - 30 - h); gf.lineTo(x + w, H - 30); gf.fill(); p(gf, x + w / 2, H - 30 - h + 3, 1, h / 2, '#c4a8ff'); }
      hills(gm, 200, 20, th.mid, 4);
      for (let i = 0; i < 25; i++) { const x = r() * 512, h = 30 + r() * 60, w = 8 + r() * 14; gm.fillStyle = th.mid; gm.beginPath(); gm.moveTo(x, 0); gm.lineTo(x + w, 0); gm.lineTo(x + w / 2, h); gm.fill(); }
      break;
    }
    case 'base': {
      for (let i = 0; i < 60; i++) p(gs, Math.floor(r() * W), Math.floor(r() * 100), 1, 1, '#cfe0ff');
      hills(gf, 170, 30, th.far, 2);
      for (let i = 0; i < 5; i++) { const x = Math.floor(r() * 512); wrapRect(gf, x, 80, 2, 100, '#22344e'); for (let k = 0; k < 6; k++) wrapRect(gf, x - 6 + k, 80 + k * 14, 14 - 2 * k, 1, '#22344e'); wrapRect(gf, x, 78, 2, 2, '#ff3a3a'); }
      for (let i = 0; i < 6; i++) { const x = Math.floor(r() * 512), w = 50 + Math.floor(r() * 40); wrapRect(gm, x, 150, w, 70, th.mid); wrapRect(gm, x + 6, 140, w - 12, 10, th.mid); for (let k = 0; k < w; k += 12) wrapRect(gm, x + k + 3, 160, 6, 3, '#ffd23f'); }
      for (let x = 0; x < 512; x += 8) { p(gm, x, 168, 1, 40, '#2a3a50'); }
      p(gm, 0, 170, 512, 1, '#2a3a50'); p(gm, 0, 180, 512, 1, '#2a3a50');
      break;
    }
    case 'desert': {
      gs.fillStyle = '#fff6d8'; gs.beginPath(); gs.arc(300, 50, 22, 0, 7); gs.fill();
      gs.fillStyle = '#ffe9a0'; gs.beginPath(); gs.arc(300, 50, 28, 0, 7); gs.globalAlpha = 0.3; gs.fill(); gs.globalAlpha = 1;
      hills(gf, 175, 30, th.far, 2); hills(gf, 190, 18, shade(th.far, -0.1), 4);
      for (let i = 0; i < 4; i++) { const x = Math.floor(r() * 512), w = 40 + Math.floor(r() * 50), h = 40 + Math.floor(r() * 40); wrapRect(gm, x, H - h - 10, w, h + 10, th.mid); wrapRect(gm, x - 4, H - h - 10, w + 8, 6, shade(th.mid, 0.1)); for (let k = 0; k < 3; k++) wrapRect(gm, x + 3, H - h + k * 10, w - 6, 1, shade(th.mid, -0.15)); }
      break;
    }
    case 'snow': {
      for (let i = 0; i < 6; i++) {
        const cx = r() * 512, hh = 70 + r() * 60, ww = 80 + r() * 60;
        for (let x = -ww; x < ww; x++) { const y = H - 30 - hh * (1 - Math.abs(x) / ww); const xx = Math.floor(cx + x); p(gf, (xx + 512) % 512, Math.floor(y), 1, H, th.far); if (Math.abs(x) < ww * 0.3) p(gf, (xx + 512) % 512, Math.floor(y), 1, 6 + (xx % 3), '#ffffff'); }
      }
      for (let i = 0; i < 22; i++) {
        const x = Math.floor(r() * 512), h = 30 + Math.floor(r() * 30);
        for (let k = 0; k < h; k++) { const w = Math.floor(k / 2.2) + 1; wrapRect(gm, x - w, H - 30 - h + k, w * 2 + 1, 1, k % 6 < 2 ? '#e8f4ff' : th.mid); }
        wrapRect(gm, x, H - 30, 2, 10, '#4a3a2a');
      }
      break;
    }
    case 'factory': {
      for (let i = 0; i < 8; i++) { const x = Math.floor(r() * 512), w = 10 + Math.floor(r() * 10), h = 60 + Math.floor(r() * 80); wrapRect(gf, x, H - h, w, h, th.far); wrapRect(gf, x - 2, H - h, w + 4, 4, shade(th.far, 0.15)); }
      for (let i = 0; i < 6; i++) { const y = 40 + Math.floor(r() * 120); p(gm, 0, y, 512, 6, th.mid); p(gm, 0, y + 1, 512, 1, shade(th.mid, 0.2)); }
      for (let i = 0; i < 6; i++) { const x = r() * 512, y = 60 + r() * 100, rr = 12 + r() * 14; gm.fillStyle = shade(th.mid, 0.08); gm.beginPath(); gm.arc(x, y, rr, 0, 7); gm.fill(); gm.fillStyle = th.mid; gm.beginPath(); gm.arc(x, y, rr * 0.4, 0, 7); gm.fill(); for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283; p(gm, x + Math.cos(a) * rr - 2, y + Math.sin(a) * rr - 2, 4, 4, shade(th.mid, 0.08)); } }
      break;
    }
    case 'lab': {
      for (let x = 0; x < 512; x += 32) { p(gf, x, 30, 30, 140, th.far); p(gf, x + 2, 32, 26, 20, '#0a3a30'); p(gf, x + 4, 34, 6, 2, '#3aff9a'); }
      for (let i = 0; i < 7; i++) {
        const x = Math.floor(r() * 470);
        p(gm, x, 90, 26, 90, th.mid); p(gm, x + 3, 96, 20, 70, '#1aa070'); p(gm, x + 3, 96, 20, 70 * 0.2, '#3affb0');
        p(gm, x + 9, 120, 8, 14, '#0a5a3a'); p(gm, x + 11, 116, 4, 4, '#0a5a3a');
        for (let b = 0; b < 4; b++) p(gm, x + 5 + Math.floor(r() * 16), 100 + Math.floor(r() * 60), 2, 2, '#c8ffe8');
        p(gm, x - 2, 86, 30, 6, '#4a5a60'); p(gm, x - 2, 166, 30, 14, '#4a5a60');
      }
      break;
    }
    case 'space': {
      for (let i = 0; i < 140; i++) p(gs, Math.floor(r() * W), Math.floor(r() * H), 1, 1, r() < 0.2 ? '#ffe8a0' : '#ffffff');
      gs.fillStyle = '#5a3aa0'; gs.beginPath(); gs.arc(90, 70, 34, 0, 7); gs.fill();
      gs.fillStyle = '#7a5ad0'; gs.beginPath(); gs.arc(84, 64, 26, 0, 7); gs.fill();
      gs.strokeStyle = '#c8b0ff'; gs.beginPath(); gs.ellipse(90, 70, 56, 9, -0.3, 0, 7); gs.stroke();
      for (let x = 0; x < 512; x += 64) { p(gf, x, 0, 10, H, th.far); p(gf, x, 60, 64, 6, th.far); p(gf, x, 150, 64, 6, th.far); }
      for (let x = 0; x < 512; x += 128) { p(gm, x, 0, 18, H, th.mid); p(gm, x + 18, 0, 110, 26, th.mid); for (let k = 0; k < 6; k++) p(gm, x + 4, 40 + k * 26, 10, 2, '#ff4a6a'); }
      break;
    }
    case 'fortress': {
      for (let i = 0; i < 7; i++) { const x = Math.floor(r() * 512), w = 20 + Math.floor(r() * 20), h = 80 + Math.floor(r() * 90); wrapRect(gf, x, H - h, w, h, th.far); for (let k = 0; k < w; k += 4) wrapRect(gf, x + k, H - h - 6 - (k % 8), 2, 8, th.far); wrapRect(gf, x + w / 2 - 2, H - h + 20, 4, 6, '#ff3a1a'); }
      for (let i = 0; i < 8; i++) { let x = r() * 512, y = H; gm.strokeStyle = th.mid; gm.lineWidth = 6 + r() * 6; gm.beginPath(); gm.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 60; y -= 25 + r() * 15; gm.lineTo(x, y); } gm.stroke(); }
      gm.lineWidth = 1;
      break;
    }
    case 'bonus': {
      for (let i = 0; i < 40; i++) { const x = Math.floor(r() * 512), y = Math.floor(r() * 180); p(gf, x, y, 3, 3, '#ffd84a'); p(gf, x + 1, y - 1, 1, 5, '#fff0a0'); p(gf, x - 1, y + 1, 5, 1, '#fff0a0'); }
      for (let x = 0; x < 512; x += 48) { p(gm, x, 40, 16, H, th.mid); p(gm, x + 2, 40, 2, H, '#6a5010'); }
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
  ground(n, t = T.SOLID) { for (let i = 0; i < n; i++) { this.col(this.x + i, this.gy, T.SOLID); if (t !== T.SOLID) this.set(this.x + i, this.gy, t); } this.x += n; }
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
    // a rock mound with a hidden pocket; front face is breakable secret wall
    b.fill(x0 + 6, b.gy - 4, 6, 4, T.SOLID);
    b.fill(x0 + 8, b.gy - 3, 3, 3, T.AIR);
    b.fill(x0 + 7, b.gy - 3, 1, 3, T.SECRET);
    if (warp) b.spawns.push({ type: 'warp', x: (x0 + 9) * TS + 8, y: b.gy * TS });
    else { b.item('U', x0 + 9, b.gy - 1); b.item('S', x0 + 10, b.gy - 1); }
    b.secrets.push(x0 + 7);
    b.enemy(x0 + 14, b.gy);
    b.enemy(x0 + 9, b.gy - 4);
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
