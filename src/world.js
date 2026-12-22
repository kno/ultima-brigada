// The running level: physics, collisions, spawns, hazards, camera, boss arena, rendering and HUD.
import { ctx, W as SW, H as SH, S, OUTLINE, rect, text, drawSprite, drawArt, ART, flipped, makeCanvas, sprite, shade, panel, heart, dot, rr, ell, circ, cap, poly, ball } from './gfx.js';
import { sfx, playSong, song } from './audio.js';
import { buildLevel, tileSet, backgrounds, THEMES, TS, T, isSolid } from './level.js';
import { Player } from './player.js';
import { EBullet, Particle } from './projectiles.js';
import { createEnemy, createBoss, Item, Warp, ITEM_NAMES } from './entity.js';
import { CHARS, WEAPONS, LEVELS, BONUS_LEVEL } from './data.js';

const BASE_GRAV = 900;

// Seamless ground textures cut from the illustrated terrain block (mirrored copies hide seams).
const groundCache = {};
const TOP_W = 96, BODY_W = 64; // world units covered by one (unmirrored) texture half
function groundArt(theme) {
  if (theme in groundCache) return groundCache[theme];
  const img = ART['ground_' + theme];
  if (!img) { groundCache[theme] = null; return null; }
  const x0 = Math.round(img.width * 0.08), cw = Math.round(img.width * 0.84);
  const topH = Math.round(img.height * 0.34);
  const bodyY = Math.round(img.height * 0.4), bodyH = Math.round(img.height * 0.5);
  const [top, gt] = makeCanvas(cw * 2, topH);
  gt.drawImage(img, x0, 0, cw, topH, 0, 0, cw, topH);
  gt.save(); gt.translate(cw * 2, 0); gt.scale(-1, 1); gt.drawImage(img, x0, 0, cw, topH, 0, 0, cw, topH); gt.restore();
  const [body, gb] = makeCanvas(cw * 2, bodyH * 2);
  for (const [fx, fy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    gb.save(); gb.translate(fx < 0 ? cw * 2 : 0, fy < 0 ? bodyH * 2 : 0); gb.scale(fx, fy);
    gb.drawImage(img, x0, bodyY, cw, bodyH, 0, 0, cw, bodyH); gb.restore();
  }
  // average body color as an opaque underlay so transparent pixels never show the backdrop
  const [, gp] = makeCanvas(1, 1);
  gp.drawImage(img, x0, bodyY, cw, bodyH, 0, 0, 1, 1);
  const [r, g, b] = gp.getImageData(0, 0, 1, 1).data;
  const base = `rgb(${r * 0.7 | 0},${g * 0.7 | 0},${b * 0.7 | 0})`;
  groundCache[theme] = { top, body, base, topH: TOP_W * topH / cw, bodyH: BODY_W * bodyH / cw };
  return groundCache[theme];
}

const leaf = (g, x, y, a, l, c) => { g.save(); g.translate(x, y); g.rotate(a); ell(g, 0, -l / 2, l * 0.28, l / 2, c); g.restore(); };
// Ground decoration art: [w, h, draw(g, variant)]
const DECO_ART = {
  bush: [22, 12, (g, v) => { const c = v === 2 ? '#3f9a3a' : '#2f8a3a'; for (const [x, y, r] of [[5, 8, 5], [11, 5, 6.5], [17, 8, 5]]) { circ(g, x, y, r, c); circ(g, x - 1.5, y - 1.5, r * 0.6, '#5cc24a'); } }],
  tuft: [12, 7, g => { for (let i = -2; i <= 2; i++) leaf(g, 6 + i * 1.5, 7, i * 0.35, 6 - Math.abs(i), i % 2 ? '#4fb83e' : '#6fd04a'); }],
  mushroom: [12, 12, (g, v) => { rr(g, 4.5, 6, 3, 6, 1.5, '#f4ead8'); ell(g, 6, 6, 6, 4.5, v === 1 ? '#e0a020' : '#e8403a'); ell(g, 6, 5, 5, 3.4, v === 1 ? '#f4c040' : '#f45a4a'); circ(g, 3.5, 4, 1.1, '#fff'); circ(g, 7.5, 3, 1, '#fff'); circ(g, 9, 5.5, 0.8, '#fff'); }],
  flower: [8, 10, (g, v) => { cap(g, 4, 10, 4, 5, 0.5, '#3f9a3a'); leaf(g, 4, 9, 0.8, 3, '#4fb83e'); const c = ['#ffffff', '#ffd84a', '#ff8ab0'][v]; for (let i = 0; i < 5; i++) { const a = i * 1.256; circ(g, 4 + Math.cos(a) * 1.8, 4 + Math.sin(a) * 1.8, 1.4, c); } circ(g, 4, 4, 1.1, '#f2a020'); }],
  rock: [16, 10, () => {}],
  fence: [24, 12, g => { for (const x of [3, 12, 21]) { rr(g, x - 1.6, 1, 3.2, 11, 1, '#b07848'); poly(g, [x - 1.6, 1.5, x, -0.5, x + 1.6, 1.5], '#b07848'); } rr(g, 0, 4, 24, 2.2, 1, '#c08854'); rr(g, 0, 8, 24, 2.2, 1, '#c08854'); }],
  cactus: [12, 16, g => { rr(g, 4, 1, 4, 15, 2, '#5aa84a'); rr(g, 0.5, 5, 3, 6, 1.5, '#5aa84a'); rr(g, 8.5, 3, 3, 6, 1.5, '#5aa84a'); cap(g, 5, 3, 5, 14, 0.4, '#7cc864'); circ(g, 6, 1.5, 1.2, '#ff8ab0'); }],
  pine: [14, 20, g => { rr(g, 6, 15, 2, 5, 1, '#8a5432'); for (let k = 0; k < 3; k++) { poly(g, [0 + k, 16 - k * 5, 7, 3 - k * 3 + 6, 14 - k, 16 - k * 5], '#3a7a68'); ell(g, 7, 15 - k * 5, 5 - k, 1.2, '#ffffff'); } }],
  snowbush: [18, 9, g => { for (const [x, y, r] of [[5, 6, 4.5], [10, 4, 5.5], [14, 6, 4]]) { circ(g, x, y, r, '#4a8a78'); ell(g, x, y - r * 0.6, r * 0.8, r * 0.4, '#ffffff'); } }],
  rubble: [18, 8, g => { rr(g, 0, 3, 8, 5, 1.5, '#8e88a0'); rr(g, 6, 1, 7, 7, 1.5, '#a8a2b8'); rr(g, 12, 4, 6, 4, 1.5, '#7a748c'); cap(g, 3, 2, 9, -1, 0.6, '#b07848'); }],
  cone: [8, 10, g => { poly(g, [1, 10, 4, 0, 7, 10], '#ff8a3a'); rr(g, 2.2, 4, 3.6, 1.6, 0.8, '#ffffff'); rr(g, 0, 9, 8, 1.5, 0.7, '#ff8a3a'); }],
  crate: [12, 11, g => { rr(g, 0, 0, 12, 11, 1.5, '#c89a5a'); cap(g, 1.5, 1.5, 10.5, 9.5, 0.7, '#a07440'); rr(g, 1, 1, 10, 1.4, 0.6, '#e8c08a'); }],
  crystal: [14, 14, g => { for (const [x, h, c] of [[3, 9, '#d0a8ff'], [7, 14, '#a878f0'], [11, 8, '#f0c8ff']]) { poly(g, [x - 2.4, 14, x, 14 - h, x + 2.4, 14], c); poly(g, [x, 14 - h, x + 2.4, 14, x + 0.6, 14], '#ffffff66'); } }],
};
DECO_ART.rock[2] = (g, v) => { ball(g, 8, 6, 7.5, v === 1 ? '#a8a4b8' : '#9a9aa6', 5); ell(g, 12, 7.5, 3, 2.4, '#8a8696'); };

export class World {
  constructor(levelIdx, session) {
    this.session = session;
    this.lvl = buildLevel(levelIdx);
    this.levelIdx = levelIdx;
    this.meta = levelIdx === 'bonus' ? BONUS_LEVEL : LEVELS[levelIdx];
    this.theme = this.lvl.theme; this.th = THEMES[this.theme];
    this.tiles = this.lvl.tiles; this.w = this.lvl.w; this.h = this.lvl.h;
    this.pw = this.w * TS; this.ph = this.h * TS;
    this.grav = BASE_GRAV * this.lvl.gravity;
    this.coop = session.coop;
    const di = typeof levelIdx === 'number' ? levelIdx : 4;
    this.diff = 1 + di * 0.09;
    this.bossHpMul = 2 * (1 + di * 0.05) * (this.coop ? 1.5 : 1);
    this.t = 0; this.shake = 0;
    this.cam = { x: 0, y: this.ph - SH };
    this.enemies = []; this.pbullets = []; this.ebullets = []; this.items = []; this.particles = [];
    this.texts = []; this.muzzle = []; this.warps = [];
    this.platforms = this.lvl.platforms.map(p => ({ ...p, ox: p.x, oy: p.y, px: p.x, py: p.y, ddx: 0, ddy: 0 }));
    this.hazards = this.lvl.hazards.map(h => ({ ...h, t: 0, state: 'idle', y: h.y, vy: 0 }));
    this.spawnIdx = 0; this.spawns = this.lvl.spawns;
    this.tileHp = new Map();
    this.checkpoint = { x: this.lvl.startX, y: this.lvl.startY }; this.cpIdx = -1;
    this.boss = null; this.arenaLocked = false; this.bossDeadT = 0;
    this.complete = false; this.completeT = 0; this.gameOver = false; this.warpRequested = false;
    this.combo = 0; this.comboT = 0; this.banner = null;
    this.timer = this.lvl.timer || null;
    this.stats = { damaged: false, livesLost: 0, kills: 0, weaponsUsed: new Set(), blocks: 0, secrets: 0, time: 0 };
    this.players = session.players.map((ps, i) => (ps.lives > 0 ? new Player(this, i, ps) : null)).filter(Boolean);
    this.showBanner(this.meta.name, this.meta.sub, 3);
  }

  // ---------- tile helpers ----------
  tileAt(tx, ty) {
    if (tx < 0 || tx >= this.w) return T.METAL;
    if (ty < 0) return T.AIR;
    if (ty >= this.h) return T.AIR;
    return this.tiles[ty * this.w + tx];
  }
  setTile(tx, ty, t) { if (tx >= 0 && tx < this.w && ty >= 0 && ty < this.h) this.tiles[ty * this.w + tx] = t; }
  solidAtPx(x, y) { return isSolid(this.tileAt(Math.floor(x / TS), Math.floor(y / TS))); }
  solidRect(x, y, w, h) {
    for (let tx = Math.floor(x / TS); tx <= Math.floor((x + w - 0.01) / TS); tx++)
      for (let ty = Math.floor(y / TS); ty <= Math.floor((y + h - 0.01) / TS); ty++) if (isSolid(this.tileAt(tx, ty))) return true;
    return false;
  }
  tileUnder(b) {
    // tile overlapping the body's lower half (spikes/acid are non-solid hazards)
    const ty = Math.floor((b.y + b.h - 2) / TS);
    for (let tx = Math.floor((b.x + 2) / TS); tx <= Math.floor((b.x + b.w - 2) / TS); tx++) {
      const t = this.tileAt(tx, ty);
      if (t === T.SPIKE || t === T.ACID) return t;
      const t2 = this.tileAt(tx, ty + 1);
      if (t2 === T.ACID && b.y + b.h >= (ty + 1) * TS - 1) return t2;
    }
    return 0;
  }
  damageTile(tx, ty, dmg) {
    const t = this.tileAt(tx, ty);
    if (t !== T.BREAK && t !== T.SECRET) return;
    const k = ty * this.w + tx;
    const hp = (this.tileHp.get(k) ?? (t === T.SECRET ? 6 : 4)) - dmg;
    this.tileHp.set(k, hp);
    this.spark(tx * TS + 8, ty * TS + 8, '#c8945a');
    if (hp <= 0) {
      this.setTile(tx, ty, T.AIR);
      sfx('block'); this.stats.blocks++;
      const col = t === T.SECRET ? this.th.body : '#9a6a3a';
      for (let i = 0; i < 10; i++) this.particles.push(new Particle(tx * TS + Math.random() * 16, ty * TS + Math.random() * 16, (Math.random() - 0.5) * 160, -Math.random() * 180, 0.8, i % 2 ? col : shade(col, -0.3), 3, 600));
      this.session.event('block');
      if (t === T.SECRET) {
        // reveal the whole secret wall column
        for (let y = 0; y < this.h; y++) if (this.tileAt(tx, y) === T.SECRET) this.setTile(tx, y, T.AIR);
        this.stats.secrets++; sfx('secret'); this.session.event('secret');
        this.addText('¡SECRETO!', tx * TS + 8, ty * TS - 8, '#ffd84a');
      } else if (Math.random() < 0.25) this.dropItem(tx * TS + 8, ty * TS + 8, null);
    }
  }

  // ---------- physics ----------
  moveBody(b, dt) {
    // carried by moving platform
    if (b.platform) {
      const p = b.platform;
      if (b.x + b.w > p.x && b.x < p.x + p.w && Math.abs(b.y + b.h - p.py) < 3) { b.x += p.ddx; b.y = p.y - b.h; }
      else b.platform = null;
    }
    b.hitWall = false; b.hitCeil = false;
    // horizontal
    let nx = b.x + b.vx * dt;
    if (b.vx !== 0) {
      const edge = b.vx > 0 ? nx + b.w : nx;
      const tx = Math.floor((b.vx > 0 ? edge - 0.01 : edge) / TS);
      for (let ty = Math.floor(b.y / TS); ty <= Math.floor((b.y + b.h - 0.5) / TS); ty++) {
        if (isSolid(this.tileAt(tx, ty))) {
          nx = b.vx > 0 ? tx * TS - b.w : (tx + 1) * TS;
          b.hitWall = true; break;
        }
      }
    }
    b.x = nx;
    // vertical
    const prevBottom = b.y + b.h;
    let ny = b.y + b.vy * dt;
    b.onGround = false;
    if (b.vy >= 0) {
      const bottom = ny + b.h;
      const ty = Math.floor(bottom / TS);
      for (let tx = Math.floor((b.x + 0.5) / TS); tx <= Math.floor((b.x + b.w - 0.5) / TS); tx++) {
        const t = this.tileAt(tx, ty);
        const top = ty * TS;
        if (isSolid(t) || (t === T.PLAT && prevBottom <= top + 0.5 && !(b.dropT > 0))) {
          if (bottom >= top) { ny = top - b.h; b.vy = 0; b.onGround = true; b.groundTile = t; break; }
        }
      }
      if (!b.onGround) {
        for (const p of this.platforms) {
          if (b.x + b.w > p.x && b.x < p.x + p.w && prevBottom <= p.y + 2 + Math.max(0, p.ddy) && ny + b.h >= p.y && !(b.dropT > 0)) {
            ny = p.y - b.h; b.vy = 0; b.onGround = true; b.groundTile = T.PLAT; b.platform = p; break;
          }
        }
      }
      if (!b.onGround) b.groundTile = 0;
    } else {
      const ty = Math.floor(ny / TS);
      for (let tx = Math.floor((b.x + 0.5) / TS); tx <= Math.floor((b.x + b.w - 0.5) / TS); tx++) {
        if (isSolid(this.tileAt(tx, ty)) && ty >= 0) { ny = (ty + 1) * TS; b.vy = 0; b.hitCeil = true; break; }
      }
    }
    b.y = ny;
  }
  overlap(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }
  onScreen(x, y, w, h, m = 0) { return x + w > this.cam.x - m && x < this.cam.x + SW + m && y + h > this.cam.y - m && y < this.cam.y + SH + m; }

  // ---------- queries ----------
  alivePlayers() { return this.players.filter(p => p.alive); }
  nearestPlayer(x, y) {
    let best = null, bd = Infinity;
    for (const p of this.players) if (p.alive) { const d = Math.hypot(p.cx - x, p.cy - y); if (d < bd) { bd = d; best = p; } }
    return best;
  }
  nearestEnemy(x, y, maxD = 9999) {
    let best = null, bd = maxD;
    for (const e of this.enemies) if (!e.dead && !e.invuln && e.hp > 0) { const d = Math.hypot(e.cx - x, e.cy - y); if (d < bd) { bd = d; best = e; } }
    return best;
  }

  // ---------- spawning / effects ----------
  spawnEnemy(spawn) { const e = createEnemy(this, spawn); if (e) this.enemies.push(e); return e; }
  fireE(x, y, vx, vy, o = {}) { const b = new EBullet({ x, y, vx, vy, ...o }); this.ebullets.push(b); return b; }
  spark(x, y, c = '#fff') { for (let i = 0; i < 3; i++) this.particles.push(new Particle(x, y, (Math.random() - 0.5) * 120, (Math.random() - 0.5) * 120, 0.15, c, 1)); }
  shakeCam(a) { this.shake = Math.max(this.shake, a); }
  addText(s, x, y, c = '#fff') { this.texts.push({ s, x, y, c, t: 1.1 }); }
  addScore(n, x, y) {
    n = Math.round(n);
    this.session.score += n;
    if (x !== undefined) this.addText(String(n), x, y, '#fff');
  }
  explode(x, y, radius, o = {}) {
    const n = o.small ? 10 : 22;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = Math.random() * radius * 4;
      this.particles.push(new Particle(x, y, Math.cos(a) * s, Math.sin(a) * s, 0.3 + Math.random() * 0.4, ['#fff6c4', '#ffc98a', '#ff9a8a', '#c4b4d8'][i % 4], o.small ? 3 : 4, 0, 'grow'));
    }
    if (o.ring) for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; this.particles.push(new Particle(x, y, Math.cos(a) * 200, Math.sin(a) * 60, 0.3, '#fff0c8', 3, 0, 'shrink')); }
    if (!o.noSound) sfx(o.small ? 'explode' : (radius > 30 ? 'bigexplode' : 'explode'));
    if (!o.small) this.shakeCam(Math.min(8, radius / 5));
    if (o.fromPlayer && o.dmg) {
      for (const e of this.enemies) if (!e.dead && Math.hypot(e.cx - x, e.cy - y) < radius + Math.max(e.w, e.h) / 2) e.hit(o.dmg);
      for (let tx = Math.floor((x - radius) / TS); tx <= Math.floor((x + radius) / TS); tx++)
        for (let ty = Math.floor((y - radius) / TS); ty <= Math.floor((y + radius) / TS); ty++) this.damageTile(tx, ty, 3);
    }
    if (o.hurtPlayers) for (const p of this.players) if (p.alive && Math.hypot(p.cx - x, p.cy - y) < radius) p.hurt(1);
  }
  dropItem(x, y, kind) {
    if (!kind) {
      const r = Math.random();
      kind = r < 0.45 ? 'G' : r < 0.6 ? 'H' : r < 0.7 ? 'B' : r < 0.78 ? 'S' : ['M', 'L', 'F', 'R'][Math.floor(Math.random() * 4)];
    }
    this.items.push(new Item(this, x, y, kind, true));
  }
  showBanner(title, sub, dur = 2.5) { this.banner = { title, sub, t: dur, max: dur }; }

  // ---------- events ----------
  onEnemyKilled(e) {
    this.stats.kills++;
    if (e.contact === false && e.score <= 50) return; // pods
    this.combo++; this.comboT = 2.2;
    const mul = 1 + Math.min(this.combo - 1, 10) * 0.1;
    this.addScore(e.score * mul, e.cx, e.y - 4);
    this.session.event('kill', { combo: this.combo, boss: e.isBoss });
  }
  onPlayerDied() { this.combo = 0; }
  checkGameOver() { if (this.players.every(p => p.state === 'out')) { this.gameOver = true; } }
  respawnPoint(p) {
    const other = this.players.find(o => o !== p && o.alive && o.onGround);
    if (other) return [other.cx, other.y + other.h];
    if (this.arenaLocked) return [this.lvl.arenaX + 40, this.lvl.startY];
    return [this.checkpoint.x, this.checkpoint.y];
  }
  enterWarp() { this.warpRequested = true; this.session.event('vault'); }

  collect(p, it) {
    const k = it.kind;
    it.dead = true;
    if ('NMLFR'.includes(k)) { p.ps.weapon = k; sfx('weapon'); this.stats.weaponsUsed.add(k); this.session.event('weapon', k); }
    else if (k === 'B') { p.speedT = 12; sfx('speed'); }
    else if (k === 'S') { p.shield = 10; sfx('shield'); }
    else if (k === 'U') { p.ps.lives++; sfx('oneup'); }
    else if (k === 'H') { p.hp = Math.min(p.def.hp, p.hp + 1); sfx('pickup'); this.addScore(100); }
    else if (k === 'G') { sfx('coin'); this.addScore(500, it.x + 6, it.y); return; }
    this.addText(ITEM_NAMES[k], it.x + 6, it.y - 6, '#ffe066');
  }

  // ---------- update ----------
  update(dt) {
    this.t += dt; this.stats.time += dt;
    if (this.banner) { this.banner.t -= dt; if (this.banner.t <= 0) this.banner = null; }
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; }
    if (this.timer !== null && !this.complete) { this.timer -= dt; if (this.timer <= 0) { this.timer = 0; this.finish(); } }

    // spawn activation ahead of the camera
    while (this.spawnIdx < this.spawns.length && this.spawns[this.spawnIdx].x < this.cam.x + SW + 48) {
      const s = this.spawns[this.spawnIdx++];
      if (s.type === 'item') this.items.push(new Item(this, s.x, s.y, s.item));
      else if (s.type === 'warp') this.warps.push(new Warp(this, s));
      else this.spawnEnemy(s);
    }

    // moving platforms
    for (const p of this.platforms) {
      const k = Math.sin((this.t / p.period + p.phase) * Math.PI) * 0.5 + 0.5;
      const nx = p.ox + p.dx * k, ny = p.oy + p.dy * k;
      p.ddx = nx - p.x; p.ddy = ny - p.y; p.px = p.y; p.x = nx; p.y = ny;
    }

    for (const p of this.players) p.update(dt);
    this.updateHazards(dt);
    for (const e of this.enemies) if (!e.dead) e.update(dt);
    for (const b of this.pbullets) b.update(this, dt);
    for (const b of this.ebullets) b.update(this, dt);
    for (const it of this.items) it.update(dt);
    for (const w of this.warps) w.update(dt);
    for (const pa of this.particles) pa.update(dt);
    for (const tx of this.texts) { tx.t -= dt; tx.y -= 18 * dt; }
    for (const m of this.muzzle) m.t -= dt;

    this.collisions();

    // cull
    this.enemies = this.enemies.filter(e => !e.dead && !(e.x + e.w < this.cam.x - 200 && !e.isBoss && !e.persist));
    this.pbullets = this.pbullets.filter(b => !b.dead);
    this.ebullets = this.ebullets.filter(b => !b.dead);
    this.items = this.items.filter(i => !i.dead && i.y < this.ph + 20);
    this.warps = this.warps.filter(w => !w.dead);
    this.particles = this.particles.filter(p => p.life > 0);
    if (this.particles.length > 600) this.particles.splice(0, this.particles.length - 600);
    this.texts = this.texts.filter(t => t.t > 0);
    this.muzzle = this.muzzle.filter(m => m.t > 0);

    // checkpoints
    const lead = Math.max(...this.alivePlayers().map(p => p.cx), -1);
    for (let i = this.cpIdx + 1; i < this.lvl.checkpoints.length; i++) {
      const cp = this.lvl.checkpoints[i];
      if (lead >= cp.x) { this.cpIdx = i; this.checkpoint = { x: cp.x, y: cp.y }; sfx('checkpoint'); this.addText('PUNTO DE CONTROL', cp.x, cp.y - 40, '#4aff8a'); }
    }

    // boss arena
    if (this.lvl.arenaX != null && !this.arenaLocked && lead > this.lvl.arenaX + 60) this.lockArena();
    if (this.boss && this.boss.dead && !this.complete) {
      if (this.bossDeadT === 0) sfx('bossdeath');
      this.bossDeadT += dt;
      if (this.bossDeadT < 2.2 && Math.random() < 0.3) this.explode(this.boss.cx + (Math.random() - 0.5) * this.boss.w, this.boss.cy + (Math.random() - 0.5) * this.boss.h, 20, {});
      if (this.bossDeadT > 2.6) { this.ebullets.length = 0; this.finish(); }
    }
    if (this.complete) this.completeT += dt;

    this.updateCamera(dt);
  }

  finish() {
    if (this.complete) return;
    this.complete = true; this.completeT = 0;
    playSong(song('clear'));
  }

  lockArena() {
    this.arenaLocked = true;
    this.checkpoint = { x: this.lvl.arenaX + 40, y: this.lvl.startY };
    for (const e of this.enemies) if (!e.isBoss) e.dead = true;
    const gy = this.lvl.startY;
    this.boss = createBoss(this, this.lvl.boss, this.lvl.arenaX, gy);
    if (this.boss) { this.boss.isBoss = true; this.boss.persist = true; this.enemies.push(this.boss); }
    sfx('warn');
    this.showBanner('¡PELIGRO!', this.meta.boss, 2.2);
    playSong(song(this.levelIdx === 9 ? 'finalboss' : 'boss'));
  }

  updateHazards(dt) {
    for (const h of this.hazards) {
      h.t += dt;
      switch (h.type) {
        case 'laser': {
          const cyc = h.on + h.off, k = (h.t + h.phase) % cyc;
          h.state = k < h.off - 0.6 ? 'off' : k < h.off ? 'warn' : 'on';
          if (h.state === 'on') for (const p of this.players) if (p.alive && p.x < h.x + 3 && p.x + p.w > h.x && p.y < h.bot && p.y + p.h > h.top + 8) p.hurt(1, true);
          break;
        }
        case 'crusher': {
          const k = ((h.t + h.phase) % h.period) / h.period;
          // 0-0.45 up idle, 0.45-0.55 slam, 0.55-0.75 down, 0.75-1 rise
          let ext;
          if (k < 0.45) ext = 0; else if (k < 0.52) ext = (k - 0.45) / 0.07; else if (k < 0.72) ext = 1; else ext = 1 - (k - 0.72) / 0.28;
          if (h.ext < 1 && ext >= 1 && this.onScreen(h.x, h.top, h.w, h.bot - h.top)) { sfx('slam'); this.shakeCam(3); }
          h.ext = ext; h.warn = k > 0.3 && k < 0.45;
          h.y = h.top + (h.bot - h.top - 14) * ext;
          for (const p of this.players) if (p.alive && p.x < h.x + h.w && p.x + p.w > h.x && p.y < h.y + 14 && ext > 0.15) {
            if (ext > 0.9 && p.y + p.h > h.y) p.hurt(2, true); else if (p.y < h.y + 14) p.hurt(1, true);
          }
          break;
        }
        case 'icicle': {
          if (h.state === 'idle') {
            const p = this.nearestPlayer(h.x, h.y);
            if (p && Math.abs(p.cx - h.x) < 40 && p.cy > h.y) { h.state = 'shake'; h.t = 0; }
            h.cy = h.y;
          } else if (h.state === 'shake') { if (h.t > 0.45) { h.state = 'fall'; h.vy = 0; } }
          else if (h.state === 'fall') {
            h.vy += this.grav * dt; h.cy += h.vy * dt;
            for (const p of this.players) if (p.alive && Math.abs(p.cx - h.x) < 7 && h.cy + 12 > p.y && h.cy < p.y + p.h) { p.hurt(1); h.state = 'gone'; }
            if (this.solidAtPx(h.x, h.cy + 12)) { h.state = 'gone'; for (let i = 0; i < 6; i++) this.particles.push(new Particle(h.x, h.cy + 10, (Math.random() - 0.5) * 120, -Math.random() * 100, 0.5, '#bfefff', 2, 500)); sfx('block'); }
          }
          break;
        }
        case 'debris': {
          const p = this.nearestPlayer(h.x + h.w / 2, 0);
          if (p && p.cx > h.x && p.cx < h.x + h.w && h.t > 1.6) {
            h.t = 0;
            const x = p.cx + (Math.random() - 0.5) * 80;
            this.fireE(x, this.cam.y - 8, 0, 40, { grav: 260, r: 4, color: '#8d8d96', kind: 'rock', life: 3, warn: true });
          }
          break;
        }
      }
    }
  }

  collisions() {
    // player bullets vs enemies
    for (const b of this.pbullets) {
      if (b.dead) continue;
      for (const e of this.enemies) {
        if (e.dead || (b.pierce && b.hitSet.has(e))) continue;
        const hb = e.hitbox ? e.hitbox() : e;
        if (b.x + b.r > hb.x && b.x - b.r < hb.x + hb.w && b.y + b.r > hb.y && b.y - b.r < hb.y + hb.h) {
          const ok = e.hit(b.dmg, b);
          if (!ok) { sfx('clank'); this.spark(b.x, b.y, '#aaa'); b.dead = true; if (b.kind === 'R') b.explode(this); break; }
          b.onHit(this, e);
          if (b.dead) break;
        }
      }
    }
    for (const p of this.players) {
      if (!p.alive) continue;
      // enemy bullets
      for (const b of this.ebullets) {
        if (b.dead) continue;
        if (b.x + b.r > p.x + 1 && b.x - b.r < p.x + p.w - 1 && b.y + b.r > p.y + 2 && b.y - b.r < p.y + p.h) {
          if (p.hurt(b.dmg)) b.kill(this);
          else if (p.shield > 0) b.kill(this);
        }
      }
      // enemy contact
      for (const e of this.enemies) {
        if (e.dead || !e.contact) continue;
        const hb = e.hitbox ? e.hitbox() : e;
        if (this.overlap(p, { x: hb.x + 2, y: hb.y + 2, w: hb.w - 4, h: hb.h - 4 })) p.hurt(e.contactDmg || 1);
      }
      // items
      for (const it of this.items) if (!it.dead && this.overlap(p, it)) this.collect(p, it);
    }
  }

  updateCamera(dt) {
    const ps = this.alivePlayers();
    const all = ps.length ? ps : this.players;
    if (!all.length) return;
    let tx = all.reduce((s, p) => s + p.cx, 0) / all.length - SW * 0.42;
    let ty = all.reduce((s, p) => s + p.cy, 0) / all.length - SH * 0.6;
    if (this.arenaLocked) tx = this.lvl.arenaX;
    tx = Math.max(0, Math.min(this.pw - SW, tx));
    ty = Math.max(0, Math.min(this.ph - SH, ty));
    if (this.coop && ps.length === 2 && !this.arenaLocked) {
      // never leave a partner behind: keep both inside the view
      const minx = Math.min(ps[0].x, ps[1].x), maxx = Math.max(ps[0].x + ps[0].w, ps[1].x + ps[1].w);
      tx = Math.max(maxx - SW + 8, Math.min(minx - 8, tx));
      tx = Math.max(0, Math.min(this.pw - SW, tx));
    }
    this.cam.x += (tx - this.cam.x) * Math.min(1, dt * (this.arenaLocked ? 3 : 8));
    this.cam.y += (ty - this.cam.y) * Math.min(1, dt * 5);
    this.shake = Math.max(0, this.shake - dt * 20);
  }

  // ---------- rendering ----------
  draw() {
    const bg = backgrounds(this.theme);
    const sx = this.shake ? (Math.random() - 0.5) * this.shake : 0, sy = this.shake ? (Math.random() - 0.5) * this.shake : 0;
    const cx = Math.round((this.cam.x + sx) * S) / S, cy = Math.round((this.cam.y + sy) * S) / S;
    const bgi = ART['bg_' + this.theme];
    if (bgi) {
      const bh = SH * 1.12, bw = bh * bgi.width / bgi.height;
      let ox = -((cx * 0.22) % (bw * 2)); const oy = -Math.min(SH * 0.12, cy * 0.1);
      for (let k = 0; ox + k * bw < SW; k++) ctx.drawImage(k % 2 ? flipped(bgi) : bgi, ox + k * bw, oy, bw + 0.5, bh);
    } else ctx.drawImage(bg.sky, 0, 0, SW, SH);
    for (const [img, f] of (bgi ? [] : [[bg.far, 0.2], [bg.mid, 0.45]])) {
      const ox = -Math.round(((cx * f) % 512) * S) / S;
      const oy = -Math.round(cy * f * 0.5 * S) / S;
      ctx.drawImage(img, ox, oy, 512, SH); ctx.drawImage(img, ox + 512, oy, 512, SH);
    }
    ctx.save(); ctx.translate(-cx, -cy);
    this.drawDeco();
    this.drawTiles(cx, cy);
    this.drawCheckpoints();
    this.drawHazards();
    for (const p of this.platforms) this.drawPlatform(p);
    for (const w of this.warps) w.draw();
    for (const it of this.items) it.draw();
    for (const e of this.enemies) e.draw();
    for (const p of this.players) p.draw();
    for (const b of this.pbullets) b.draw();
    for (const m of this.muzzle) { const k = m.t / 0.05; dot(m.x, m.y, 2 + 3 * k, '#fff4c4'); dot(m.x, m.y, 1.5 + 1.5 * k, '#ffffff'); }
    for (const b of this.ebullets) { b.draw(); if (b.warn && b.y < cy + 30) { dot(b.x, cy + 6, 3, '#ff8aa0'); rect(b.x - 0.5, cy + 3, 1, 3, '#fff'); } }
    for (const pa of this.particles) pa.draw();
    for (const tx of this.texts) text(tx.s, tx.x, tx.y, tx.c, 'c');
    ctx.restore();
    if (this.theme === 'snow') this.drawSnow();
    this.drawHUD();
  }

  drawSnow() {
    for (let i = 0; i < 50; i++) {
      const x = ((i * 97 + this.t * (20 + (i % 5) * 8) - this.cam.x * 0.6) % SW + SW) % SW;
      const y = ((i * 53 + this.t * (30 + (i % 7) * 6)) % SH + SH) % SH;
      dot(x + Math.sin(this.t + i) * 4, y, i % 3 ? 0.8 : 1.4, '#ffffff');
    }
  }

  drawTiles(cx, cy) {
    const ts = tileSet(this.theme);
    const x0 = Math.max(0, Math.floor(cx / TS)), x1 = Math.min(this.w - 1, Math.floor((cx + SW) / TS));
    const y0 = Math.max(0, Math.floor(cy / TS)), y1 = Math.min(this.h - 1, Math.floor((cy + SH) / TS));
    const af = Math.floor(this.t * 10) % 4;
    const ga = groundArt(this.theme);
    if (ga) {
      if (!ga.pattern) {
        ga.pattern = ctx.createPattern(ga.body, 'repeat');
        ga.pattern.setTransform(new DOMMatrix().scale(BODY_W * 2 / ga.body.width, ga.bodyH * 2 / ga.body.height));
      }
      const tw = ga.top.width, tH = ga.top.height, tW = TOP_W * 2;
      for (let pass = 0; pass < 2; pass++) for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
        const t = this.tiles[ty * this.w + tx];
        if (t !== T.SOLID && t !== T.SECRET) continue;
        const X = tx * TS, Y = ty * TS;
        const above = this.tileAt(tx, ty - 1);
        const isTop = !isSolid(above) && above !== T.ACID && ty > 0;
        if (pass === 0) {
          ctx.fillStyle = ga.base; ctx.fillRect(X, Y, TS + 0.3, TS + 0.3);
          ctx.fillStyle = ga.pattern; ctx.fillRect(X, Y, TS + 0.3, TS + 0.3);
          if (t === T.SECRET) { ctx.strokeStyle = 'rgba(42,33,56,0.5)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(X + 8, Y + 2); ctx.lineTo(X + 6, Y + 8); ctx.lineTo(X + 9, Y + 13); ctx.stroke(); }
        } else if (isTop) {
          const u = ((X % tW) + tW) % tW;
          const wpart = Math.min(TS, tW - u);
          const h = Math.min(ga.topH, 26);
          ctx.drawImage(ga.top, u / tW * tw, 0, wpart / tW * tw, tH, X, Y - 3, wpart + 0.3, h);
        }
      }
    }
    ctx.fillStyle = OUTLINE;
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      const t = this.tiles[ty * this.w + tx];
      if (!t) continue;
      if (ga && (t === T.SOLID || t === T.SECRET)) { this.edgeOutline(tx, ty, t); continue; }
      const X = tx * TS, Y = ty * TS;
      let img;
      switch (t) {
        case T.SOLID: { const above = this.tileAt(tx, ty - 1); img = (!isSolid(above) && above !== T.ACID && ty > 0) ? ts.top : ts.body[(tx * 7 + ty * 3) % 2]; break; }
        case T.PLAT: img = ts.plat; break;
        case T.SPIKE: img = ts.spike; break;
        case T.ICE: img = ts.ice; break;
        case T.CONV_L: img = ts.convL[af]; break;
        case T.CONV_R: img = ts.convR[af]; break;
        case T.BREAK: img = ts.brk; break;
        case T.ACID: img = ts.acid[af]; break;
        case T.SECRET: img = ts.secret; break;
        case T.METAL: img = ts.metal; break;
      }
      if (t === T.PLAT && ART.prop_plank) { ctx.drawImage(ART.prop_plank, X - 1, Y - 2, TS + 2, 9); continue; }
      if (t === T.BREAK && ART.prop_crate) { ctx.drawImage(ART.prop_crate, X, Y, TS, TS); continue; }
      if (t === T.SPIKE && ART.prop_spikes) { ctx.drawImage(ART.prop_spikes, X, Y + 6, TS, 10); continue; }
      if (img) ctx.drawImage(img, X, Y, TS, TS);
      if (img === ts.top && this.th.grass) {
        const h0 = (tx * 7919) % 5;
        ctx.fillStyle = this.th.top;
        for (let k = 0; k < 3; k++) { const bx = X + 2 + ((h0 + k * 5) % 13); ctx.beginPath(); ctx.moveTo(bx - 1.2, Y + 1); ctx.lineTo(bx + 0.4, Y - 1.5 - ((h0 + k) % 3)); ctx.lineTo(bx + 1.2, Y + 1); ctx.fill(); }
      }
      // comic outline on exposed sides of terrain
      if (t === T.SOLID || t === T.SECRET || t === T.ICE || t === T.CONV_L || t === T.CONV_R) {
        ctx.fillStyle = OUTLINE;
        if (!isSolid(this.tileAt(tx - 1, ty)) && tx > 0) ctx.fillRect(X, Y, 1.2, TS);
        if (!isSolid(this.tileAt(tx + 1, ty)) && tx < this.w - 1) ctx.fillRect(X + TS - 1.2, Y, 1.2, TS);
        if (!isSolid(this.tileAt(tx, ty + 1)) && ty < this.h - 1) ctx.fillRect(X, Y + TS - 1.2, TS, 1.2);
      }
    }
  }

  edgeOutline(tx, ty) {
    const X = tx * TS, Y = ty * TS;
    ctx.fillStyle = 'rgba(42,33,56,0.85)';
    if (!isSolid(this.tileAt(tx - 1, ty)) && tx > 0) ctx.fillRect(X, Y, 1.4, TS);
    if (!isSolid(this.tileAt(tx + 1, ty)) && tx < this.w - 1) ctx.fillRect(X + TS - 1.4, Y, 1.4, TS);
    if (!isSolid(this.tileAt(tx, ty + 1)) && ty < this.h - 1) ctx.fillRect(X, Y + TS - 1.4, TS, 1.4);
  }

  drawDeco() {
    for (const d of this.lvl.deco) {
      if (d.x > this.cam.x + SW + 200 || d.x + (d.w || 40) < this.cam.x - 50) continue;
      if (d.kind === 'building') {
        panel(d.x - 1, d.y - 1, d.w + 2, d.h + 4, '#3b2b4f', null, 6);
        panel(d.x, d.y, d.w, d.h + 2, '#b0a2c8', null, 5);
        panel(d.x + 2, d.y + 2, d.w - 4, 5, '#c8bcdc', null, 3);
        for (let yy = d.y + 12; yy < d.y + d.h - 8; yy += 16) for (let xx = d.x + 8; xx < d.x + d.w - 10; xx += 20) panel(xx, yy, 11, 10, '#5a4a78', null, 3);
      } else if (ART['prop_' + d.kind]) {
        const hs = { bush: 14, mushroom: 12, fence: 12, rock: 10, flower: 10, cactus: 18, pine: 22, crystal: 14, rubble: 10, crate: 12, tuft: 7 };
        drawArt('prop_' + d.kind, d.x, d.y + 2, (hs[d.kind] || 12) * (0.85 + d.v * 0.3), d.v > 0.5);
      } else if (DECO_ART[d.kind]) {
        const [w, h, fn] = DECO_ART[d.kind];
        const vv = Math.floor(d.v * 3);
        drawSprite(sprite('deco_' + d.kind + vv, w, h, g => fn(g, vv)), d.x, d.y + 3, d.v > 0.5);
      } else if (d.kind === 'sign') {
        rect(d.x, d.y - 24, 2.5, 24, '#8a6a52');
        panel(d.x - 14, d.y - 32, 31, 13, '#3b2b4f', null, 4); panel(d.x - 13, d.y - 31, 29, 11, '#f0c38e', null, 3);
        text('▶', d.x + 1.5, d.y - 29.5, '#ff8aa0', 'c', 1, null);
      }
    }
  }

  drawCheckpoints() {
    this.lvl.checkpoints.forEach((cp, i) => {
      if (cp.x < this.cam.x - 30 || cp.x > this.cam.x + SW + 30) return;
      const on = i <= this.cpIdx;
      if (drawArt(on ? 'prop_flag_on' : 'prop_flag_off', cp.x + 4, cp.y + 1, 34)) return;
      rect(cp.x - 0.5, cp.y - 30, 3, 30, OUTLINE); rect(cp.x, cp.y - 30, 2, 30, '#e8e4f0');
      dot(cp.x + 1, cp.y - 31, 2.2, OUTLINE); dot(cp.x + 1, cp.y - 31, 1.5, '#ffe08a');
      const wave = Math.sin(this.t * 6) * 1.2;
      ctx.fillStyle = OUTLINE; ctx.beginPath(); ctx.moveTo(cp.x + 2, cp.y - 30); ctx.quadraticCurveTo(cp.x + 9, cp.y - 31 + wave, cp.x + 16, cp.y - 25 + wave); ctx.lineTo(cp.x + 2, cp.y - 20); ctx.closePath(); ctx.fill();
      ctx.fillStyle = on ? '#9af0b0' : '#ff9aa8'; ctx.beginPath(); ctx.moveTo(cp.x + 2.5, cp.y - 29); ctx.quadraticCurveTo(cp.x + 9, cp.y - 30 + wave, cp.x + 14.5, cp.y - 25 + wave); ctx.lineTo(cp.x + 2.5, cp.y - 21); ctx.closePath(); ctx.fill();
    });
  }

  drawPlatform(p) {
    if (ART.prop_mplat) { ctx.drawImage(ART.prop_mplat, p.x - 2, p.y - 3, p.w + 4, 14); return; }
    const ts = tileSet(this.theme);
    for (let x = 0; x < p.w; x += TS) ctx.drawImage(ts.plat, Math.round(p.x * S) / S + x, Math.round(p.y * S) / S, TS, TS);
    dot(p.x + p.w / 2, p.y + 8, 2, OUTLINE); dot(p.x + p.w / 2, p.y + 8, 1.3, '#ffe08a');
  }

  drawHazards() {
    for (const h of this.hazards) {
      if (h.type === 'laser') {
        panel(h.x - 4, h.top - 7, 11, 9, '#3b2b4f', null, 3); panel(h.x - 3, h.top - 6, 9, 7, '#b4b0cc', null, 2.5);
        panel(h.x - 4, h.bot - 3, 11, 5, '#3b2b4f', null, 2);
        if (h.state === 'on') { rect(h.x - 1.5, h.top, 6, h.bot - h.top, '#ff7a9a'); rect(h.x, h.top, 3, h.bot - h.top, '#ffd6e0'); rect(h.x + 0.8, h.top, 1.4, h.bot - h.top, '#ffffff'); }
        else if (h.state === 'warn' && Math.floor(this.t * 16) % 2) rect(h.x + 0.8, h.top, 1.4, h.bot - h.top, '#ff9ab0');
        dot(h.x + 1.5, h.top - 3, 1.8, h.state === 'off' ? '#9af0b0' : '#ff7a9a');
      } else if (h.type === 'crusher') {
        const y = h.y ?? h.top;
        rect(h.x + h.w / 2 - 4, h.top - 8, 8, y - h.top + 8, OUTLINE); rect(h.x + h.w / 2 - 3, h.top - 8, 6, y - h.top + 8, '#b4b0cc');
        panel(h.x - 1, y - 1, h.w + 2, 16, OUTLINE, null, 4); panel(h.x, y, h.w, 14, '#8a84a2', null, 3.5);
        for (let i = 3; i < h.w - 2; i += 7) panel(h.x + i, y + 3, 4, 7, '#ffe08a', null, 1.5);
        if (h.warn && Math.floor(this.t * 12) % 2) panel(h.x + 2, h.bot - 3, h.w - 4, 3, '#ff7a9a', null, 1.5);
      } else if (h.type === 'icicle' && h.state !== 'gone') {
        const jx = h.state === 'shake' ? Math.round(Math.sin(this.t * 60)) : 0;
        const img = sprite('icicle2', 8, 15, g => { g.fillStyle = '#c8f2ff'; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(4, 2, 8, 0); g.lineTo(4, 15); g.closePath(); g.fill(); g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(2, 1); g.lineTo(3.5, 1.5); g.lineTo(3.6, 9); g.closePath(); g.fill(); });
        drawSprite(img, h.x + jx, (h.cy ?? h.y) + 16);
      }
    }
  }

  drawHUD() {
    const S0 = this.session;
    this.players.forEach((p, i) => {
      const x = i === 0 ? 4 : SW - 118;
      const ps = p.ps, def = CHARS[ps.char];
      const col = i === 0 ? '#ffffff' : '#8ff0ff';
      panel(x, 3, 114, 25, 'rgba(20,28,56,0.88)', '#3e4a78', 7);
      text((this.coop ? `P${i + 1} ` : '') + def.name, x + 5, 5, col);
      text('x' + Math.max(0, ps.lives), x + 108, 5, '#fff', 'r');
      for (let k = 0; k < def.hp; k++) { heart(x + 9 + k * 9, 15.2, 8, OUTLINE); heart(x + 9 + k * 9, 16, 6.6, k < p.hp ? '#ff3b4f' : '#4a4060'); }
      const wp = WEAPONS[ps.weapon];
      dot(x + 58, 19.5, 4, OUTLINE); dot(x + 58, 19.5, 3.2, '#f2c14e'); dot(x + 58, 19.5, 1.8, '#ffe58a');
      text(wp.name, x + 64, 16, '#ffd84a');
      if (p.state === 'out') text('FUERA', x + 64, 5, '#ff8aa0');
      if (p.shield > 0 && p.shield < 1e8) dot(x + 112, 22, 2.5, '#9ad8ff');
    });
    panel(SW / 2 - 40, 3, 80, 25, 'rgba(20,28,56,0.88)', '#3e4a78', 7);
    text(String(S0.score).padStart(7, '0'), SW / 2, 5, '#fff', 'c');
    const lvlName = this.levelIdx === 'bonus' ? 'OCULTO' : 'NIVEL ' + (this.levelIdx + 1);
    text(lvlName, SW / 2, 16, '#9ff0e0', 'c');
    if (!this.coop) text(this.meta.name, SW - 6, 6, '#ffffff', 'r', 1.15);
    if (this.timer !== null) text('TIEMPO ' + Math.ceil(this.timer), SW - 6, 17, this.timer < 10 ? '#ff8aa0' : '#ffe08a', 'r');
    if (this.combo >= 3) text('COMBO x' + this.combo, SW / 2, 31, '#ffb98a', 'c', 1.2);
    if (this.boss && !this.boss.dead) {
      const b = this.boss, wbar = 230, bx = (SW - wbar) / 2, by = SH - 15;
      panel(bx - 6, by - 12, wbar + 12, 23);
      text(this.meta.boss + (b.phaseName ? ' · ' + b.phaseName : ''), SW / 2, by - 10, '#ffb0c4', 'c');
      panel(bx, by + 1, wbar, 6, '#5a3048', null, 3);
      const k = Math.max(0, b.hp / b.maxHp);
      if (k > 0) { panel(bx, by + 1, Math.max(6, wbar * k), 6, '#ff7a9a', null, 3); panel(bx + 2, by + 1.6, Math.max(2, wbar * k - 4), 1.5, '#ffd0dc', null, 1); }
    }
    if (this.banner) {
      const k = this.banner.t / this.banner.max;
      const a = Math.min(1, (1 - k) * 6, k * 4);
      ctx.globalAlpha = Math.max(0, a);
      panel(40, 74, SW - 80, 50, 'rgba(20,28,56,0.9)', '#f2c14e', 10);
      text(this.banner.title, SW / 2, 81, '#ffe08a', 'c', 2.2);
      text(this.banner.sub, SW / 2, 106, '#fff', 'c');
      ctx.globalAlpha = 1;
    }
  }
}
