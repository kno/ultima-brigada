// The running level: physics, collisions, spawns, hazards, camera, boss arena, rendering and HUD.
import { ctx, W as SW, H as SH, rect, text, drawSprite, sprite, shade } from './gfx.js';
import { sfx, playSong, song } from './audio.js';
import { buildLevel, tileSet, backgrounds, THEMES, TS, T, isSolid } from './level.js';
import { Player } from './player.js';
import { EBullet, Particle } from './projectiles.js';
import { createEnemy, createBoss, Item, Warp, ITEM_NAMES } from './entity.js';
import { CHARS, WEAPONS, LEVELS, BONUS_LEVEL } from './data.js';

const BASE_GRAV = 900;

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
    this.bossHpMul = (1 + di * 0.05) * (this.coop ? 1.5 : 1);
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
      this.particles.push(new Particle(x, y, Math.cos(a) * s, Math.sin(a) * s, 0.3 + Math.random() * 0.4, ['#fff3a0', '#ffb030', '#ff4b1f', '#5a5a5a'][i % 4], o.small ? 3 : 4, 0, 'grow'));
    }
    if (o.ring) for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; this.particles.push(new Particle(x, y, Math.cos(a) * 200, Math.sin(a) * 60, 0.3, '#ffe9a8', 3, 0, 'shrink')); }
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
    const cx = Math.round(this.cam.x + sx), cy = Math.round(this.cam.y + sy);
    ctx.drawImage(bg.sky, 0, 0);
    for (const [img, f] of [[bg.far, 0.2], [bg.mid, 0.45]]) {
      const ox = -Math.round((cx * f) % 512);
      const oy = -Math.round(cy * f * 0.5);
      ctx.drawImage(img, ox, oy); ctx.drawImage(img, ox + 512, oy);
      if (ox + 1024 < SW) ctx.drawImage(img, ox + 1024, oy);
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
    for (const m of this.muzzle) { rect(m.x - 3, m.y - 3, 6, 6, '#fff6b0'); rect(m.x - 2, m.y - 2, 4, 4, '#fff'); }
    for (const b of this.ebullets) { b.draw(); if (b.warn && b.y < cy + 30) rect(b.x - 1, cy + 2, 3, 6, '#ff3a3a'); }
    for (const pa of this.particles) pa.draw();
    for (const tx of this.texts) text(tx.s, tx.x, tx.y, tx.c, 'c');
    ctx.restore();
    if (this.theme === 'snow') this.drawSnow();
    this.drawHUD();
  }

  drawSnow() {
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 50; i++) {
      const x = ((i * 97 + this.t * (20 + (i % 5) * 8) - this.cam.x * 0.6) % SW + SW) % SW;
      const y = ((i * 53 + this.t * (30 + (i % 7) * 6)) % SH + SH) % SH;
      ctx.fillRect(Math.round(x + Math.sin(this.t + i) * 4), Math.round(y), i % 3 ? 1 : 2, i % 3 ? 1 : 2);
    }
  }

  drawTiles(cx, cy) {
    const ts = tileSet(this.theme);
    const x0 = Math.max(0, Math.floor(cx / TS)), x1 = Math.min(this.w - 1, Math.floor((cx + SW) / TS));
    const y0 = Math.max(0, Math.floor(cy / TS)), y1 = Math.min(this.h - 1, Math.floor((cy + SH) / TS));
    const af = Math.floor(this.t * 10) % 4;
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      const t = this.tiles[ty * this.w + tx];
      if (!t) continue;
      const X = tx * TS, Y = ty * TS;
      let img;
      switch (t) {
        case T.SOLID: { const above = this.tileAt(tx, ty - 1); img = (!isSolid(above) && above !== T.ACID) ? ts.top : ts.body[(tx * 7 + ty * 3) % 2]; break; }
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
      if (img) ctx.drawImage(img, X, Y);
    }
  }

  drawDeco() {
    for (const d of this.lvl.deco) {
      if (d.x > this.cam.x + SW + 200 || d.x + (d.w || 40) < this.cam.x - 50) continue;
      if (d.kind === 'building') {
        rect(d.x, d.y, d.w, d.h, '#3a3640'); rect(d.x, d.y, d.w, 3, '#55505e');
        for (let yy = d.y + 10; yy < d.y + d.h - 8; yy += 16) for (let xx = d.x + 8; xx < d.x + d.w - 10; xx += 20) { rect(xx, yy, 10, 9, '#120e18'); rect(xx, yy, 10, 1, '#55505e'); }
        rect(d.x + d.w - 12, d.y, 12, 10, '#2a2630');
      } else if (d.kind === 'sign') {
        rect(d.x, d.y - 26, 2, 26, '#5a3a1a');
        rect(d.x - 14, d.y - 30, 30, 12, '#7a5a3a'); text('▶', d.x - 3, d.y - 27, '#ffd23f', 'l', 1, null);
      }
    }
  }

  drawCheckpoints() {
    this.lvl.checkpoints.forEach((cp, i) => {
      if (cp.x < this.cam.x - 30 || cp.x > this.cam.x + SW + 30) return;
      const on = i <= this.cpIdx;
      rect(cp.x, cp.y - 30, 2, 30, '#c8c8d0');
      const wave = Math.floor(this.t * 6) % 2;
      rect(cp.x + 2, cp.y - 30 + wave, 12, 8, on ? '#4aff8a' : '#ff4f4f');
      rect(cp.x + 2, cp.y - 30 + wave, 12, 2, on ? '#b8ffc8' : '#ffb0b0');
    });
  }

  drawPlatform(p) {
    const ts = tileSet(this.theme);
    for (let x = 0; x < p.w; x += TS) ctx.drawImage(ts.plat, Math.round(p.x + x), Math.round(p.y));
    rect(p.x + p.w / 2 - 2, p.y + 6, 4, 3, '#ffd23f');
  }

  drawHazards() {
    for (const h of this.hazards) {
      if (h.type === 'laser') {
        rect(h.x - 3, h.top - 6, 9, 8, '#5a5f6a'); rect(h.x - 3, h.bot - 2, 9, 4, '#5a5f6a');
        if (h.state === 'on') { rect(h.x - 1, h.top, 5, h.bot - h.top, '#ff2a4a'); rect(h.x + 1, h.top, 1, h.bot - h.top, '#fff'); }
        else if (h.state === 'warn' && Math.floor(this.t * 16) % 2) rect(h.x + 1, h.top, 1, h.bot - h.top, '#ff8a9a');
        rect(h.x, h.top - 4, 3, 3, h.state === 'off' ? '#3a3' : '#f33');
      } else if (h.type === 'crusher') {
        const y = h.y ?? h.top;
        rect(h.x + h.w / 2 - 3, h.top - 8, 6, y - h.top + 8, '#7a7a86');
        rect(h.x, y, h.w, 14, '#4a4a56'); rect(h.x, y + 11, h.w, 3, '#2a2a30');
        for (let i = 0; i < h.w; i += 6) rect(h.x + i, y + 2, 3, 6, '#ffcc33');
        if (h.warn && Math.floor(this.t * 12) % 2) rect(h.x, h.bot - 2, h.w, 2, '#ff3a3a');
      } else if (h.type === 'icicle' && h.state !== 'gone') {
        const jx = h.state === 'shake' ? Math.round(Math.sin(this.t * 60)) : 0;
        const img = sprite('icicle', 8, 14, g => { g.fillStyle = '#bfefff'; for (let i = 0; i < 14; i++) { const w = Math.max(1, Math.round(8 - i * 0.55)); g.fillRect(4 - w / 2, i, w, 1); } g.fillStyle = '#fff'; g.fillRect(3, 0, 1, 8); });
        drawSprite(img, h.x + jx, (h.cy ?? h.y) + 15);
      }
    }
  }

  drawHUD() {
    const S = this.session;
    this.players.forEach((p, i) => {
      const x = i === 0 ? 4 : SW - 112;
      const ps = p.ps, def = CHARS[ps.char];
      rect(x, 3, 108, 22, '#000a'); rect(x, 3, 108, 1, i === 0 ? '#ffd23f' : '#47f0ff');
      text((this.coop ? `P${i + 1} ` : '') + def.name, x + 3, 6, i === 0 ? '#ffd23f' : '#47f0ff');
      text('x' + Math.max(0, ps.lives), x + 80, 6, '#fff');
      for (let k = 0; k < def.hp; k++) rect(x + 3 + k * 7, 16, 5, 5, k < p.hp ? '#ff4f6d' : '#402030');
      const wp = WEAPONS[ps.weapon];
      rect(x + 44, 15, 7, 7, wp.color);
      text(wp.name, x + 54, 16, wp.color);
      if (p.state === 'out') text('FUERA', x + 54, 6, '#f55');
    });
    const sc = String(S.score).padStart(7, '0');
    text(sc, SW / 2, 5, '#fff', 'c');
    const lvlName = this.levelIdx === 'bonus' ? 'OCULTO' : 'NIVEL ' + (this.levelIdx + 1);
    text(lvlName, SW / 2, 15, '#9ff7ff', 'c');
    if (!this.coop) text(this.meta.name, SW - 4, 6, '#ccc', 'r');
    if (this.timer !== null) text('TIEMPO ' + Math.ceil(this.timer), SW - 4, 16, this.timer < 10 ? '#f55' : '#ffd84a', 'r');
    if (this.combo >= 3) text('COMBO x' + this.combo, SW / 2, 26, '#ffb030', 'c');
    // boss bar
    if (this.boss && !this.boss.dead) {
      const b = this.boss, wbar = 220, bx = (SW - wbar) / 2, by = SH - 14;
      rect(bx - 2, by - 10, wbar + 4, 18, '#000b');
      text(this.meta.boss + (b.phaseName ? ' · ' + b.phaseName : ''), SW / 2, by - 8, '#ff7a7a', 'c');
      rect(bx, by + 1, wbar, 5, '#401018');
      rect(bx, by + 1, Math.max(0, wbar * b.hp / b.maxHp), 5, '#ff3a4a');
      rect(bx, by + 1, Math.max(0, wbar * b.hp / b.maxHp), 1, '#ffb0b8');
    }
    if (this.banner) {
      const k = this.banner.t / this.banner.max;
      const a = Math.min(1, (1 - k) * 6, k * 4);
      ctx.globalAlpha = Math.max(0, a);
      rect(0, 78, SW, 44, '#000c');
      text(this.banner.title, SW / 2, 86, '#ffd23f', 'c', 2);
      text(this.banner.sub, SW / 2, 108, '#fff', 'c');
      ctx.globalAlpha = 1;
    }
  }
}
