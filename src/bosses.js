// The ten bosses. Each one has its own telegraphed attack pattern; the final boss has three phases.
import { ctx, sprite, drawSprite, rect, shade } from './gfx.js';
import { sfx } from './audio.js';
import { Enemy, registerBoss } from './entity.js';
import { Particle } from './projectiles.js';

const PINK = '#ff4fd8';

function hurtRect(world, x, y, w, h, dmg = 1) {
  for (const p of world.players) if (p.alive && p.x < x + w && p.x + p.w > x && p.y < y + h && p.y + p.h > y) p.hurt(dmg);
}
function beam(x, y, w, h, color, t) {
  rect(x, y, w, h, color);
  rect(x, y + Math.floor(h / 2) - (h > 3 ? 1 : 0), w, h > 3 ? 2 : 1, '#fff');
  if (Math.floor(t * 30) % 2) rect(x, y - 1, w, 1, color);
}
function warnLine(x, y, w, t) { if (Math.floor(t * 16) % 2) rect(x, y, w, 1, '#ff3a3a'); }

class Boss extends Enemy {
  constructor(world, arenaX, gy, w, h, hp, x) {
    super(world, { x: x ?? arenaX + 300, y: gy }, w, h);
    this.isBoss = true; this.persist = true; this.arenaX = arenaX; this.gy = gy;
    this.setHp(hp); this.score = 5000; this.contactDmg = 1; this.dropChance = 0;
    this.state = 'intro'; this.st = 0; this.cycle = 0;
  }
  get left() { return this.arenaX + 8; }
  get right() { return this.arenaX + 376; }
  get ceilY() { return this.world.th.ceil ? 32 : this.world.cam.y + 8; }
  go(s) { this.state = s; this.st = 0; }
  update(dt) {
    this.st += dt;
    if (this.state === 'intro') { this.invuln = true; if (this.st > 1.6) { this.invuln = false; this.next(); } }
    super.update(dt);
  }
  next() { this.go('idle'); }
  behave() {}
  aimAngle(sx = this.cx, sy = this.cy) { const p = this.target(); return p ? Math.atan2(p.cy - sy, p.cx - sx) : Math.PI; }
  fan(sx, sy, n, spread, speed, o = {}, base = this.aimAngle(sx, sy)) {
    for (let i = 0; i < n; i++) {
      const a = base + (n > 1 ? (i / (n - 1) - 0.5) * spread : 0);
      this.world.fireE(sx, sy, Math.cos(a) * speed, Math.sin(a) * speed, o);
    }
    sfx('enemyshot');
  }
  ring(sx, sy, n, speed, off = 0, o = {}) {
    for (let i = 0; i < n; i++) { const a = off + i / n * Math.PI * 2; this.world.fireE(sx, sy, Math.cos(a) * speed, Math.sin(a) * speed, o); }
    sfx('enemyshot');
  }
  lob(sx, sy, tx, T = 1.1, o = {}) {
    const g = this.world.grav, dy = this.gy - 6 - sy;
    this.world.fireE(sx, sy, (tx - sx) / T, (dy - 0.5 * g * T * T) / T, { grav: g, r: 3, ...o });
  }
  dust(x, n = 6, c = '#8a7a6a') { for (let i = 0; i < n; i++) this.world.particles.push(new Particle(x + (Math.random() - 0.5) * 30, this.gy - 2, (Math.random() - 0.5) * 80, -Math.random() * 90, 0.5, c, 3, 300, 'grow')); }
}

// 1 ─ RAÍZ MADRE: a tree-totem. Only its eye is vulnerable, and only while open.
class Treant extends Boss {
  constructor(w, ax, gy) { super(w, ax, gy, 56, 96, 38); this.eye = 0; }
  hitbox() { return { x: this.x + 16, y: this.y + 22, w: 26, h: 20 }; }
  hit(d) { if (this.eye < 0.6) return false; return super.hit(d); }
  next() { const seq = ['seeds', 'sweep', 'seeds', 'spores']; this.go(seq[this.cycle++ % seq.length]); }
  behave(dt) {
    const W = this.world;
    const open = this.state === 'seeds' || this.state === 'spores' || (this.state === 'idle' && this.st > 0.4);
    this.eye += ((open ? 1 : 0) - this.eye) * Math.min(1, dt * 6);
    if (this.state === 'idle' && this.st > 1.4) this.next();
    else if (this.state === 'seeds') {
      const k = Math.floor(this.st / 0.7);
      if (k > (this.k ?? -1) && k < 3) {
        this.k = k; const p = this.target();
        for (const off of [-50, 0, 50]) this.lob(this.x + 10, this.y + 30, (p ? p.cx : this.x - 100) + off - k * 10, 1.0, { color: '#8ee05a', r: 3 });
        sfx('enemyshot');
      }
      if (this.st > 2.4) { this.k = -1; this.go('idle'); }
    } else if (this.state === 'sweep') {
      if (this.st < 0.8) { if (Math.random() < 0.5) this.dust(this.x - 10, 1, '#6b4a2b'); }
      else if (!this.swept) { this.swept = true; W.fireE(this.x - 4, this.gy - 7, -150 * Math.min(1.3, W.diff), 0, { r: 7, color: '#6b4a2b', kind: 'rock', passWalls: true, life: 3 }); W.shakeCam(3); sfx('slam'); }
      if (this.st > 1.8) { this.swept = false; this.go('idle'); }
    } else if (this.state === 'spores') {
      if (this.st % 0.35 < dt && this.st < 2.2) W.fireE(this.arenaX + 20 + Math.random() * 280, this.ceilY + 4, (Math.random() - 0.5) * 20, 45, { r: 3, color: '#c8ff8a', life: 6, warn: true });
      if (this.st > 2.6) this.go('idle');
    }
  }
  draw() {
    const f = Math.floor(this.t * 3) % 2;
    const img = sprite('treant' + f, 72, 100, g => {
      g.fillStyle = '#4a2f18'; g.fillRect(16, 30, 40, 70); g.fillStyle = '#6b4a2b'; g.fillRect(19, 30, 34, 70);
      for (let i = 0; i < 6; i++) { g.fillStyle = '#3a2410'; g.fillRect(22 + i * 5, 50 + (i % 3) * 9, 1, 14); }
      g.fillStyle = '#4a2f18'; g.fillRect(4, 90, 20, 10); g.fillRect(48, 92, 22, 8); g.fillRect(10, 84, 12, 8);
      g.fillStyle = '#2e7a2a'; g.beginPath(); g.arc(36, 22, 26 + f, 0, 7); g.fill();
      g.fillStyle = '#56c23a'; g.beginPath(); g.arc(30, 16, 14, 0, 7); g.fill(); g.beginPath(); g.arc(48, 22, 10, 0, 7); g.fill();
      g.fillStyle = '#7a7e86'; g.fillRect(10, 18, 8, 4); g.fillRect(50, 8, 6, 3); g.fillStyle = PINK; g.fillRect(12, 19, 2, 2); g.fillRect(52, 9, 2, 1);
      g.fillStyle = '#2a1608'; g.fillRect(26, 70, 20, 8); g.fillStyle = '#e8d8a0'; for (let i = 0; i < 4; i++) g.fillRect(28 + i * 5, 70, 2, 3);
    });
    drawSprite(img, this.cx, this.y + this.h + 1, false, this.flash > 0);
    const ex = this.x + 16, ey = this.y + 24;
    rect(ex, ey, 26, 16, '#1a0e06');
    const o = Math.round(this.eye * 7);
    if (o > 0) { rect(ex + 2, ey + 8 - o, 22, o * 2, '#f4f0e0'); const p = this.target(); const lx = p ? Math.max(-5, Math.min(5, (p.cx - this.cx) / 30)) : -4; rect(ex + 10 + lx, ey + 8 - Math.min(o, 4), 6, Math.min(o, 4) * 2, this.flash > 0 ? '#fff' : PINK); }
  }
}

// 2 ─ HALCÓN DE CHATARRA: scrap gunship that strafes, bombs and fires rocket salvos.
class Gunship extends Boss {
  constructor(w, ax, gy) { super(w, ax, gy, 64, 26, 44); this.gravity = false; this.y = gy - 150; this.x = ax + 300; this.vx = 0; this.light = 0; }
  next() { const seq = ['strafe', 'bomb', 'rockets', 'strafe', 'bomb']; this.go(seq[this.cycle++ % seq.length]); this.k = 0; }
  behave(dt) {
    const W = this.world, p = this.target();
    const bob = Math.sin(this.t * 3) * 4;
    this.light = Math.max(0, this.light - dt);
    if (this.state === 'idle') { this.vx *= 0.9; if (this.st > 1) this.next(); }
    else if (this.state === 'strafe') {
      const tx = p ? p.cx - this.w / 2 : this.x;
      this.vx += (Math.sign(tx - this.x) * 90 - this.vx) * dt * 1.5;
      if (this.st > 0.6 && this.st % 0.28 < dt && this.k < 6) { this.k++; this.fan(this.cx, this.y + this.h, 1, 0, 140, { r: 2, color: '#ffe066' }); }
      if (this.st > 2.8) this.go('idle');
    } else if (this.state === 'bomb') {
      const tx = p ? p.cx - this.w / 2 : this.x;
      this.vx += (Math.sign(tx - this.x) * 120 - this.vx) * dt * 2;
      if (this.st < 0.8) this.light = 0.1;
      else if (this.st % 0.4 < dt && this.k < 4) { this.k++; W.fireE(this.cx, this.y + this.h, this.vx * 0.5, 30, { grav: 400, r: 4, color: '#3a3e48', onDeath: (wd, b) => wd.explode(b.x, b.y, 20, { small: true, hurtPlayers: true }) }); }
      if (this.st > 2.6) this.go('idle');
    } else if (this.state === 'rockets') {
      const side = (p && p.cx < this.arenaX + 192) ? this.arenaX + 300 : this.arenaX + 20;
      this.vx += (Math.sign(side - this.x) * 110 - this.vx) * dt * 2;
      if (this.st > 1.2 && this.st % 0.5 < dt && this.k < 3) { this.k++; this.fan(this.cx, this.cy + 6, 3, 0.5, 105, { r: 3, color: '#ff7a3d' }); }
      if (this.st > 3) this.go('idle');
    }
    this.x = Math.max(this.left, Math.min(this.right - this.w, this.x + this.vx * dt));
    this.y = this.gy - 150 + bob + (this.state === 'bomb' ? 20 : 0);
    if (Math.random() < 0.3) W.particles.push(new Particle(this.x + 4, this.y + 8, -20, -20, 0.6, '#555', 3, 0, 'grow'));
  }
  draw() {
    const f = Math.floor(this.t * 20) % 2;
    const img = sprite('gunship' + f, 76, 34, g => {
      g.fillStyle = '#5a5f6a'; g.fillRect(0, 12, 26, 5); g.fillRect(0, 6, 4, 10);
      g.fillStyle = '#7a6a5a'; g.fillRect(20, 8, 46, 20); g.fillStyle = '#9a8a7a'; g.fillRect(22, 8, 42, 3);
      g.fillStyle = '#2a1a2a'; g.fillRect(52, 12, 14, 9); g.fillStyle = PINK; g.fillRect(55, 14, 9, 4);
      g.fillStyle = '#3a3e48'; g.fillRect(40, 3, 4, 6); g.fillRect(28, 28, 32, 2); g.fillRect(32, 26, 2, 4); g.fillRect(54, 26, 2, 4);
      g.fillStyle = '#c8ccd8'; if (f) g.fillRect(14, 1, 58, 2); else g.fillRect(30, 1, 26, 2);
      g.fillStyle = '#4a8a3a'; g.fillRect(24, 22, 6, 3); g.fillRect(34, 24, 4, 3);
      g.fillStyle = '#b5643a'; g.fillRect(26, 14, 3, 3); g.fillRect(44, 18, 4, 2);
    });
    drawSprite(img, this.cx + 4, this.y + this.h + 6, this.vx > 20, this.flash > 0);
    if (this.light > 0 && Math.floor(this.t * 16) % 2) rect(this.cx - 2, this.y + this.h + 2, 4, 3, '#ff3a3a');
  }
}

// 3 ─ GUSANO DE CUARZO: burrows, telegraphs with dust, then leaps across in an arc.
class Worm extends Boss {
  constructor(w, ax, gy) { super(w, ax, gy, 24, 24, 48, ax + 250); this.gravity = false; this.contact = false; this.segs = []; this.hidden = true; this.invuln = true; }
  hit(d) { if (this.hidden) return false; return super.hit(d); }
  next() { this.go('under'); }
  behave(dt) {
    const W = this.world;
    if (this.state === 'idle') this.go('under');
    if (this.state === 'under') {
      this.hidden = true; this.invuln = true;
      if (this.st < dt * 1.5) { const p = this.target(); const px = p ? p.cx : this.arenaX + 192; this.dir = px < this.arenaX + 192 ? 1 : -1; this.x0 = Math.max(this.left + 20, Math.min(this.right - 20, px - this.dir * 40)); this.span = 150 + Math.random() * 60; }
      if (this.st > 0.3 && Math.random() < 0.6) this.dust(this.x0, 1, '#8a6fd1');
      if (this.st > 0.3 && this.st % 0.3 < dt) W.shakeCam(1.5);
      if (this.st > 1.2) { this.go('leap'); this.hidden = false; this.invuln = false; this.shards(this.x0); }
    } else if (this.state === 'leap') {
      const T = 1.9, k = Math.min(1, this.st / T);
      const hx = this.x0 + this.dir * this.span * k, hy = this.gy + 10 - Math.sin(k * Math.PI) * 120;
      this.x = hx - this.w / 2; this.y = hy - this.h / 2;
      this.segs.unshift({ x: this.cx, y: this.cy }); if (this.segs.length > 40) this.segs.pop();
      if (k >= 1) { this.shards(this.cx); this.go('sink'); }
      if (this.st > 0.9 && !this.spat && W.diff > 1.1) { this.spat = true; this.ring(this.cx, this.cy, 8, 90, 0, { kind: 'shard', r: 3, color: '#c4a8ff' }); }
    } else if (this.state === 'sink') {
      this.y += 140 * dt; this.segs.unshift({ x: this.cx, y: this.cy }); if (this.segs.length > 40) this.segs.pop();
      if (this.st > 0.8) { this.segs = []; this.spat = false; this.y = this.gy + 40; this.go('under'); }
    }
    // body contact
    if (!this.hidden) {
      hurtRect(W, this.x + 3, this.y + 3, this.w - 6, this.h - 6);
      for (let i = 4; i < this.segs.length; i += 5) { const s = this.segs[i]; if (s.y < this.gy) hurtRect(W, s.x - 7, s.y - 7, 14, 14); }
    }
  }
  shards(x) {
    this.dust(x, 10, '#c4a8ff'); this.world.shakeCam(4); sfx('slam');
    for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * 0.35; this.world.fireE(x, this.gy - 8, Math.cos(a) * 120, Math.sin(a) * 160, { grav: 260, kind: 'shard', r: 3, color: '#c4a8ff' }); }
  }
  draw() {
    for (let i = this.segs.length - 1; i >= 4; i -= 5) {
      const s = this.segs[i]; if (s.y > this.gy + 6) continue;
      const r = 9 - i / 12;
      rect(s.x - r - 1, s.y - r - 1, r * 2 + 2, r * 2 + 2, '#0c0a14'); rect(s.x - r, s.y - r, r * 2, r * 2, '#5a3f9a'); rect(s.x - r + 2, s.y - r, r, 2, '#c4a8ff');
      rect(s.x - 1, s.y - r - 4, 2, 4, '#e0d0ff');
    }
    if (this.hidden || this.y > this.gy + 8) return;
    const ang = this.segs.length > 2 ? Math.atan2(this.segs[0].y - this.segs[2].y, this.segs[0].x - this.segs[2].x) : 0;
    const img = sprite('wormhead', 30, 30, g => {
      g.fillStyle = '#5a3f9a'; g.fillRect(3, 5, 22, 20); g.fillStyle = '#8a6fd1'; g.fillRect(5, 5, 18, 4);
      g.fillStyle = '#e0d0ff'; g.fillRect(25, 6, 5, 3); g.fillRect(25, 21, 5, 3); g.fillRect(8, 0, 3, 5); g.fillRect(16, 0, 3, 5);
      g.fillStyle = PINK; g.fillRect(18, 10, 4, 4); g.fillStyle = '#1a1020'; g.fillRect(22, 13, 6, 4);
    });
    ctx.save(); ctx.translate(Math.round(this.cx), Math.round(this.cy)); ctx.rotate(ang);
    ctx.drawImage(this.flash > 0 ? sprite('wormheadF', 30, 30, g => { g.fillStyle = '#fff'; g.fillRect(3, 5, 22, 20); }) : img, -16, -16);
    ctx.restore();
  }
}

// 4 ─ CENTINELA H-7: fortress wall with gun pods, floor laser (jump) and high laser (crouch).
class Sentinel extends Boss {
  constructor(w, ax, gy) { super(w, ax, gy, 64, 150, 52, ax + 384 - 40); this.gravity = false; this.contact = false; this.beamOn = null; this.coreOpen = 0; }
  hitbox() { return { x: this.x + 6, y: this.gy - 84, w: 20, h: 26 }; }
  hit(d) { if (this.coreOpen < 0.5) return false; return super.hit(d); }
  next() { const seq = ['pods', 'floor', 'pods', 'high', 'vent']; this.go(seq[this.cycle++ % seq.length]); this.k = 0; }
  behave(dt) {
    const W = this.world;
    const wantOpen = this.state === 'vent' || this.state === 'pods' || this.state === 'idle';
    this.coreOpen += ((wantOpen ? 1 : 0) - this.coreOpen) * Math.min(1, dt * 5);
    this.beamOn = null;
    if (this.state === 'idle' && this.st > 0.9) this.next();
    else if (this.state === 'pods') {
      if (this.st > 0.5 && this.st % 0.45 < dt && this.k < 6) { const py = this.k % 2 ? this.gy - 120 : this.gy - 40; this.k++; this.fan(this.x - 4, py, 2, 0.25, 120, { r: 2, color: '#ff3a3a' }, this.aimAngle(this.x - 4, py)); }
      if (this.st > 3.2) this.go('idle');
    } else if (this.state === 'floor' || this.state === 'high') {
      const y = this.state === 'floor' ? this.gy - 7 : this.gy - 25;
      const h = this.state === 'floor' ? 7 : 10;
      if (this.st > 1 && this.st < 1.7) { this.beamOn = { y, h }; hurtRect(W, this.arenaX, y, this.x - this.arenaX, h); if (this.st % 0.1 < dt) sfx('laser'); }
      this.beamWarn = this.st < 1 ? { y, h } : null;
      if (this.st > 2.2) this.go('idle');
    } else if (this.state === 'vent') {
      if (this.st % 0.6 < dt) for (let i = 0; i < 6; i++) W.particles.push(new Particle(this.x + 16, this.gy - 70, -40 - Math.random() * 40, (Math.random() - 0.5) * 30, 0.5, '#ddd', 3, 0, 'grow'));
      if (this.st > 2.6) this.go('idle');
    }
  }
  draw() {
    const img = sprite('sentinel', 64, 150, g => {
      g.fillStyle = '#3a4334'; g.fillRect(8, 0, 56, 150); g.fillStyle = '#4a5240'; g.fillRect(10, 0, 52, 150);
      for (let y = 6; y < 150; y += 18) { g.fillStyle = '#2a3024'; g.fillRect(10, y, 52, 2); g.fillStyle = '#ffd23f'; g.fillRect(44, y + 6, 10, 3); }
      g.fillStyle = '#5a5f6a'; g.fillRect(0, 22, 16, 14); g.fillRect(0, 102, 16, 14);
      g.fillStyle = '#1a1a20'; g.fillRect(0, 27, 6, 4); g.fillRect(0, 107, 6, 4);
      g.fillStyle = '#20251a'; g.fillRect(4, 62, 26, 32);
    });
    drawSprite(img, this.x + 32, this.gy + 1, false, false);
    const o = this.coreOpen;
    rect(this.x + 6, this.gy - 84, 20, 26, '#1a0a10');
    const c = this.flash > 0 ? '#fff' : PINK;
    rect(this.x + 10, this.gy - 79, 12, 16, shade('#ff4fd8', -0.6));
    if (o > 0.1) rect(this.x + 12, this.gy - 77, 8, 12 * o, c);
    rect(this.x + 6, this.gy - 84, 20, Math.round(13 * (1 - o)), '#5a5f6a'); rect(this.x + 6, this.gy - 58 - Math.round(13 * (1 - o)), 20, Math.round(13 * (1 - o)), '#5a5f6a');
    if (this.beamWarn) warnLine(this.arenaX, this.beamWarn.y + Math.floor(this.beamWarn.h / 2), this.x - this.arenaX, this.t);
    if (this.beamOn) beam(this.arenaX, this.beamOn.y, this.x - this.arenaX, this.beamOn.h, '#ff2a4a', this.t);
  }
}

// 5 ─ ESCORPIÓN ÓXIDO: tank-scorpion with mortar shells, stinger laser and a ground charge.
class Scorpion extends Boss {
  constructor(w, ax, gy) { super(w, ax, gy, 72, 34, 54); this.face = -1; this.tail = 0; }
  next() { const seq = ['mortar', 'stinger', 'charge', 'mortar', 'stinger']; this.go(seq[this.cycle++ % seq.length]); this.k = 0; }
  behave(dt) {
    const W = this.world, p = this.target();
    this.physics(dt);
    this.tail += ((this.state === 'stinger' ? 1 : 0) - this.tail) * Math.min(1, dt * 4);
    if (this.state !== 'charge' && p) this.face = p.cx < this.cx ? -1 : 1;
    if (this.state === 'idle') { this.vx = this.face * 25; if (this.st > 1.1) this.next(); }
    else if (this.state === 'mortar') {
      this.vx = 0;
      if (this.st > 0.4 && this.st % 0.5 < dt && this.k < 3) { this.k++; this.lob(this.cx, this.y, (p ? p.cx : this.cx - 100) + (this.k - 2) * 40, 1.1, { color: '#ffb030', onDeath: (wd, b) => wd.explode(b.x, b.y, 20, { small: true, hurtPlayers: true }) }); sfx('enemyshot'); }
      if (this.st > 2.2) this.go('idle');
    } else if (this.state === 'stinger') {
      this.vx = 0;
      const sx = this.cx - this.face * 20, sy = this.y - 30;
      if (this.st > 0.9 && this.st < 1.6 && this.st % 0.07 < dt) { const a = this.lockA ?? (this.lockA = this.aimAngle(sx, sy)); W.fireE(sx, sy, Math.cos(a) * 230, Math.sin(a) * 230, { kind: 'beam', r: 4, color: '#ff4fd8' }); sfx('laser'); }
      if (this.st > 2.1) { this.lockA = null; this.go('idle'); }
    } else if (this.state === 'charge') {
      if (this.st < 0.7) { this.vx = 0; if (Math.random() < 0.6) this.dust(this.cx + this.face * -30, 1); }
      else { this.vx = this.face * 210 * Math.min(1.2, W.diff); if (this.hitWall || this.x < this.left || this.x + this.w > this.right) { this.vx = 0; W.shakeCam(5); sfx('slam'); this.go('idle'); } }
    }
    this.x = Math.max(this.left, Math.min(this.right - this.w, this.x));
  }
  draw() {
    const f = Math.floor(this.t * (Math.abs(this.vx) > 5 ? 14 : 3)) % 2;
    const img = sprite('scorp' + f, 80, 40, g => {
      g.fillStyle = '#2a2a30'; g.fillRect(6, 30, 64, 10); g.fillStyle = '#5a5f6a';
      for (let i = 0; i < 8; i++) g.fillRect(8 + i * 8 + f * 4, 33, 3, 4);
      g.fillStyle = '#9a4a2a'; g.fillRect(10, 14, 56, 18); g.fillStyle = '#c86a3a'; g.fillRect(12, 14, 52, 4);
      g.fillStyle = '#7a3a1a'; g.fillRect(0, 18, 14, 8); g.fillRect(0, 12, 6, 6); g.fillRect(0, 26, 6, 5);
      g.fillStyle = '#1a1020'; g.fillRect(14, 18, 8, 5); g.fillStyle = PINK; g.fillRect(16, 19, 3, 3);
      g.fillStyle = '#4a8a3a'; g.fillRect(40, 12, 8, 3); g.fillStyle = '#5a5f6a'; g.fillRect(30, 8, 12, 7); g.fillRect(22, 10, 10, 3);
    });
    drawSprite(img, this.cx, this.y + this.h + 2, this.face > 0, this.flash > 0);
    // tail: chain of segments from the back
    const bx = this.cx - this.face * 30, by = this.y + 6;
    for (let i = 0; i < 6; i++) {
      const k = i / 5, a = -Math.PI / 2 - this.face * (0.3 + k * (0.9 + this.tail * 0.6));
      const x = bx + Math.cos(a) * k * 10 * (1 + this.tail) - this.face * k * 10, y = by - k * 28 - this.tail * 6 * k;
      rect(x - 4, y - 4, 8, 8, '#0c0a14'); rect(x - 3, y - 3, 6, 6, i === 5 ? PINK : '#b5643a');
    }
  }
}

// 6 ─ TITÁN DE ESCARCHA: leaps that make icicles fall, rolling boulders and frost breath.
class Titan extends Boss {
  constructor(w, ax, gy) { super(w, ax, gy, 44, 60, 58); this.face = -1; }
  next() { const seq = ['leap', 'breath', 'leap', 'boulder']; this.go(seq[this.cycle++ % seq.length]); this.k = 0; }
  behave(dt) {
    const W = this.world, p = this.target();
    const wasGround = this.onGround;
    this.physics(dt);
    if (this.onGround) this.vx = 0;
    if (p && this.onGround) this.face = p.cx < this.cx ? -1 : 1;
    if (this.state === 'idle' && this.st > 1.1) this.next();
    else if (this.state === 'leap') {
      if (this.st > 0.55 && !this.jumped) { this.jumped = true; const tx = p ? p.cx : this.cx; this.vy = -420 * Math.sqrt(W.grav / 900); this.vx = Math.max(-200, Math.min(200, (tx - this.cx) / 0.9)); sfx('jump'); }
      if (this.jumped && this.st > 0.7 && this.onGround && !wasGround) {
        W.shakeCam(7); sfx('slam'); this.dust(this.cx, 12, '#e8f4ff');
        for (let i = 0; i < 4 + Math.floor(W.diff); i++) W.fireE(this.arenaX + 20 + Math.random() * 344, W.cam.y - 4, 0, 30 + Math.random() * 40, { grav: 300, kind: 'shard', r: 3, color: '#bfefff', warn: true });
        hurtRect(W, this.x - 20, this.gy - 10, this.w + 40, 10);
        this.jumped = false; this.go('idle');
      }
    } else if (this.state === 'breath') {
      if (this.st > 0.6 && this.st < 1.8 && this.st % 0.08 < dt) { const a = (this.face < 0 ? Math.PI : 0) + Math.sin(this.st * 6) * 0.4 + 0.15 * this.face; W.fireE(this.cx + this.face * 18, this.y + 18, Math.cos(a) * 150, Math.sin(a) * 150, { r: 3, color: '#bfefff', life: 1.2 }); }
      if (this.st > 2.2) this.go('idle');
    } else if (this.state === 'boulder') {
      if (this.st > 0.6 && this.k < 1 + (W.diff > 1.4 ? 1 : 0) && this.st % 0.8 < dt) {
        this.k++; const e = W.spawnEnemy({ type: 'roller', x: this.cx + this.face * 26, y: this.gy }); if (e) { e.face = this.face; e.started = true; }
      }
      if (this.st > 2) this.go('idle');
    }
    this.x = Math.max(this.left, Math.min(this.right - this.w, this.x));
  }
  draw() {
    const crouch = (this.state === 'leap' && !this.jumped) ? 4 : 0;
    const f = Math.floor(this.t * 3) % 2, breath = this.state === 'breath' && this.st > 0.4;
    const img = sprite('titan' + crouch + f + (breath ? 'b' : ''), 56, 64, g => {
      const y0 = crouch;
      g.fillStyle = '#5f7f9f'; g.fillRect(8, 52, 12, 12); g.fillRect(34, 52, 12, 12);
      g.fillStyle = '#e8f4ff'; g.fillRect(4, 16 + y0, 46, 38); g.fillStyle = '#bfd8ee'; g.fillRect(6, 40 + y0, 42, 12);
      g.fillStyle = '#7f97b0'; g.fillRect(18, 22 + y0, 20, 18);
      g.fillStyle = '#e8f4ff'; g.fillRect(12, 0 + y0, 30, 20); g.fillStyle = '#1a2a3a'; g.fillRect(30, 6 + y0, 12, 8);
      g.fillStyle = '#47f0ff'; g.fillRect(34, 8 + y0, 3, 3); g.fillRect(39, 8 + y0, 2, 3);
      if (breath) { g.fillStyle = '#bfefff'; g.fillRect(40, 12 + y0, 6, 3); }
      g.fillStyle = '#e8f4ff'; g.fillRect(0, 22 + y0 + f, 8, 24); g.fillRect(48, 22 + y0 - f, 8, 24);
      g.fillStyle = '#9fe4ff'; g.fillRect(14, -0 + y0, 4, 4); g.fillRect(24, -2 + y0 + 2, 3, 3);
      g.fillStyle = PINK; g.fillRect(22, 28 + y0, 4, 4);
    });
    drawSprite(img, this.cx, this.y + this.h + 1, this.face < 0, this.flash > 0);
  }
}

// 7 ─ MARTILLO PRIME: a floating core with two tracking ceiling crushers.
class Hammer extends Boss {
  constructor(w, ax, gy) {
    super(w, ax, gy, 36, 36, 58, ax + 192); this.gravity = false; this.y = gy - 140; this.baseY = this.y;
    this.crushers = [0, 1].map(i => ({ x: ax + 60 + i * 230, y: 32, state: 'track', st: i * 1.2, w: 40 }));
  }
  next() { const seq = ['sparks', 'ring', 'sparks', 'rest']; this.go(seq[this.cycle++ % seq.length]); this.k = 0; }
  behave(dt) {
    const W = this.world, p = this.target();
    this.x = this.arenaX + 192 - this.w / 2 + Math.sin(this.t * 0.7) * 90; this.y = this.baseY + Math.sin(this.t * 1.6) * 10;
    if (this.state === 'idle' && this.st > 0.8) this.next();
    else if (this.state === 'sparks') {
      if (this.st % 0.5 < dt && this.k < 4) { this.k++; for (let i = 0; i < 3; i++) W.fireE(this.cx, this.cy + 10, (Math.random() - 0.5) * 220, -60 - Math.random() * 60, { grav: 420, r: 2, color: '#ffcc33', life: 3 }); sfx('enemyshot'); }
      if (this.st > 2.2) this.go('idle');
    } else if (this.state === 'ring') {
      if (this.st > 0.5 && this.st % 0.6 < dt && this.k < 2) { this.k++; this.ring(this.cx, this.cy, 10, 90, this.k * 0.3, { r: 3, color: '#ff7a3d' }); }
      if (this.st > 1.8) this.go('idle');
    } else if (this.state === 'rest' && this.st > 1.4) this.go('idle');
    const ceil = W.th.ceil ? 32 : W.cam.y;
    for (const c of this.crushers) {
      c.st += dt;
      if (c.state === 'track') { if (p) c.x += Math.max(-60 * dt, Math.min(60 * dt, p.cx - c.w / 2 - c.x)); c.x = Math.max(this.left, Math.min(this.right - c.w, c.x)); c.y = ceil; if (c.st > 2.2) { c.state = 'warn'; c.st = 0; } }
      else if (c.state === 'warn') { if (c.st > 0.6) { c.state = 'slam'; c.st = 0; } }
      else if (c.state === 'slam') { c.y = Math.min(this.gy - 20, c.y + 600 * dt); if (c.y >= this.gy - 20) { c.state = 'down'; c.st = 0; W.shakeCam(4); sfx('slam'); } hurtRect(W, c.x, c.y, c.w, 20, 1); }
      else if (c.state === 'down') { hurtRect(W, c.x, c.y, c.w, 20, 1); if (c.st > 0.6) { c.state = 'rise'; c.st = 0; } }
      else if (c.state === 'rise') { c.y -= 120 * dt; if (c.y <= ceil) { c.state = 'track'; c.st = Math.random(); } }
    }
  }
  draw() {
    for (const c of this.crushers) {
      const top = this.world.th.ceil ? 32 : this.world.cam.y;
      rect(c.x + c.w / 2 - 4, top, 8, c.y - top, '#7a7a86');
      rect(c.x, c.y, c.w, 20, '#4a4a56'); rect(c.x, c.y + 16, c.w, 4, '#2a2a30');
      for (let i = 2; i < c.w; i += 8) rect(c.x + i, c.y + 4, 4, 8, '#ffcc33');
      const shadowA = c.state === 'warn' || c.state === 'track';
      if (shadowA) rect(c.x + 4, this.gy - 2, c.w - 8, 2, c.state === 'warn' && Math.floor(this.t * 16) % 2 ? '#ff3a3a' : '#00000088');
    }
    const f = Math.floor(this.t * 8) % 4;
    const img = sprite('hammer' + f, 40, 40, g => {
      g.fillStyle = '#5a4a40'; g.beginPath(); g.arc(20, 20, 18, 0, 7); g.fill();
      g.fillStyle = '#9a8a7a'; for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + f * 0.2; g.fillRect(20 + Math.cos(a) * 17 - 3, 20 + Math.sin(a) * 17 - 3, 6, 6); }
      g.fillStyle = '#2a1a14'; g.beginPath(); g.arc(20, 20, 11, 0, 7); g.fill();
      g.fillStyle = '#ff7a3d'; g.beginPath(); g.arc(20, 20, 6 + (f % 2), 0, 7); g.fill(); g.fillStyle = '#fff3a0'; g.fillRect(18, 18, 3, 3);
    });
    drawSprite(img, this.cx, this.y + this.h + 3, false, this.flash > 0);
  }
}

// 8 ─ QUIMERA G-0: teleporting mutant with acid puddles, tentacle swipe and spawned blobs.
class Chimera extends Boss {
  constructor(w, ax, gy) { super(w, ax, gy, 40, 40, 62); this.face = -1; this.alpha = 1; this.puddles = []; this.swipe = 0; }
  hit(d) { if (this.alpha < 0.5) return false; return super.hit(d); }
  next() {
    const half = this.hp < this.maxHp / 2;
    const seq = half ? ['teleport', 'acid', 'spawn', 'swipe', 'teleport', 'acid'] : ['teleport', 'acid', 'swipe', 'acid'];
    this.go(seq[this.cycle++ % seq.length]); this.k = 0;
  }
  behave(dt) {
    const W = this.world, p = this.target();
    this.physics(dt);
    if (p && this.state !== 'swipe') this.face = p.cx < this.cx ? -1 : 1;
    this.puddles = this.puddles.filter(q => (q.t -= dt) > 0);
    for (const q of this.puddles) hurtRect(W, q.x - 12, this.gy - 4, 24, 4);
    if (this.state === 'idle' && this.st > 0.9) this.next();
    else if (this.state === 'teleport') {
      if (this.st < 0.4) this.alpha = 1 - this.st / 0.4;
      else if (!this.moved) { this.moved = true; const far = p && p.cx < this.arenaX + 192 ? this.arenaX + 290 : this.arenaX + 60; this.x = far + (Math.random() - 0.5) * 40; this.y = this.gy - this.h; }
      else this.alpha = Math.min(1, (this.st - 0.4) / 0.4);
      if (this.st > 0.9) { this.moved = false; this.alpha = 1; this.go('idle'); }
    } else if (this.state === 'acid') {
      if (this.st > 0.5 && this.st % 0.3 < dt && this.k < 5) {
        this.k++; const tx = (p ? p.cx : this.cx) + (this.k - 3) * 30;
        this.lob(this.cx, this.y + 8, tx, 0.9, { color: '#3aff6a', onDeath: (wd, b) => { this.puddles.push({ x: b.x, t: 3 }); wd.spark(b.x, b.y, '#3aff6a'); } });
        sfx('enemyshot');
      }
      if (this.st > 2.3) this.go('idle');
    } else if (this.state === 'swipe') {
      this.swipe = this.st < 0.6 ? 0 : Math.min(1, (this.st - 0.6) / 0.15);
      if (this.st > 0.6 && this.st < 1) hurtRect(W, this.face < 0 ? this.x - 70 : this.x + this.w, this.y + 14, 70, 14);
      if (this.st > 1.3) { this.swipe = 0; this.go('idle'); }
    } else if (this.state === 'spawn') {
      if (this.st > 0.5 && this.k < 2 && W.enemies.length < 7) { this.k++; W.spawnEnemy({ type: 'mutant', x: this.cx + (this.k * 2 - 3) * 12, y: this.gy, small: true, vx: (this.k * 2 - 3) * 80 }); }
      if (this.st > 1.2) this.go('idle');
    }
    this.x = Math.max(this.left, Math.min(this.right - this.w, this.x));
  }
  draw() {
    for (const q of this.puddles) { rect(q.x - 12, this.gy - 3, 24, 3, '#3aff6a'); rect(q.x - 10, this.gy - 4, 20, 1, '#a8ffb0'); }
    if (this.state === 'swipe' && this.st < 0.6 && Math.floor(this.t * 16) % 2) warnLine(this.face < 0 ? this.x - 70 : this.x + this.w, this.y + 21, 70, this.t);
    if (this.swipe > 0) { const L = 70 * this.swipe; const sx = this.face < 0 ? this.cx - L : this.cx; rect(sx, this.y + 18, L, 6, '#2aa84a'); rect(sx, this.y + 18, L, 2, '#6aff8a'); }
    ctx.globalAlpha = Math.max(0.1, this.alpha);
    const f = Math.floor(this.t * 5) % 2;
    const img = sprite('chim' + f, 48, 44, g => {
      g.fillStyle = '#2aa84a'; g.beginPath(); g.arc(24, 26, 18 + f, 0, 7); g.fill();
      g.fillStyle = '#6aff8a'; g.beginPath(); g.arc(18, 18, 7, 0, 7); g.fill();
      g.fillStyle = '#c8d8d8'; g.fillRect(6, 34, 36, 8); g.fillStyle = '#6a7a80'; g.fillRect(6, 40, 36, 2);
      g.fillStyle = '#fff'; g.fillRect(28, 16, 8, 8); g.fillRect(36, 22, 6, 6); g.fillStyle = '#1a1020'; g.fillRect(31, 19, 4, 4); g.fillRect(38, 24, 3, 3);
      g.fillStyle = PINK; g.fillRect(10, 26, 4, 4); g.fillRect(20, 30, 3, 3);
      g.fillStyle = '#1a6a2a'; g.fillRect(2, 20 - f, 4, 10); g.fillRect(42, 30 + f, 5, 6);
    });
    drawSprite(img, this.cx, this.y + this.h + 2, this.face < 0, this.flash > 0);
    ctx.globalAlpha = 1;
  }
}

// Shield orb used by the orbital core: invulnerable, blocks bullets, hurts on contact.
class Orb extends Enemy {
  constructor(world) { super(world, { x: 0, y: 0 }, 12, 12); this.invuln = true; this.gravity = false; this.persist = true; this.hp = this.maxHp = 1; this.score = 0; }
  behave() {}
  draw() { rect(this.x, this.y, 12, 12, '#0c0a14'); rect(this.x + 1, this.y + 1, 10, 10, '#6a7aa0'); rect(this.x + 3, this.y + 3, 6, 6, '#47f0ff'); rect(this.x + 3, this.y + 3, 2, 2, '#fff'); }
}

// 9 ─ NÚCLEO ORBITAL: floating core guarded by rotating orbs; spiral and ring bullet patterns.
class Orbital extends Boss {
  constructor(w, ax, gy) {
    super(w, ax, gy, 30, 30, 62, ax + 260); this.gravity = false; this.cy0 = gy - 110; this.spin = 0;
    this.orbs = [0, 1, 2, 3].map(() => new Orb(w)); for (const o of this.orbs) w.enemies.push(o);
  }
  next() { const seq = ['spiral', 'burst', 'aimed', 'spiral', 'burst']; this.go(seq[this.cycle++ % seq.length]); this.k = 0; }
  behave(dt) {
    const W = this.world;
    this.x = this.arenaX + 230 + Math.sin(this.t * 0.6) * 90 - this.w / 2;
    this.y = this.cy0 + Math.sin(this.t * 1.2) * 30 - this.h / 2;
    const spd = this.state === 'spiral' ? 2.6 : 1.3;
    this.spin += dt * spd;
    this.orbs.forEach((o, i) => { const a = this.spin + i * Math.PI / 2; o.x = this.cx + Math.cos(a) * 34 - 6; o.y = this.cy + Math.sin(a) * 34 - 6; });
    if (this.state === 'idle' && this.st > 1) this.next();
    else if (this.state === 'spiral') {
      if (this.st > 0.4 && this.st % 0.12 < dt) { const a = this.st * 3.2; for (const d of [0, Math.PI]) W.fireE(this.cx, this.cy, Math.cos(a + d) * 85, Math.sin(a + d) * 85, { r: 3, color: '#47f0ff', life: 6 }); }
      if (this.st > 3.2) this.go('idle');
    } else if (this.state === 'burst') {
      if (this.st > 0.4 && this.st % 0.7 < dt && this.k < 3) { this.k++; this.ring(this.cx, this.cy, 12, 80, this.k * 0.26, { r: 3, color: PINK, life: 6 }); }
      if (this.st > 2.5) this.go('idle');
    } else if (this.state === 'aimed') {
      if (this.st > 0.5 && this.st % 0.35 < dt && this.k < 4) { this.k++; this.fan(this.cx, this.cy, 3, 0.4, 120, { r: 3, color: '#ffe066' }); }
      if (this.st > 2) this.go('idle');
    }
  }
  die() { super.die(); for (const o of this.orbs) { o.dead = true; this.world.explode(o.cx, o.cy, 10, { small: true, noSound: true }); } }
  draw() {
    const f = Math.floor(this.t * 6) % 2;
    const img = sprite('orbital' + f, 34, 34, g => {
      g.fillStyle = '#40465a'; g.beginPath(); g.arc(17, 17, 16, 0, 7); g.fill();
      g.fillStyle = '#a0a8c0'; g.fillRect(2, 15, 30, 4); g.fillRect(15, 2, 4, 30);
      g.fillStyle = '#1a1030'; g.beginPath(); g.arc(17, 17, 9, 0, 7); g.fill();
      g.fillStyle = f ? PINK : '#ff9af0'; g.beginPath(); g.arc(17, 17, 6, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillRect(14, 14, 3, 3);
    });
    drawSprite(img, this.cx, this.y + this.h + 3, false, this.flash > 0);
  }
}

// Homing missile used by the final boss (shootable).
class Missile extends Enemy {
  constructor(world, x, y, a) { super(world, { x, y }, 8, 6); this.hp = this.maxHp = 1; this.gravity = false; this.score = 50; this.a = a; this.life = 3.2; this.dropChance = 0; }
  behave(dt) {
    this.life -= dt;
    const p = this.target();
    if (p && this.life > 1.4) { const ta = Math.atan2(p.cy - this.cy, p.cx - this.cx); let d = ta - this.a; while (d > Math.PI) d -= 6.283; while (d < -Math.PI) d += 6.283; this.a += Math.max(-2.2 * dt, Math.min(2.2 * dt, d)); }
    const sp = 95 + (3.2 - this.life) * 20;
    this.x += Math.cos(this.a) * sp * dt; this.y += Math.sin(this.a) * sp * dt;
    if (Math.random() < 0.6) this.world.particles.push(new Particle(this.cx, this.cy, 0, 0, 0.3, '#aaa', 2, 0, 'grow'));
    if (this.life <= 0 || this.world.solidAtPx(this.cx, this.cy)) { this.dead = true; this.world.explode(this.cx, this.cy, 14, { small: true, hurtPlayers: true }); }
    for (const pl of this.world.players) if (pl.alive && this.world.overlap(pl, this)) { this.dead = true; pl.hurt(1); this.world.explode(this.cx, this.cy, 10, { small: true }); }
  }
  draw() {
    ctx.save(); ctx.translate(Math.round(this.cx), Math.round(this.cy)); ctx.rotate(this.a);
    ctx.fillStyle = this.flash > 0 ? '#fff' : '#c8ccd8'; ctx.fillRect(-5, -2, 9, 4); ctx.fillStyle = PINK; ctx.fillRect(3, -1, 3, 2); ctx.fillStyle = '#ff7a3d'; ctx.fillRect(-7, -1, 2, 2);
    ctx.restore();
  }
}

// 10 ─ MADRE ÓXIDO: final boss with three phases (throne, flying wings, exposed core).
class Mother extends Boss {
  constructor(w, ax, gy) {
    super(w, ax, gy, 70, 92, 68, ax + 384 - 60); this.gravity = false; this.phase = 1; this.phaseName = 'FASE 1: TRONO';
    this.trans = 0; this.beamOn = null; this.beamWarn = null; this.contact = true;
  }
  hitbox() {
    if (this.phase === 1) return { x: this.x + 20, y: this.y + 4, w: 30, h: 28 };
    return this;
  }
  next() {
    const P = {
      1: ['cannons', 'groundlaser', 'cannons', 'rain'],
      2: ['missiles', 'dive', 'fan', 'dive'],
      3: ['rings', 'spiral', 'summon', 'rings', 'aimed'],
    }[this.phase];
    this.go(P[this.cycle++ % P.length]); this.k = 0;
  }
  die() {
    if (this.phase < 3) {
      this.phase++; this.cycle = 0; this.hp = this.maxHp; this.trans = 2.2; this.invuln = true;
      this.world.explode(this.cx, this.cy, 40, {}); this.world.shakeCam(10); sfx('bigexplode');
      this.world.ebullets.length = 0;
      if (this.phase === 2) { this.phaseName = 'FASE 2: ALAS DE ÓXIDO'; this.w = 48; this.h = 40; this.x = this.arenaX + 260; this.y = this.gy - 150; }
      else { this.phaseName = 'FASE 3: NÚCLEO'; this.w = 34; this.h = 34; this.x = this.arenaX + 192 - 17; this.y = this.gy - 120; }
      this.go('trans');
      return;
    }
    super.die();
  }
  behave(dt) {
    const W = this.world, p = this.target();
    this.beamOn = null; this.beamWarn = null;
    if (this.state === 'trans') { this.trans -= dt; this.flash = Math.floor(this.t * 20) % 2 ? 0.05 : 0; if (this.trans <= 0) { this.invuln = false; this.go('idle'); } return; }
    if (this.state === 'idle' && this.st > (this.phase === 3 ? 0.6 : 0.9)) { this.next(); return; }
    if (this.phase === 1) {
      if (this.state === 'cannons') {
        if (this.st > 0.5 && this.st % 0.6 < dt && this.k < 4) { this.k++; const sy = this.k % 2 ? this.y + 40 : this.y + 70; this.fan(this.x, sy, 3, 0.5, 110, { r: 3, color: PINK }, this.aimAngle(this.x, sy)); }
        if (this.st > 2.8) this.go('idle');
      } else if (this.state === 'groundlaser') {
        const y = this.gy - 7;
        if (this.st < 1) this.beamWarn = { y, h: 7 };
        else if (this.st < 1.7) { this.beamOn = { y, h: 7 }; hurtRect(W, this.arenaX, y, this.x - this.arenaX, 7); if (this.st % 0.1 < dt) sfx('laser'); }
        if (this.st > 2.1) this.go('idle');
      } else if (this.state === 'rain') {
        if (this.st % 0.25 < dt && this.st < 2.4) W.fireE(this.arenaX + 16 + Math.random() * 300, W.cam.y + 30, 0, 70, { r: 3, color: '#ff7a3d', warn: true, passWalls: false });
        if (this.st > 2.8) this.go('idle');
      }
    } else if (this.phase === 2) {
      const homeY = this.gy - 150;
      if (this.state !== 'dive') { const tx = this.arenaX + 192 + Math.sin(this.t * 0.9) * 140 - this.w / 2; this.x += (tx - this.x) * Math.min(1, dt * 2); this.y += (homeY + Math.sin(this.t * 2) * 12 - this.y) * Math.min(1, dt * 3); }
      if (this.state === 'missiles') {
        if (this.st > 0.4 && this.st % 0.7 < dt && this.k < 3) { this.k++; for (const s of [-1, 1]) W.enemies.push(new Missile(W, this.cx + s * 20, this.cy, -Math.PI / 2 + s * 0.8)); sfx('rocket'); }
        if (this.st > 2.6) this.go('idle');
      } else if (this.state === 'fan') {
        if (this.st > 0.4 && this.st % 0.45 < dt && this.k < 4) { this.k++; this.fan(this.cx, this.cy + 10, 5, 0.9, 115, { r: 3, color: PINK }); }
        if (this.st > 2.2) this.go('idle');
      } else if (this.state === 'dive') {
        if (this.st < 0.7) { this.flash = Math.floor(this.st * 16) % 2 ? 0.05 : 0; if (p) this.diveX = p.cx; }
        else if (this.st < 1.3) { const k = (this.st - 0.7) / 0.6; this.x += ((this.diveX - this.w / 2) - this.x) * Math.min(1, dt * 5); this.y = homeY + Math.sin(k * Math.PI) * (this.gy - 40 - homeY); }
        else this.go('idle');
      }
    } else {
      this.x = this.arenaX + 192 - this.w / 2 + Math.sin(this.t * 0.8) * 110;
      this.y = this.gy - 120 + Math.sin(this.t * 1.7) * 25;
      if (this.state === 'rings') {
        if (this.st > 0.3 && this.st % 0.55 < dt && this.k < 4) { this.k++; this.ring(this.cx, this.cy, 14, 75 + this.k * 6, this.k * 0.22, { r: 3, color: this.k % 2 ? PINK : '#ffe066', life: 6 }); }
        if (this.st > 2.6) this.go('idle');
      } else if (this.state === 'spiral') {
        if (this.st > 0.3 && this.st % 0.1 < dt) { const a = this.st * 4; for (const d of [0, 2.094, 4.189]) W.fireE(this.cx, this.cy, Math.cos(a + d) * 80, Math.sin(a + d) * 80, { r: 3, color: '#47f0ff', life: 6 }); }
        if (this.st > 3) this.go('idle');
      } else if (this.state === 'summon') {
        if (this.st > 0.5 && this.k < 2 && W.enemies.length < 6) { this.k++; W.spawnEnemy({ type: 'drone', x: this.arenaX + 40 + this.k * 300 - 300 * (this.k - 1) * 0.0, y: this.gy - 90 }); }
        if (this.st > 1.2) this.go('idle');
      } else if (this.state === 'aimed') {
        if (this.st > 0.3 && this.st % 0.25 < dt && this.k < 6) { this.k++; this.fan(this.cx, this.cy, 1, 0, 150, { r: 3, color: '#fff' }); }
        if (this.st > 2) this.go('idle');
      }
    }
  }
  draw() {
    if (this.beamWarn) warnLine(this.arenaX, this.beamWarn.y + 3, this.x - this.arenaX, this.t);
    if (this.beamOn) beam(this.arenaX, this.beamOn.y, this.x - this.arenaX, this.beamOn.h, '#ff2a4a', this.t);
    const f = Math.floor(this.t * 6) % 2;
    if (this.phase === 1) {
      const img = sprite('mother1' + f, 70, 92, g => {
        g.fillStyle = '#3a2026'; g.fillRect(0, 30, 70, 62); g.fillStyle = '#4a2a30'; g.fillRect(4, 34, 62, 54);
        g.fillStyle = '#8a5a5a'; g.fillRect(0, 26, 70, 6); g.fillRect(6, 0, 6, 30); g.fillRect(58, 0, 6, 30);
        g.fillStyle = '#5a5f6a'; g.fillRect(0, 38, 14, 8); g.fillRect(0, 68, 14, 8); g.fillStyle = '#1a1a20'; g.fillRect(0, 40, 4, 4); g.fillRect(0, 70, 4, 4);
        g.fillStyle = '#2a1018'; g.fillRect(20, 4, 30, 28); g.fillStyle = '#c08080'; g.fillRect(22, 6, 26, 4);
        g.fillStyle = PINK; g.fillRect(27, 14, 5, 4); g.fillRect(38, 14, 5, 4); g.fillStyle = '#ff9af0'; g.fillRect(29, 24 + f, 12, 2);
        g.fillStyle = '#4a8a3a'; g.fillRect(14, 80, 10, 4); g.fillRect(46, 84, 12, 3); g.fillRect(30, 44, 3, 30);
      });
      drawSprite(img, this.cx, this.y + this.h + 1, false, this.flash > 0);
    } else if (this.phase === 2) {
      const img = sprite('mother2' + f, 60, 40, g => {
        g.fillStyle = '#5a2a30'; g.fillRect(0, 8 + f * 4, 20, 8); g.fillRect(40, 8 + f * 4, 20, 8);
        g.fillStyle = '#8a5a5a'; g.fillRect(2, 6 + f * 4, 16, 2); g.fillRect(42, 6 + f * 4, 16, 2);
        g.fillStyle = '#3a2026'; g.fillRect(18, 4, 24, 32); g.fillStyle = '#2a1018'; g.fillRect(22, 8, 16, 14);
        g.fillStyle = PINK; g.fillRect(25, 12, 4, 3); g.fillRect(32, 12, 4, 3); g.fillStyle = '#ff7a3d'; g.fillRect(26, 36, 8, 4);
      });
      drawSprite(img, this.cx, this.y + this.h + 2, false, this.flash > 0);
    } else {
      const pulse = 1 + Math.sin(this.t * 10) * 0.08;
      const r = 17 * pulse;
      ctx.fillStyle = '#0c0a14'; ctx.beginPath(); ctx.arc(this.cx, this.cy, r + 2, 0, 7); ctx.fill();
      ctx.fillStyle = this.flash > 0 ? '#fff' : PINK; ctx.beginPath(); ctx.arc(this.cx, this.cy, r, 0, 7); ctx.fill();
      ctx.fillStyle = '#ff9af0'; ctx.beginPath(); ctx.arc(this.cx - 4, this.cy - 4, r * 0.4, 0, 7); ctx.fill();
      for (let i = 0; i < 6; i++) { const a = this.t * 2 + i * 1.047; rect(this.cx + Math.cos(a) * (r + 6) - 2, this.cy + Math.sin(a) * (r + 6) - 2, 4, 4, '#8a5a5a'); }
    }
  }
}

registerBoss('treant', Treant);
registerBoss('gunship', Gunship);
registerBoss('worm', Worm);
registerBoss('sentinel', Sentinel);
registerBoss('scorpion', Scorpion);
registerBoss('titan', Titan);
registerBoss('hammer', Hammer);
registerBoss('chimera', Chimera);
registerBoss('orbital', Orbital);
registerBoss('mother', Mother);
