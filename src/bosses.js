// The ten bosses. Each one has its own telegraphed attack pattern; the final boss has three phases.
import { ctx, sprite, drawSprite, drawSpriteC, drawArt, ART, rect, rr, ell, circ, cap, ball, poly, dot, panel, OUTLINE } from './gfx.js';
import { sfx } from './audio.js';
import { Enemy, registerBoss } from './entity.js';
import { Particle } from './projectiles.js';

const PINK = '#ff7ac8';

function hurtRect(world, x, y, w, h, dmg = 1) {
  for (const p of world.players) if (p.alive && p.x < x + w && p.x + p.w > x && p.y < y + h && p.y + p.h > y) p.hurt(dmg);
}
function beam(x, y, w, h, color, t) {
  panel(x, y - 1, w, h + 2, OUTLINE, null, (h + 2) / 2);
  panel(x, y, w, h, color, null, h / 2);
  panel(x + 2, y + h / 2 - 1, w - 4, 2, '#ffffff', null, 1);
  if (Math.floor(t * 30) % 2) panel(x, y - 2, w, 1, '#ffd0dc', null, 0.5);
}
function warnLine(x, y, w, t) { if (Math.floor(t * 16) % 2) panel(x, y - 0.5, w, 1.5, '#ff7a9a', null, 0.7); }

class Boss extends Enemy {
  constructor(world, arenaX, gy, w, h, hp, x) {
    super(world, { x: x ?? arenaX + 300, y: gy }, w, h);
    this.isBoss = true; this.persist = true; this.arenaX = arenaX; this.gy = gy;
    this.setHp(hp); this.score = 5000; this.contactDmg = 1; this.dropChance = 0;
    this.state = 'intro'; this.st = 0; this.cycle = 0;
    this.kick = 0; this.tele = 0;
    // every boss gets the shared body animation around its own drawing
    const own = this.draw.bind(this);
    this.draw = () => this.posed(own);
  }
  // Shared animation: breathing at rest, a shaking red glow while winding up an attack,
  // and a squash-and-recoil whenever the boss actually fires.
  posed(drawOwn) {
    if (this.state === 'dead' || this.dead) { drawOwn(); return; }
    const breathe = Math.sin(this.t * 2.4) * 0.018;
    const k = this.kick, tl = this.tele;
    const sx = 1 - breathe + k * 0.06, sy = 1 + breathe - k * 0.08;
    const shake = tl > 0 ? Math.sin(this.t * 70) * 1.4 * tl : 0;
    const fx = this.cx, fy = this.y + this.h;
    ctx.save();
    ctx.translate(fx + shake + k * 2.5, fy);
    ctx.scale(sx, sy);
    ctx.translate(-fx, -fy);
    if (tl > 0) ctx.filter = `drop-shadow(0 0 ${2 + tl * 5}px rgba(255,70,90,${0.45 + tl * 0.5})) brightness(${1 + tl * 0.18})`;
    drawOwn();
    ctx.restore();
    ctx.filter = 'none';
  }
  get left() { return this.arenaX + 8; }
  get right() { return this.arenaX + 376; }
  get ceilY() { return this.world.th.ceil ? 32 : this.world.cam.y + 8; }
  go(s) { this.state = s; this.st = 0; }
  update(dt) {
    this.st += dt;
    if (this.state === 'intro') { this.invuln = true; if (this.st > 1.6) { this.invuln = false; this.next(); } }
    const shots = this.world.ebullets.length;
    super.update(dt);
    if (this.world.ebullets.length > shots) this.kick = 1;
    this.kick = Math.max(0, this.kick - dt * 5);
    // wind-up warning during the first half second of every attack
    const attacking = this.state !== 'idle' && this.state !== 'intro';
    this.tele = attacking && this.st < 0.5 ? 1 - this.st / 0.5 : 0;
    if (this.tele > 0 && !this.charging) sfx('bosscharge'); // audible wind-up, in sync with the glow
    this.charging = this.tele > 0;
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
const SEED_WINDUP = 0.35;
class Treant extends Boss {
  constructor(w, ax, gy) { super(w, ax, gy, 56, 96, 38); this.eye = 0; }
  // the eye of the illustrated sheet sits at ~(42%, 55%) of a 124-unit frame drawn at (cx - 4, bottom + 6)
  hitbox() { return ART.boss_treant_2 ? { x: this.x + 5, y: this.y + 36, w: 21, h: 20 } : { x: this.x + 16, y: this.y + 22, w: 26, h: 20 }; }
  hit(d) { if (this.eye < 0.6) return false; return super.hit(d); }
  next() {
    const seq = ['seeds', 'sweep', 'seeds', 'spores'];
    const s = seq[this.cycle++ % seq.length];
    if (s === 'spores' || this.cycle === 1) sfx('roar_treant'); // roars on entry and before every spore burst
    this.go(s);
  }
  behave(dt) {
    const W = this.world;
    // with the illustrated sheet the eye is vulnerable exactly while it is drawn open (wind-up and roar)
    const legacyOpen = this.state === 'seeds' || this.state === 'spores' || (this.state === 'idle' && this.st > 0.4);
    const open = ART.boss_treant_2 ? [2, 4].includes(this.frame()) : legacyOpen;
    this.eye += ((open ? 1 : 0) - this.eye) * Math.min(1, dt * 6);
    if (this.state === 'idle' && this.st > 1.4) this.next();
    else if (this.state === 'seeds') {
      // each throw: 0.35 s with the arms raised (wind-up), then the seeds leave
      const k = Math.floor((this.st - SEED_WINDUP) / 0.7);
      if (this.st >= SEED_WINDUP && k > (this.k ?? -1) && k < 3) {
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
  // animation frame from the sprite sheet: 1 rest, 2 wind-up (eye open), 3 strike, 4 roar
  frame() {
    const s = this.st;
    if (this.state === 'seeds') {
      if (s < SEED_WINDUP) return 2;
      if (s > SEED_WINDUP + 1.75) return 1;
      return (s - SEED_WINDUP) % 0.7 < 0.35 ? 3 : 2; // strike right after each throw, wind-up before the next
    }
    if (this.state === 'sweep') { if (s < 0.8) return 2; return s < 1.4 ? 3 : 1; }
    if (this.state === 'spores') return s < 0.3 ? 2 : 4;
    return 1;
  }
  draw() {
    const sheet = `boss_treant_${this.frame()}`;
    if (ART[sheet] || ART.boss_treant) {
      const glow = ctx.filter === 'none' ? '' : ctx.filter; // keep the shared wind-up glow
      if (this.eye < 0.6) ctx.filter = `${glow} saturate(0.75) brightness(0.92)`;
      if (!drawArt(sheet, this.cx - 4, this.y + this.h + 6, 124, false, this.flash > 0)) drawArt('boss_treant', this.cx, this.y + this.h + 4, 108, false, this.flash > 0);
      ctx.filter = glow || 'none';
      if (this.eye >= 0.6 && !ART[sheet]) { const hb = this.hitbox(); dot(hb.x + hb.w / 2, hb.y + hb.h / 2, 9 + Math.sin(this.t * 8) * 2, 'rgba(255,122,200,0.35)'); }
      return;
    }
    const f = Math.floor(this.t * 3) % 2;
    const img = sprite('treant' + f, 72, 100, g => {
      cap(g, 10, 96, 22, 88, 3.5, '#a87a58'); cap(g, 62, 97, 50, 88, 3.5, '#a87a58'); cap(g, 30, 98, 34, 90, 3, '#a87a58');
      rr(g, 17, 30, 38, 68, 10, '#a87a58'); rr(g, 20, 30, 32, 66, 9, '#c4946c');
      for (let i = 0; i < 4; i++) cap(g, 25 + i * 7, 52 + (i % 2) * 8, 25 + i * 7, 62 + (i % 2) * 8, 0.8, '#a87a58');
      ball(g, 36, 24, 28 + f, '#86d08a', 24 + f); ball(g, 22, 18, 14, '#9ee09a'); ball(g, 52, 20, 12, '#9ee09a'); ball(g, 38, 8, 11, '#b4eaa8');
      for (const [x, y] of [[14, 22], [56, 12], [30, 6], [48, 34]]) { circ(g, x, y, 2.6, '#ffb8d0'); circ(g, x, y, 1, '#fff2a0'); }
      rr(g, 26, 68, 20, 10, 5, '#5a3a48'); for (let i = 0; i < 3; i++) rr(g, 29 + i * 5.5, 68, 3, 3.5, 1.2, '#fff6e0');
      circ(g, 12, 20, 2.4, '#c9c2d8'); circ(g, 12, 20, 1, PINK);
    });
    drawSprite(img, this.cx, this.y + this.h + 1, false, this.flash > 0);
    const ex = this.x + 29, ey = this.y + 32;
    ctx.fillStyle = OUTLINE; ctx.beginPath(); ctx.ellipse(ex, ey, 14, 10, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#5a3a48'; ctx.beginPath(); ctx.ellipse(ex, ey, 13, 9, 0, 0, 7); ctx.fill();
    const o = this.eye;
    if (o > 0.05) {
      ctx.fillStyle = '#fffaf0'; ctx.beginPath(); ctx.ellipse(ex, ey, 11, 7.5 * o, 0, 0, 7); ctx.fill();
      const p = this.target(); const lx = p ? Math.max(-5, Math.min(5, (p.cx - this.cx) / 30)) : -4;
      ctx.save(); ctx.beginPath(); ctx.ellipse(ex, ey, 11, 7.5 * o, 0, 0, 7); ctx.clip();
      dot(ex + lx, ey, 5, this.flash > 0 ? '#ffffff' : PINK); dot(ex + lx, ey, 2.4, '#3b2b4f'); dot(ex + lx - 1.5, ey - 1.5, 1, '#ffffff');
      ctx.restore();
    }
    ctx.fillStyle = '#a87a58'; ctx.beginPath(); ctx.ellipse(ex, ey - 8 + o * 2, 14, 4, 0, 0, 7); ctx.fill();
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
    if (Math.random() < 0.3) W.particles.push(new Particle(this.x + 4, this.y + 8, -20, -20, 0.6, '#c9c2d8', 3, 0, 'grow'));
  }
  draw() {
    if (drawArt('boss_gunship', this.cx, this.y + this.h + 10, 46, this.vx > 20, this.flash > 0, Math.max(-0.12, Math.min(0.12, this.vx / 900)))) { if (this.light > 0 && Math.floor(this.t * 16) % 2) dot(this.cx, this.y + this.h + 4, 2.5, '#ff7a9a'); return; }
    const f = Math.floor(this.t * 20) % 2;
    const img = sprite('gunship' + f, 78, 36, g => {
      cap(g, 4, 15, 26, 16, 3, '#a89cc4'); rr(g, 0, 7, 6, 12, 3, '#a89cc4');
      ball(g, 44, 19, 24, '#d4b8e8', 11);
      ell(g, 58, 17, 9, 6.5, '#bfefff'); ell(g, 60, 17, 5, 3.5, '#ffd6ec'); circ(g, 61, 16, 1.6, PINK);
      cap(g, 42, 4, 42, 8, 1.6, '#8e86a8');
      ell(g, 42, 3, f ? 30 : 14, 1.8, '#ffffff');
      cap(g, 28, 32, 60, 32, 1.2, '#8e86a8'); cap(g, 34, 28, 34, 32, 1, '#8e86a8'); cap(g, 54, 28, 54, 32, 1, '#8e86a8');
      ell(g, 30, 24, 2, 3.4, '#8fd694', -0.6); ell(g, 36, 26, 1.5, 2.6, '#a8e6a0', 0.5);
      circ(g, 34, 14, 2, '#f0c49a'); circ(g, 48, 24, 1.6, '#f0c49a');
    });
    drawSprite(img, this.cx + 4, this.y + this.h + 7, this.vx > 20, this.flash > 0);
    if (this.light > 0 && Math.floor(this.t * 16) % 2) dot(this.cx, this.y + this.h + 3, 2.5, '#ff7a9a');
  }
}

// 3 ─ GUSANO DE CUARZO: burrows, telegraphs with dust, then leaps across in an arc.
class Worm extends Boss {
  constructor(w, ax, gy) { super(w, ax, gy, 24, 24, 28, ax + 250); this.gravity = false; this.contact = false; this.segs = []; this.hidden = true; this.invuln = true; }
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
    if (ART.boss_worm_head) {
      for (let i = this.segs.length - 1; i >= 4; i -= 5) { const sg = this.segs[i]; if (sg.y > this.gy + 6) continue; drawArt('boss_worm_seg', sg.x, sg.y, 20 - i / 6, false, false, 0, 'center'); }
      if (this.hidden || this.y > this.gy + 8) return;
      const ang = this.segs.length > 2 ? Math.atan2(this.segs[0].y - this.segs[2].y, this.segs[0].x - this.segs[2].x) : 0;
      const flipH = Math.cos(ang) < 0;
      drawArt('boss_worm_head', this.cx, this.cy, 34, flipH, this.flash > 0, flipH ? ang + Math.PI : ang, 'center');
      return;
    }
    for (let i = this.segs.length - 1; i >= 4; i -= 5) {
      const s = this.segs[i]; if (s.y > this.gy + 6) continue;
      const r = 9 - i / 12;
      dot(s.x, s.y, r + 1.2, OUTLINE); dot(s.x, s.y, r, '#a48ad8'); dot(s.x - r * 0.3, s.y - r * 0.35, r * 0.4, '#d8c8ff');
      ctx.fillStyle = OUTLINE; ctx.beginPath(); ctx.moveTo(s.x - 3, s.y - r + 1); ctx.lineTo(s.x, s.y - r - 6); ctx.lineTo(s.x + 3, s.y - r + 1); ctx.fill();
      ctx.fillStyle = '#f2c8ff'; ctx.beginPath(); ctx.moveTo(s.x - 2, s.y - r + 1); ctx.lineTo(s.x, s.y - r - 4.5); ctx.lineTo(s.x + 2, s.y - r + 1); ctx.fill();
    }
    if (this.hidden || this.y > this.gy + 8) return;
    const ang = this.segs.length > 2 ? Math.atan2(this.segs[0].y - this.segs[2].y, this.segs[0].x - this.segs[2].x) : 0;
    const img = sprite('wormhead', 32, 30, g => {
      poly(g, [24, 6, 32, 3, 27, 11], '#f2c8ff'); poly(g, [24, 24, 32, 27, 27, 19], '#f2c8ff');
      ball(g, 14, 15, 13, '#a48ad8', 12);
      poly(g, [6, 4, 9, -2, 12, 4], '#f2c8ff'); poly(g, [13, 3, 16, -3, 19, 3], '#f2c8ff');
      circ(g, 19, 11, 3.4, '#ffffff'); circ(g, 20, 11.4, 2, PINK); circ(g, 19.2, 10.4, 0.7, '#ffffff');
      ell(g, 24, 18, 4, 2.6, '#5a3a68');
    });
    drawSpriteC(img, this.cx, this.cy, false, this.flash > 0, ang);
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
      if (this.st % 0.6 < dt) for (let i = 0; i < 6; i++) W.particles.push(new Particle(this.x + 16, this.gy - 70, -40 - Math.random() * 40, (Math.random() - 0.5) * 30, 0.5, '#f4f0ff', 3, 0, 'grow'));
      if (this.st > 2.6) this.go('idle');
    }
  }
  draw() {
    if (ART.boss_sentinel) {
      drawArt('boss_sentinel', this.x + 34, this.gy + 2, 156, false, false);
      const o = this.coreOpen, cx = this.x + 16, cy = this.gy - 71;
      dot(cx, cy, 11, OUTLINE); dot(cx, cy, 10, '#5a3a68');
      dot(cx, cy, 7 * Math.max(0.2, o), this.flash > 0 ? '#ffffff' : PINK); dot(cx - 2, cy - 2, 2 * o, '#ffffff');
      const sh = 10 * (1 - o);
      if (sh > 0.5) { panel(cx - 11, cy - 11, 22, sh + 1, '#8e86a8', null, 4); panel(cx - 11, cy + 10 - sh, 22, sh + 1, '#8e86a8', null, 4); }
      if (this.beamWarn) warnLine(this.arenaX, this.beamWarn.y + Math.floor(this.beamWarn.h / 2), this.x - this.arenaX, this.t);
      if (this.beamOn) beam(this.arenaX, this.beamOn.y, this.x - this.arenaX, this.beamOn.h, '#ff7a9a', this.t);
      return;
    }
    const img = sprite('sentinel', 66, 150, g => {
      rr(g, 8, 0, 58, 152, 10, '#9a90bc'); rr(g, 11, 2, 52, 148, 8, '#b4acd4');
      for (let y = 10; y < 150; y += 20) { rr(g, 14, y, 46, 3, 1.5, '#9a90bc'); rr(g, 44, y + 7, 12, 4, 2, '#ffe08a'); }
      for (const py of [29, 109]) { ball(g, 8, py, 9, '#c9c2d8'); rr(g, -2, py - 2.5, 8, 5, 2.5, '#6f688a'); circ(g, 9, py, 2.4, PINK); }
      rr(g, 3, 60, 30, 36, 8, '#6f688a');
    });
    drawSprite(img, this.x + 32, this.gy + 1, false, false);
    const o = this.coreOpen, cx = this.x + 16, cy = this.gy - 71;
    dot(cx, cy, 11, OUTLINE); dot(cx, cy, 10, '#5a3a68');
    dot(cx, cy, 7 * Math.max(0.2, o), this.flash > 0 ? '#ffffff' : PINK); dot(cx - 2, cy - 2, 2 * o, '#ffffff');
    const sh = 10 * (1 - o);
    if (sh > 0.5) { panel(cx - 11, cy - 11, 22, sh + 1, '#8e86a8', null, 4); panel(cx - 11, cy + 10 - sh, 22, sh + 1, '#8e86a8', null, 4); }
    if (this.beamWarn) warnLine(this.arenaX, this.beamWarn.y + Math.floor(this.beamWarn.h / 2), this.x - this.arenaX, this.t);
    if (this.beamOn) beam(this.arenaX, this.beamOn.y, this.x - this.arenaX, this.beamOn.h, '#ff7a9a', this.t);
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
    if (drawArt('boss_scorpion', this.cx, this.y + this.h + 4, 62, this.face > 0, this.flash > 0, Math.abs(this.vx) > 5 ? Math.sin(this.t * 30) * 0.01 : 0)) return;
    const f = Math.floor(this.t * (Math.abs(this.vx) > 5 ? 14 : 3)) % 3;
    const img = sprite('scorp' + f, 82, 42, g => {
      rr(g, 6, 30, 66, 11, 5.5, '#6f688a');
      for (let i = 0; i < 6; i++) { circ(g, 12 + i * 11 + f * 1.5, 35.5, 3.6, '#a89cc4'); circ(g, 12 + i * 11 + f * 1.5, 35.5, 1.3, '#6f688a'); }
      ball(g, 38, 22, 28, '#f0a888', 11);
      rr(g, 14, 13, 46, 4, 2, '#ffc8a8');
      ell(g, 4, 14, 6, 4, '#e09078', -0.4); ell(g, 4, 26, 6, 4, '#e09078', 0.4); cap(g, 10, 18, 14, 22, 2.5, '#e09078');
      circ(g, 18, 20, 3, '#ffffff'); circ(g, 17.4, 20.3, 1.8, PINK); circ(g, 25, 19, 2.4, '#ffffff'); circ(g, 24.6, 19.3, 1.4, PINK);
      rr(g, 32, 6, 14, 8, 4, '#a89cc4'); cap(g, 32, 10, 22, 10, 2, '#8e86a8');
      ell(g, 50, 12, 2, 3.5, '#8fd694', 0.5);
    });
    drawSprite(img, this.cx, this.y + this.h + 2, this.face > 0, this.flash > 0);
    const bx = this.cx - this.face * 30, by = this.y + 8;
    for (let i = 0; i < 6; i++) {
      const k = i / 5, a = -Math.PI / 2 - this.face * (0.3 + k * (0.9 + this.tail * 0.6));
      const x = bx + Math.cos(a) * k * 10 * (1 + this.tail) - this.face * k * 10, y = by - k * 28 - this.tail * 6 * k;
      const r = i === 5 ? 4.5 : 4;
      dot(x, y, r + 1.1, OUTLINE); dot(x, y, r, i === 5 ? PINK : '#f0a888'); dot(x - 1.2, y - 1.2, r * 0.35, '#ffe0d0');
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
    if (ART.boss_titan) {
      const crouch = this.state === 'leap' && !this.jumped ? 0.92 : 1;
      ctx.save(); ctx.translate(this.cx, this.y + this.h + 2); ctx.scale(1 / crouch, crouch);
      drawArt('boss_titan', 0, 0, 70, this.face > 0, this.flash > 0);
      ctx.restore(); return;
    }
    const crouch = (this.state === 'leap' && !this.jumped) ? 4 : 0;
    const f = Math.floor(this.t * 3) % 2, breath = this.state === 'breath' && this.st > 0.4;
    const img = sprite('titan' + crouch + f + (breath ? 'b' : ''), 58, 66, g => {
      const y0 = crouch;
      ell(g, 14, 60, 8, 6, '#a6c4e2'); ell(g, 42, 60, 8, 6, '#a6c4e2');
      ball(g, 28, 36 + y0, 24, '#f4fbff', 20);
      ell(g, 28, 40 + y0, 12, 10, '#d8eaf8');
      ell(g, 4, 34 + y0 + f, 6, 13, '#e8f4ff', 0.2); ell(g, 52, 34 + y0 - f, 6, 13, '#e8f4ff', -0.2);
      ball(g, 30, 12 + y0, 14, '#f4fbff', 12);
      rr(g, 26, 8 + y0, 18, 11, 5, '#5a6a94');
      circ(g, 33, 13 + y0, 2.4, '#8ff0ff'); circ(g, 40, 13 + y0, 2, '#8ff0ff');
      if (breath) ell(g, 44, 18 + y0, 4, 2.4, '#e8fbff');
      poly(g, [18, 4 + y0, 14, -4 + y0, 22, 2 + y0], '#bfefff'); poly(g, [40, 2 + y0, 46, -5 + y0, 44, 5 + y0], '#bfefff');
      circ(g, 22, 34 + y0, 2.4, PINK);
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
    if (ART.boss_hammer_core) {
      for (const c of this.crushers) {
        const top = this.world.th.ceil ? 32 : this.world.cam.y;
        rect(c.x + c.w / 2 - 4, top, 8, c.y - top, OUTLINE); rect(c.x + c.w / 2 - 3, top, 6, c.y - top, '#c9c2d8');
        if (ART.boss_crusher) ctx.drawImage(ART.boss_crusher, c.x - 3, c.y - 4, c.w + 6, 28); else panel(c.x, c.y, c.w, 20, '#a89cc4', null, 5);
        if (c.state === 'warn' || c.state === 'track') { ctx.fillStyle = c.state === 'warn' && Math.floor(this.t * 16) % 2 ? 'rgba(255,122,154,0.8)' : 'rgba(59,43,79,0.35)'; ctx.beginPath(); ctx.ellipse(c.x + c.w / 2, this.gy - 1, c.w / 2, 2.5, 0, 0, 7); ctx.fill(); }
      }
      drawArt('boss_hammer_core', this.cx, this.cy, 46, false, this.flash > 0, this.t * 0.6, 'center');
      return;
    }
    for (const c of this.crushers) {
      const top = this.world.th.ceil ? 32 : this.world.cam.y;
      rect(c.x + c.w / 2 - 4, top, 8, c.y - top, OUTLINE); rect(c.x + c.w / 2 - 3, top, 6, c.y - top, '#c9c2d8');
      panel(c.x - 1, c.y - 1, c.w + 2, 22, OUTLINE, null, 6); panel(c.x, c.y, c.w, 20, '#a89cc4', null, 5);
      for (let i = 3; i < c.w - 3; i += 8) panel(c.x + i, c.y + 5, 4.5, 9, '#ffe08a', null, 2);
      const shadowA = c.state === 'warn' || c.state === 'track';
      if (shadowA) { ctx.fillStyle = c.state === 'warn' && Math.floor(this.t * 16) % 2 ? 'rgba(255,122,154,0.8)' : 'rgba(59,43,79,0.35)'; ctx.beginPath(); ctx.ellipse(c.x + c.w / 2, this.gy - 1, c.w / 2, 2.5, 0, 0, 7); ctx.fill(); }
    }
    const f = Math.floor(this.t * 8) % 4;
    const img = sprite('hammer' + f, 42, 42, g => {
      for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + f * 0.2; circ(g, 21 + Math.cos(a) * 17, 21 + Math.sin(a) * 17, 4, '#c9b4a8'); }
      ball(g, 21, 21, 17, '#e0c8b8');
      circ(g, 21, 21, 10, '#7a5a68');
      circ(g, 21, 21, 6 + (f % 2), '#ffb98a'); circ(g, 21, 21, 3, '#fff2c4'); circ(g, 19, 19, 1.2, '#ffffff');
    });
    drawSprite(img, this.cx, this.y + this.h + 4, false, this.flash > 0);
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
    if (ART.boss_chimera) {
      for (const q of this.puddles) { panel(q.x - 13, this.gy - 3.5, 26, 4, OUTLINE, null, 2); panel(q.x - 12, this.gy - 3, 24, 3, '#9af0b0', null, 1.5); }
      if (this.state === 'swipe' && this.st < 0.6) warnLine(this.face < 0 ? this.x - 70 : this.x + this.w, this.y + 21, 70, this.t);
      if (this.swipe > 0) { const L = 70 * this.swipe; const sx = this.face < 0 ? this.cx - L : this.cx; panel(sx - 1, this.y + 17, L + 2, 8, OUTLINE, null, 4); panel(sx, this.y + 18, L, 6, '#8ee8a0', null, 3); }
      ctx.globalAlpha = Math.max(0.1, this.alpha);
      drawArt('boss_chimera', this.cx, this.y + this.h + 4, 54 * (1 + Math.sin(this.t * 5) * 0.02), this.face > 0, this.flash > 0);
      ctx.globalAlpha = 1; return;
    }
    for (const q of this.puddles) { panel(q.x - 13, this.gy - 3.5, 26, 4, OUTLINE, null, 2); panel(q.x - 12, this.gy - 3, 24, 3, '#9af0b0', null, 1.5); }
    if (this.state === 'swipe' && this.st < 0.6) warnLine(this.face < 0 ? this.x - 70 : this.x + this.w, this.y + 21, 70, this.t);
    if (this.swipe > 0) { const L = 70 * this.swipe; const sx = this.face < 0 ? this.cx - L : this.cx; panel(sx - 1, this.y + 17, L + 2, 8, OUTLINE, null, 4); panel(sx, this.y + 18, L, 6, '#8ee8a0', null, 3); }
    ctx.globalAlpha = Math.max(0.1, this.alpha);
    const f = Math.floor(this.t * 5) % 2;
    const img = sprite('chim' + f, 50, 46, g => {
      cap(g, 6, 26, 0, 18 - f * 3, 2.4, '#7ad89a'); cap(g, 44, 32, 50, 38 + f * 2, 2.4, '#7ad89a');
      ball(g, 25, 26, 20 + f, '#8ee8a0', 18 + f);
      rr(g, 7, 36, 36, 8, 4, '#dfe8ec'); rr(g, 9, 37, 32, 2, 1, '#ffffff');
      circ(g, 31, 19, 5, '#ffffff'); circ(g, 32, 19.5, 2.8, '#3b2b4f'); circ(g, 30.6, 18, 1, '#ffffff');
      circ(g, 40, 26, 3.4, '#ffffff'); circ(g, 40.6, 26.3, 1.8, '#3b2b4f');
      circ(g, 20, 14, 2.4, '#ffffff'); circ(g, 20.5, 14.3, 1.3, '#3b2b4f');
      circ(g, 12, 28, 2, PINK); circ(g, 20, 31, 1.5, PINK);
      cap(g, 28, 30, 36, 30, 0.8, '#3b8a5a');
    });
    drawSprite(img, this.cx, this.y + this.h + 3, this.face < 0, this.flash > 0);
    ctx.globalAlpha = 1;
  }
}

// Shield orb used by the orbital core: invulnerable, blocks bullets, hurts on contact.
class Orb extends Enemy {
  constructor(world) { super(world, { x: 0, y: 0 }, 12, 12); this.invuln = true; this.gravity = false; this.persist = true; this.hp = this.maxHp = 1; this.score = 0; }
  behave() {}
  draw() {
    if (drawArt('boss_orb', this.cx, this.cy, 15, false, false, this.world.t * 3, 'center')) return;
    dot(this.cx, this.cy, 7, OUTLINE); dot(this.cx, this.cy, 6, '#b4c8ff'); dot(this.cx, this.cy, 3.5, '#8ff0ff'); dot(this.cx - 2, this.cy - 2, 1.4, '#ffffff');
  }
}

// 9 ─ NÚCLEO ORBITAL: floating core guarded by rotating orbs; spiral and ring bullet patterns.
class Orbital extends Boss {
  constructor(w, ax, gy) {
    super(w, ax, gy, 30, 30, 50, ax + 260); this.gravity = false; this.cy0 = gy - 110; this.spin = 0;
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
    if (drawArt('boss_orbital', this.cx, this.cy, 42, false, this.flash > 0, Math.sin(this.t) * 0.15, 'center')) return;
    const f = Math.floor(this.t * 6) % 2;
    const img = sprite('orbital' + f, 36, 36, g => {
      ball(g, 18, 18, 17, '#c8cce8');
      rr(g, 1, 15.5, 34, 5, 2.5, '#a8b0d8'); rr(g, 15.5, 1, 5, 34, 2.5, '#a8b0d8');
      circ(g, 18, 18, 9.5, '#4a3a78');
      circ(g, 18, 18, 6.5, f ? PINK : '#ffb0e4'); circ(g, 16, 16, 2, '#ffffff');
    });
    drawSprite(img, this.cx, this.y + this.h + 4, false, this.flash > 0);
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
    if (Math.random() < 0.6) this.world.particles.push(new Particle(this.cx, this.cy, 0, 0, 0.3, '#e8e4f4', 2, 0, 'grow'));
    if (this.life <= 0 || this.world.solidAtPx(this.cx, this.cy)) { this.dead = true; this.world.explode(this.cx, this.cy, 14, { small: true, hurtPlayers: true }); }
    for (const pl of this.world.players) if (pl.alive && this.world.overlap(pl, this)) { this.dead = true; pl.hurt(1); this.world.explode(this.cx, this.cy, 10, { small: true }); }
  }
  draw() {
    ctx.save(); ctx.translate(this.cx, this.cy); ctx.rotate(this.a);
    ctx.fillStyle = OUTLINE; ctx.beginPath(); ctx.roundRect(-6.5, -3.5, 13, 7, 3.5); ctx.fill();
    ctx.fillStyle = this.flash > 0 ? '#fff' : '#e8e4f4'; ctx.beginPath(); ctx.roundRect(-5.5, -2.5, 11, 5, 2.5); ctx.fill();
    ctx.fillStyle = PINK; ctx.beginPath(); ctx.arc(3.5, 0, 1.8, 0, 7); ctx.fill();
    ctx.restore();
  }
}

// 10 ─ MADRE ÓXIDO: final boss with three phases (throne, flying wings, exposed core).
class Mother extends Boss {
  constructor(w, ax, gy) {
    super(w, ax, gy, 70, 92, 40, ax + 384 - 60); this.gravity = false; this.phase = 1; this.phaseName = 'FASE 1: TRONO';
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
    if (ART.boss_mother1) {
      if (this.beamWarn) warnLine(this.arenaX, this.beamWarn.y + 3, this.x - this.arenaX, this.t);
      if (this.beamOn) beam(this.arenaX, this.beamOn.y, this.x - this.arenaX, this.beamOn.h, '#ff7a9a', this.t);
      if (this.phase === 1) drawArt('boss_mother1', this.cx, this.y + this.h + 3, 100, false, this.flash > 0);
      else if (this.phase === 2) drawArt('boss_mother2', this.cx, this.cy, 60, false, this.flash > 0, Math.sin(this.t * 3) * 0.08, 'center');
      else drawArt('boss_mother3', this.cx, this.cy, 46 * (1 + Math.sin(this.t * 10) * 0.06), false, this.flash > 0, 0, 'center');
      return;
    }
    if (this.beamWarn) warnLine(this.arenaX, this.beamWarn.y + 3, this.x - this.arenaX, this.t);
    if (this.beamOn) beam(this.arenaX, this.beamOn.y, this.x - this.arenaX, this.beamOn.h, '#ff7a9a', this.t);
    const f = Math.floor(this.t * 6) % 2;
    if (this.phase === 1) {
      const img = sprite('mother1' + f, 74, 94, g => {
        rr(g, 0, 28, 74, 66, 12, '#b07890'); rr(g, 4, 32, 66, 58, 10, '#c890a4');
        cap(g, 9, 30, 9, 2, 3.2, '#d8a0b4'); cap(g, 65, 30, 65, 2, 3.2, '#d8a0b4'); circ(g, 9, 2, 3.4, '#ffe08a'); circ(g, 65, 2, 3.4, '#ffe08a');
        for (const py of [42, 72]) { ball(g, 6, py, 7, '#c9c2d8'); rr(g, -3, py - 2.5, 8, 5, 2.5, '#6f688a'); }
        ball(g, 37, 18, 16, '#e8c0cc', 15);
        rr(g, 26, 12, 22, 8, 4, '#5a3a58');
        circ(g, 31, 16, 2.6, PINK); circ(g, 43, 16, 2.6, PINK); circ(g, 30.4, 15.3, 0.9, '#ffffff'); circ(g, 42.4, 15.3, 0.9, '#ffffff');
        cap(g, 32, 26 + f, 42, 26 + f, 1, '#7a4a68');
        cap(g, 20, 88, 14, 60, 2, '#8fd694'); cap(g, 54, 90, 60, 58, 2, '#8fd694'); circ(g, 14, 60, 2.6, '#ffb8d0'); circ(g, 60, 58, 2.6, '#ffb8d0');
      });
      drawSprite(img, this.cx, this.y + this.h + 1, false, this.flash > 0);
    } else if (this.phase === 2) {
      const img = sprite('mother2' + f, 64, 44, g => {
        const wy = f * 5;
        poly(g, [26, 18, 0, 6 + wy, 4, 20 + wy, 10, 16 + wy, 14, 26 + wy, 26, 24], '#e8b8d8');
        poly(g, [38, 18, 64, 6 + wy, 60, 20 + wy, 54, 16 + wy, 50, 26 + wy, 38, 24], '#e8b8d8');
        ball(g, 32, 22, 12, '#c890a4', 15);
        rr(g, 25, 14, 14, 7, 3.5, '#5a3a58'); circ(g, 29, 17.5, 2, PINK); circ(g, 35, 17.5, 2, PINK);
        circ(g, 32, 38, 3.4, '#ffc98a'); circ(g, 32, 38, 1.6, '#fff6c4');
      });
      drawSprite(img, this.cx, this.y + this.h + 3, false, this.flash > 0);
    } else {
      const pulse = 1 + Math.sin(this.t * 10) * 0.08;
      const r = 17 * pulse;
      dot(this.cx, this.cy, r + 1.5, OUTLINE);
      dot(this.cx, this.cy, r, this.flash > 0 ? '#ffffff' : PINK);
      dot(this.cx, this.cy, r * 0.62, '#ffb0e4');
      dot(this.cx - 4, this.cy - 4, r * 0.25, '#ffffff');
      for (let i = 0; i < 6; i++) { const a = this.t * 2 + i * 1.047; dot(this.cx + Math.cos(a) * (r + 7), this.cy + Math.sin(a) * (r + 7), 3, OUTLINE); dot(this.cx + Math.cos(a) * (r + 7), this.cy + Math.sin(a) * (r + 7), 2.2, '#e8c0cc'); }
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
