// Regular enemies ("Injertos" of the Flora Gris). Each type registers itself in the enemy registry.
import { ctx, sprite, drawSprite, drawArt, rect, rr, ell, circ, cap, ball, poly, dot, panel, OUTLINE } from './gfx.js';
import { sfx } from './audio.js';
import { Enemy, registerEnemy } from './entity.js';
import { rigSprite } from './rig.js';
import { Particle } from './projectiles.js';
import { TS } from './level.js';

const GRAFT = { skin: '#d4cce0', hair: '#8e86a8', hair2: '#6f688a', suit: '#9a8fb5', suit2: '#7f74a0', acc: '#ff8fd0', boot: '#5c5078', visor: '#ff7aa8' };
const HEAVY = { ...GRAFT, suit: '#c49a86', suit2: '#a07a68', hair: '#8a9478', visor: '#ffc078' };
const JET = { ...GRAFT, suit: '#86a0d0', suit2: '#6a84b8', hair: '#7088b8', visor: '#8ff0ff' };
const PINK = '#ff7ac8';

function aimIndex(dx, dy) {
  const a = Math.atan2(dy, Math.abs(dx));
  if (a < -0.4) return 1;
  if (a > 0.4) return 3;
  return 0;
}

// Ground walker that charges when close. Turns at walls and ledges.
class Grunt extends Enemy {
  constructor(w, s) { super(w, s, 12, 20); this.setHp(2); this.score = 100; this.speed = 38 + Math.random() * 10; }
  behave(dt) {
    const p = this.target();
    if (p && this.onScreen(10)) {
      const close = Math.abs(p.cx - this.cx) < 90 && Math.abs(p.cy - this.cy) < 30;
      if (Math.abs(p.cx - this.cx) > 6 && (close || this.t % 4 < 0.1)) this.face = p.cx < this.cx ? -1 : 1;
      this.vx = this.face * this.speed * (close ? 2.1 : 1) * Math.min(1.4, this.world.diff);
    } else this.vx = 0;
    this.physics(dt);
    if (this.onGround) {
      const ax = this.face > 0 ? this.x + this.w + 2 : this.x - 2;
      if (this.hitWall || !this.world.solidAtPx(ax, this.y + this.h + 4) && !this.onPlat()) { this.face *= -1; this.vx = 0; }
    }
  }
  onPlat() { return this.groundTile === 2 && this.world.tileAt(Math.floor((this.face > 0 ? this.x + this.w + 2 : this.x - 2) / TS), Math.floor((this.y + this.h + 4) / TS)) === 2; }
  draw() {
    if (this.drawArt()) return;
    const moving = Math.abs(this.vx) > 1;
    const img = rigSprite('grunt', { pal: GRAFT, style: 'grunt', pose: moving ? 'run' : 'stand', frame: moving ? Math.floor(this.t * 10) % 6 : 0, aim: 0, gun: { body: '#6f688a', tip: PINK } });
    drawSprite(img, this.cx, this.y + this.h + 1, this.face < 0, this.flash > 0);
  }
}

// Rifleman: stops, winds up, fires short aimed bursts.
class Gunner extends Enemy {
  constructor(w, s) { super(w, s, 12, 20); this.setHp(3); this.score = 150; this.cool = 1 + Math.random(); this.state = 'idle'; this.burst = 0; this.aim = 0; this.crouching = !!s.crouch || Math.random() < 0.3; }
  behave(dt) {
    this.physics(dt);
    const p = this.facePlayer();
    if (!p || !this.onScreen(-8)) return;
    this.aim = aimIndex(p.cx - this.cx, p.cy - this.cy);
    this.cool -= dt;
    if (this.state === 'idle' && this.cool <= 0) { this.state = 'wind'; this.cool = 0.55; }
    else if (this.state === 'wind' && this.cool <= 0) { this.state = 'fire'; this.burst = this.world.diff > 1.3 ? 3 : 2; this.cool = 0; }
    else if (this.state === 'fire' && this.cool <= 0) {
      const mx = this.cx + this.face * 10, my = this.y + (this.crouching && this.aim === 0 ? 12 : 6) + (this.aim === 1 ? -6 : 0) + (this.aim === 3 ? 6 : 0);
      this.shootAt(105 + 15 * this.world.diff, { r: 2, color: PINK }, undefined, undefined, mx, my);
      this.burst--; this.cool = 0.17;
      if (this.burst <= 0) { this.state = 'idle'; this.cool = 2.4 / this.world.diff + Math.random() * 0.6; }
    }
  }
  draw() {
    if (this.drawArt()) return;
    const pose = this.crouching && this.aim === 0 ? 'crouch' : 'stand';
    const wind = this.state === 'wind' && Math.floor(this.t * 20) % 2;
    const img = rigSprite('gunner' + (wind ? 'w' : ''), { pal: HEAVY, style: 'heavy', pose, frame: 0, aim: pose === 'crouch' ? 0 : this.aim, gun: { body: '#5c5078', tip: wind ? '#ffffff' : '#ffc078' } });
    drawSprite(img, this.cx, this.y + this.h + 1, this.face < 0, this.flash > 0);
  }
}

// Hovering drone: sine motion, telegraphed dive attack.
class Drone extends Enemy {
  constructor(w, s) { super(w, s, 14, 10); this.setHp(2); this.score = 120; this.gravity = false; this.flying = true; this.baseY = this.y; this.state = 'hover'; this.cool = 2 + Math.random() * 2; this.shot = 2.5; }
  behave(dt) {
    const p = this.target();
    if (!p || !this.onScreen(20)) { this.y = this.baseY + Math.sin(this.t * 2) * 6; return; }
    this.cool -= dt; this.shot -= dt;
    if (this.state === 'hover') {
      const want = p.cx + (this.cx < p.cx ? -70 : 70);
      this.vx += (Math.sign(want - this.cx) * 50 - this.vx) * dt * 2;
      this.x += this.vx * dt;
      this.y = this.baseY + Math.sin(this.t * 2.4) * 10;
      this.face = p.cx < this.cx ? -1 : 1;
      if (this.cool <= 0) { this.state = 'tell'; this.cool = 0.45; }
      if (this.world.diff > 1.25 && this.shot <= 0) { this.shot = 3.2 / this.world.diff; this.shootAt(95, { r: 2, color: PINK }); }
    } else if (this.state === 'tell') {
      if (this.cool <= 0) { const a = Math.atan2(p.cy - this.cy, p.cx - this.cx); this.dvx = Math.cos(a) * 170; this.dvy = Math.sin(a) * 170; this.state = 'dive'; this.cool = 0.9; }
    } else if (this.state === 'dive') {
      this.x += this.dvx * dt; this.y += this.dvy * dt;
      if (this.cool <= 0 || this.world.solidAtPx(this.cx, this.y + this.h + 2)) { this.state = 'back'; }
    } else if (this.state === 'back') {
      this.y += (this.baseY - this.y) * Math.min(1, dt * 2.5);
      if (Math.abs(this.y - this.baseY) < 3) { this.state = 'hover'; this.cool = 2.5 + Math.random() * 2; }
    }
  }
  draw() {
    if (this.drawArt()) return;
    const f = Math.floor(this.t * 20) % 2, tell = this.state === 'tell' && f;
    const img = sprite('drone' + f + (tell ? 't' : ''), 20, 15, g => {
      ell(g, 10, 1.8, f ? 9 : 5, 1.3, '#ffffff');
      cap(g, 10, 2, 10, 5, 0.9, '#8e86a8');
      ball(g, 10, 9, 7.5, '#c9c2d8', 5.5);
      circ(g, 12, 9, 3.2, '#ffffff'); circ(g, 12.6, 9.2, 1.9, tell ? '#ff5a8a' : PINK); circ(g, 12, 8.4, 0.6, '#ffffff');
      ell(g, 4, 13, 1.6, 2.6, '#8fd694', 0.5);
    });
    drawSprite(img, this.cx, this.y + this.h + 2, this.face < 0, this.flash > 0);
  }
}

// Stationary mortar that lobs shells at the player's position.
class Mortar extends Enemy {
  constructor(w, s) { super(w, s, 16, 13); this.setHp(3); this.score = 200; this.cool = 1.5 + Math.random(); this.recoil = 0; }
  behave(dt) {
    this.physics(dt);
    this.recoil = Math.max(0, this.recoil - dt);
    const p = this.facePlayer();
    if (!p || !this.onScreen(-10)) return;
    this.cool -= dt;
    if (this.cool <= 0) {
      this.cool = 3.2 / this.world.diff + Math.random() * 0.5;
      const T = 1.15, dx = p.cx - this.cx + (Math.random() - 0.5) * 24, dy = p.y + p.h - this.y;
      const g = this.world.grav;
      const vx = dx / T, vy = (dy - 0.5 * g * T * T) / T;
      this.world.fireE(this.cx, this.y, vx, vy, {
        grav: g, r: 3, color: '#ffb030', life: 3,
        onDeath: (wd, b) => wd.explode(b.x, b.y, 18, { small: true, hurtPlayers: true }),
      });
      this.recoil = 0.25; sfx('enemyshot');
    }
  }
  draw() {
    if (this.drawArt()) return;
    const r = this.recoil > 0 ? 1 : 0;
    const img = sprite('mortar' + r, 20, 17, g => {
      cap(g, 10, 9, 12 + r, 2 + r, 3, '#6f688a'); circ(g, 12.5 + r, 1.8 + r, 2.6, '#4e4668');
      ball(g, 10, 11, 8, '#a89cc4', 5);
      circ(g, 5, 15, 3, '#6f688a'); circ(g, 15, 15, 3, '#6f688a'); circ(g, 5, 15, 1, '#c9c2d8'); circ(g, 15, 15, 1, '#c9c2d8');
      circ(g, 10, 10, 1.6, PINK); ell(g, 3, 8, 1.4, 2.4, '#8fd694', -0.6);
    });
    drawSprite(img, this.cx, this.y + this.h + 2, this.face < 0, this.flash > 0);
  }
}

// Cave bat: hangs, then swoops at the player.
class Bat extends Enemy {
  constructor(w, s) {
    super(w, s, 12, 8); this.setHp(1); this.score = 100; this.gravity = false; this.flying = true; this.state = 'hang';
    // snap to the ceiling above if there is one
    for (let y = this.y; y > 0; y -= 4) if (w.solidAtPx(this.cx, y)) { this.y = Math.floor(y / TS + 1) * TS; break; }
    this.homeY = this.y;
  }
  behave(dt) {
    const p = this.target();
    if (this.state === 'hang') {
      if (p && Math.abs(p.cx - this.cx) < 100 && this.onScreen(-5)) { this.state = 'swoop'; this.st = 0; this.face = p.cx < this.cx ? -1 : 1; sfx('dash'); }
      return;
    }
    this.st += dt;
    if (this.state === 'swoop') {
      const tx = p ? p.cx : this.cx;
      this.vx += (Math.sign(tx - this.cx) * 110 - this.vx) * dt * 2;
      const ty = p ? p.cy : this.homeY;
      this.vy = (ty - this.cy) * 1.5 + Math.sin(this.st * 8) * 40;
      this.x += this.vx * dt; this.y += this.vy * dt;
      this.face = this.vx < 0 ? -1 : 1;
      if (this.st > 3.5) this.state = 'leave';
    } else { this.y -= 60 * dt; this.x += this.face * 60 * dt; if (this.y < this.world.cam.y - 20) this.dead = true; }
  }
  draw() {
    if (this.drawArt()) return;
    const f = this.state === 'hang' ? 2 : Math.floor(this.t * 12) % 2;
    const img = sprite('bat' + f, 18, 12, g => {
      if (f === 2) { ell(g, 9, 6, 4, 5.5, '#8a6aac'); ell(g, 9, 6, 2.6, 4.6, '#a888c8'); circ(g, 7.8, 8, 0.9, PINK); circ(g, 10.2, 8, 0.9, PINK); return; }
      const wy = f ? 2 : 7;
      poly(g, [7, 6, 0, wy, 2, wy + 3, 5, wy + 1.5, 7, 8], '#8a6aac'); poly(g, [11, 6, 18, wy, 16, wy + 3, 13, wy + 1.5, 11, 8], '#8a6aac');
      ball(g, 9, 7, 4, '#a888c8');
      poly(g, [6.5, 4, 7, 1.5, 8.2, 3.6], '#a888c8'); poly(g, [11.5, 4, 11, 1.5, 9.8, 3.6], '#a888c8');
      circ(g, 7.8, 7, 1.1, '#ffffff'); circ(g, 10.2, 7, 1.1, '#ffffff'); circ(g, 8, 7.2, 0.6, PINK); circ(g, 10.4, 7.2, 0.6, PINK);
    });
    drawSprite(img, this.cx, this.y + this.h + 3, this.face < 0, this.flash > 0);
  }
}

// Spider-like crawler: patrols a ceiling, drops on a thread, then hunts on the ground.
class Crawler extends Enemy {
  constructor(w, s) {
    super(w, s, 14, 8); this.setHp(2); this.score = 150;
    this.state = 'ground';
    for (let y = this.y; y > 0; y -= 4) if (w.solidAtPx(this.cx, y)) { this.y = Math.floor(y / TS + 1) * TS; this.state = 'ceiling'; break; }
    if (s.ceiling && this.state !== 'ceiling') this.state = 'ground';
    this.gravity = this.state !== 'ceiling'; this.anchorY = this.y; this.face = Math.random() < 0.5 ? -1 : 1;
  }
  behave(dt) {
    const p = this.target();
    if (this.state === 'ceiling') {
      this.x += this.face * 26 * dt;
      const ax = this.face > 0 ? this.x + this.w + 1 : this.x - 1;
      if (!this.world.solidAtPx(ax, this.y - 2) || this.world.solidAtPx(ax, this.y + 2)) this.face *= -1;
      if (p && Math.abs(p.cx - this.cx) < 18 && p.y > this.y && this.onScreen(-5)) { this.state = 'drop'; this.gravity = true; this.vy = 0; }
      return;
    }
    if (this.state === 'drop') { this.physics(dt); if (this.onGround) this.state = 'ground'; return; }
    if (p && this.onScreen(10)) { this.face = p.cx < this.cx ? -1 : 1; this.vx = this.face * 52; } else this.vx = 0;
    this.physics(dt);
    if (this.onGround && this.t % 2.5 < dt && p && Math.abs(p.cx - this.cx) < 60) this.vy = -200;
  }
  draw() {
    if (this.drawArt()) return;
    if (this.state === 'drop') rect(this.cx - 0.3, this.anchorY, 0.8, this.y - this.anchorY, '#f4f0ff');
    const f = Math.floor(this.t * 10) % 2, up = this.state === 'ceiling';
    const img = sprite('crawl' + f + (up ? 'u' : ''), 18, 11, g => {
      if (up) { g.translate(0, 11); g.scale(1, -1); }
      for (let i = 0; i < 3; i++) { const o = (i + f) % 2; cap(g, 6 - i * 1.5, 6, 1 - i * 1.2, 10 - o, 0.7, '#5c4a78'); cap(g, 12 + i * 1.5, 6, 17 + i * 0.2 - i, 10 - (1 - o), 0.7, '#5c4a78'); }
      ball(g, 9, 5.5, 5.5, '#8a74ac', 4.2);
      circ(g, 11, 5, 1.5, '#ffffff'); circ(g, 13.3, 5.2, 1.1, '#ffffff'); circ(g, 11.4, 5.2, 0.8, PINK); circ(g, 13.5, 5.4, 0.6, PINK);
    });
    drawSprite(img, this.cx, this.y + this.h + 2, this.face < 0, this.flash > 0);
  }
}

// Sniper hidden in a building window.
class WindowSniper extends Enemy {
  constructor(w, s) { super(w, s, 12, 14); this.setHp(2); this.score = 200; this.gravity = false; this.contact = false; this.invuln = true; this.state = 'hidden'; this.cool = 1 + Math.random() * 2; this.pop = 0; }
  behave(dt) {
    const p = this.facePlayer();
    this.cool -= dt;
    if (this.state === 'hidden') { this.pop = Math.max(0, this.pop - dt * 5); this.invuln = true; if (this.cool <= 0 && p && this.onScreen(-20)) { this.state = 'aim'; this.cool = 0.8; } }
    else if (this.state === 'aim') { this.pop = Math.min(1, this.pop + dt * 5); this.invuln = false; if (this.cool <= 0) { this.shootAt(130, { r: 2, color: '#ffe066' }, undefined, undefined, this.cx, this.y + 5); this.state = 'shot'; this.cool = 0.6; } }
    else if (this.state === 'shot' && this.cool <= 0) { this.state = 'hidden'; this.cool = 2.2 / this.world.diff + Math.random() * 1.5; }
  }
  draw() {
    panel(this.x - 4, this.y - 3, this.w + 8, this.h + 5, OUTLINE, null, 3);
    panel(this.x - 3, this.y - 2, this.w + 6, this.h + 3, '#4a3a68', null, 2.5);
    if (this.pop > 0.1) {
      const img = rigSprite('sniper', { pal: GRAFT, style: 'grunt', pose: 'stand', frame: 0, aim: 0, gun: { body: '#5c5078', tip: '#ffe08a' } });
      ctx.save(); ctx.beginPath(); ctx.rect(this.x - 3, this.y - 2, this.w + 6, this.h + 3); ctx.clip();
      if (!drawArt('en_sniper', this.cx, this.y + this.h + 12 - this.pop * 11, 22, this.face > 0, this.flash > 0)) drawSprite(img, this.cx, this.y + 27 - this.pop * 11, this.face < 0, this.flash > 0);
      ctx.restore();
      if (this.state === 'aim') { const p = this.target(); if (p && Math.floor(this.t * 20) % 2) { ctx.strokeStyle = 'rgba(255,122,168,0.6)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(this.cx, this.y + 5); ctx.lineTo(p.cx, p.cy); ctx.stroke(); } }
    }
    panel(this.x - 4, this.y + this.h, this.w + 8, 2.5, '#c8bcdc', null, 1.2);
  }
}

// Mounted turret (on a block or hanging from the ceiling) with a rotating barrel.
class Turret extends Enemy {
  constructor(w, s) {
    super(w, s, 14, 12); this.setHp(6); this.score = 300; this.gravity = false; this.contact = true;
    this.ceiling = !!s.ceiling; this.angle = Math.PI; this.cool = 1.5; this.burst = 0;
    if (this.ceiling) this.y = s.y; // hangs below y
  }
  behave(dt) {
    const p = this.target();
    if (!p || !this.onScreen(-6)) return;
    const my = this.ceiling ? this.y + 8 : this.y + 4;
    const want = Math.atan2(p.cy - my, p.cx - this.cx);
    let d = want - this.angle; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    this.angle += Math.max(-2 * dt, Math.min(2 * dt, d));
    this.cool -= dt;
    if (this.cool <= 0 && Math.abs(d) < 0.3) {
      const sp = 120 + 10 * this.world.diff;
      this.world.fireE(this.cx + Math.cos(this.angle) * 10, my + Math.sin(this.angle) * 10, Math.cos(this.angle) * sp, Math.sin(this.angle) * sp, { r: 2, color: '#ff3a3a' });
      sfx('enemyshot');
      this.burst++;
      if (this.burst >= 3) { this.burst = 0; this.cool = 2.6 / this.world.diff; } else this.cool = 0.14;
    }
  }
  draw() {
    if (this.drawArt()) return;
    const my = this.ceiling ? this.y + 8 : this.y + 4;
    if (this.ceiling && !this.world.solidAtPx(this.cx, this.y - 2)) { rect(this.cx - 1.5, this.world.cam.y - 10, 3, this.y - this.world.cam.y + 10, OUTLINE); rect(this.cx - 0.8, this.world.cam.y - 10, 1.6, this.y - this.world.cam.y + 10, '#b4b0cc'); }
    ctx.save(); ctx.translate(this.cx, my); ctx.rotate(this.angle);
    ctx.fillStyle = OUTLINE; ctx.beginPath(); ctx.roundRect(-1, -3.5, 16, 7, 3.5); ctx.fill();
    ctx.fillStyle = '#8e86a8'; ctx.beginPath(); ctx.roundRect(0, -2.5, 14, 5, 2.5); ctx.fill();
    ctx.fillStyle = '#ff9ab0'; ctx.beginPath(); ctx.arc(13, 0, 1.4, 0, 7); ctx.fill();
    ctx.restore();
    const c = this.ceiling;
    const img = sprite('turret' + (c ? 'c' : ''), 18, 13, g => {
      rr(g, 1, c ? 0 : 7, 16, 6, 3, '#6f688a');
      ball(g, 9, c ? 6 : 7, 6.5, '#b4accc');
      circ(g, 9, c ? 6 : 7, 2, PINK); circ(g, 8.4, c ? 5.4 : 6.4, 0.6, '#ffffff');
    });
    drawSprite(img, this.cx, this.y + 14, false, this.flash > 0);
  }
}

// Proximity mine.
class Mine extends Enemy {
  constructor(w, s) { super(w, s, 10, 4); this.setHp(1); this.score = 50; this.contact = false; this.fuse = -1; this.dropChance = 0; }
  behave(dt) {
    this.physics(dt);
    const p = this.target();
    if (this.fuse < 0 && p && Math.abs(p.cx - this.cx) < 26 && Math.abs(p.cy - this.cy) < 22) { this.fuse = 0.55; sfx('warn'); }
    if (this.fuse >= 0) { this.fuse -= dt; if (this.fuse <= 0) this.boom(); }
  }
  boom() { this.dead = true; this.world.explode(this.cx, this.cy, 26, { hurtPlayers: true }); }
  die() { if (!this.dead) { this.world.addScore(this.score, this.cx, this.y); this.boom(); } }
  draw() {
    if (this.drawArt()) return;
    const fast = this.fuse >= 0;
    const on = Math.floor(this.t * (fast ? 16 : 2)) % 2;
    ctx.fillStyle = OUTLINE; ctx.beginPath(); ctx.ellipse(this.cx, this.y + 4, 6.5, 4.5, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#8e86a8'; ctx.beginPath(); ctx.ellipse(this.cx, this.y + 4, 5.5, 3.6, 0, Math.PI, 0); ctx.fill();
    dot(this.cx, this.y, 1.8, OUTLINE); dot(this.cx, this.y, 1.2, on ? '#ff7a9a' : '#7a4a68');
  }
}

// Fast vehicle with a gunner on top.
class Buggy extends Enemy {
  constructor(w, s) { super(w, s, 30, 16); this.setHp(8); this.score = 400; this.delay = s.delay || 0; this.active = false; this.cool = 1.2; this.face = -1; this.contactDmg = 1; }
  behave(dt) {
    if (!this.active) { if (this.onScreen(-4)) { this.delay -= dt; if (this.delay <= 0) { this.active = true; sfx('rocket'); } } this.physics(dt); return; }
    const p = this.target();
    this.vx += (this.face * 125 * Math.min(1.3, this.world.diff) - this.vx) * dt * 1.5;
    this.physics(dt);
    const ax = this.face > 0 ? this.x + this.w + 2 : this.x - 2;
    const edge = this.onGround && !this.world.solidAtPx(ax, this.y + this.h + 4);
    const offscreen = this.face < 0 ? this.x < this.world.cam.x + 4 : this.x + this.w > this.world.cam.x + 380;
    if (this.hitWall || edge || offscreen) { this.face *= -1; this.vx = 0; }
    if (Math.random() < 0.4) this.world.particles.push(new Particle(this.face > 0 ? this.x : this.x + this.w, this.y + this.h - 4, -this.face * 30, -10, 0.4, '#8a7a6a', 3, 0, 'grow'));
    this.cool -= dt;
    if (p && this.cool <= 0) { this.cool = 1.6 / this.world.diff; this.shootAt(110, { r: 2, color: PINK }, undefined, undefined, this.cx, this.y); }
  }
  draw() {
    if (this.drawArt()) return;
    const f = Math.floor(this.t * 14) % 4;
    const img = sprite('buggy' + f, 34, 25, g => {
      rr(g, 2, 12, 30, 8, 4, '#e0a878'); rr(g, 4, 10, 20, 4, 2, '#f0c49a'); rr(g, 3, 12.5, 12, 1.6, 0.8, '#ffe0c0');
      cap(g, 24, 13, 28, 8, 1, '#6f688a');
      for (const wx of [8, 26]) { ball(g, wx, 20, 4.6, '#6f688a'); circ(g, wx, 20, 1.8, '#c9c2d8'); const a = f * 0.8; cap(g, wx + Math.cos(a) * 3, 20 + Math.sin(a) * 3, wx - Math.cos(a) * 3, 20 - Math.sin(a) * 3, 0.5, '#4e4668'); }
      rr(g, 12, 3, 8, 8, 3, GRAFT.suit); ball(g, 16, 3, 3.6, GRAFT.hair); rr(g, 16, 2, 4, 1.8, 0.9, GRAFT.visor);
      cap(g, 18, 6, 26, 6, 1, '#5c5078'); circ(g, 4, 15, 1.2, PINK);
    });
    drawSprite(img, this.cx, this.y + this.h + 4, this.face > 0, this.flash > 0);
  }
}

// Rolling snowball / boulder that grows while it rolls.
class Roller extends Enemy {
  constructor(w, s) { super(w, s, 12, 12); this.setHp(4); this.score = 150; this.face = -1; this.rot = 0; this.started = false; }
  behave(dt) {
    if (!this.started) { if (this.onScreen(-10)) this.started = true; else { this.physics(dt); return; } }
    const sp = Math.min(150, 50 + this.t * 25) * Math.min(1.3, this.world.diff);
    this.vx = this.face * sp;
    const grow = Math.min(20, this.w + dt * 2.5);
    if (grow > this.w) { const d = grow - this.w; this.x -= d / 2; this.y -= d; this.w = this.h = grow; }
    this.physics(dt);
    if (this.hitWall) { this.face *= -1; this.world.shakeCam(2); }
    this.rot += this.vx * dt / (this.w / 2);
  }
  die() {
    super.die();
    for (let i = 0; i < 12; i++) this.world.particles.push(new Particle(this.cx, this.cy, (Math.random() - 0.5) * 200, -Math.random() * 180, 0.7, this.world.theme === 'snow' ? '#ffffff' : '#d4a884', 3, 600));
  }
  draw() {
    const snow = this.world.theme === 'snow';
    if (drawArt(snow ? 'en_snowball' : 'en_boulder', this.cx, this.cy, this.w + 2, false, this.flash > 0, this.rot, 'center')) return;
    const r = this.w / 2;
    dot(this.cx, this.cy, r + 1.2, OUTLINE);
    dot(this.cx, this.cy, r, this.flash > 0 ? '#ffffff' : (snow ? '#f4fbff' : '#d4a884'));
    for (let i = 0; i < 3; i++) { const a = this.rot + i * 2.1; dot(this.cx + Math.cos(a) * r * 0.55, this.cy + Math.sin(a) * r * 0.55, r * 0.18, snow ? '#bcdcf4' : '#b08664'); }
    dot(this.cx - r * 0.4, this.cy - r * 0.4, r * 0.22, '#ffffff');
  }
}

// Hopping mutant blob that splits in two when killed.
class Mutant extends Enemy {
  constructor(w, s) {
    const small = !!s.small;
    super(w, s, small ? 9 : 14, small ? 8 : 12);
    this.small = small; this.setHp(small ? 1 : 3); this.score = small ? 80 : 200; this.cool = 0.6 + Math.random();
    if (s.vx) { this.vx = s.vx; this.vy = -180; }
  }
  behave(dt) {
    this.physics(dt);
    if (this.onGround) this.vx *= 0.8;
    const p = this.target();
    if (!p || !this.onScreen(10)) return;
    this.cool -= dt;
    if (this.onGround && this.cool <= 0) {
      this.face = p.cx < this.cx ? -1 : 1;
      this.vy = this.small ? -190 : -230; this.vx = this.face * (this.small ? 80 : 65) * Math.min(1.3, this.world.diff);
      this.cool = this.small ? 0.5 : 0.9;
    }
  }
  die() {
    super.die();
    if (!this.small) for (const d of [-1, 1]) this.world.spawnEnemy({ type: 'mutant', x: this.cx + d * 5, y: this.y + this.h, small: true, vx: d * 70 });
    for (let i = 0; i < 8; i++) this.world.particles.push(new Particle(this.cx, this.cy, (Math.random() - 0.5) * 140, -Math.random() * 120, 0.5, '#8ee8a0', 2, 500));
  }
  draw() {
    if (this.drawArt()) return;
    const sq = this.onGround ? 1 + Math.sin(this.t * 10) * 0.08 : 0.85;
    const key = 'mut' + (this.small ? 's' : 'b') + (sq > 1 ? 1 : 0);
    const W0 = this.w + 2, H0 = this.h + 2;
    const img = sprite(key, W0, H0, g => {
      const h = sq > 1 ? H0 - 1 : H0;
      ball(g, W0 / 2, H0 - h / 2, W0 / 2, '#8ee8a0', h / 2);
      circ(g, W0 - 5, H0 - h * 0.62, this.small ? 1.6 : 2.4, '#ffffff'); circ(g, W0 - 4.6, H0 - h * 0.6, this.small ? 0.9 : 1.3, '#3b2b4f');
      if (!this.small) { circ(g, W0 - 9.5, H0 - h * 0.58, 1.6, '#ffffff'); circ(g, W0 - 9.2, H0 - h * 0.56, 0.9, '#3b2b4f'); circ(g, 4, H0 - 3, 1.2, PINK); cap(g, W0 - 9, H0 - h * 0.25, W0 - 5, H0 - h * 0.25, 0.5, '#3b8a5a'); }
    });
    drawSprite(img, this.cx, this.y + this.h + 2, this.face < 0, this.flash > 0);
  }
}

// Jetpack trooper: hovers, keeps distance and fires aimed shots.
class Jetpack extends Enemy {
  constructor(w, s) { super(w, s, 12, 20); this.setHp(3); this.score = 250; this.gravity = false; this.flying = true; this.baseY = this.y; this.cool = 1.5; this.aim = 0; }
  behave(dt) {
    const p = this.facePlayer();
    if (!p || !this.onScreen(30)) { this.y = this.baseY + Math.sin(this.t * 2) * 4; return; }
    const want = p.cx - this.face * 110;
    this.vx += (Math.max(-70, Math.min(70, (want - this.cx) * 1.5)) - this.vx) * dt * 2;
    this.x += this.vx * dt;
    this.y = this.baseY + Math.sin(this.t * 1.7) * 18;
    this.aim = aimIndex(p.cx - this.cx, p.cy - this.cy);
    this.cool -= dt;
    if (this.cool <= 0) { this.cool = 2 / this.world.diff + Math.random() * 0.5; this.shootAt(115, { r: 2, color: '#47f0ff' }); }
    if (Math.random() < 0.6) this.world.particles.push(new Particle(this.cx - this.face * 4, this.y + this.h - 4, (Math.random() - 0.5) * 20, 60 + Math.random() * 40, 0.25, Math.random() < 0.5 ? '#ffc98a' : '#fff6c4', 2, 0, 'shrink'));
  }
  draw() {
    if (this.drawArt()) return;
    const img = rigSprite('jet', { pal: JET, style: 'grunt', pose: 'jump', frame: 0, aim: this.aim, gun: { body: '#5c5078', tip: '#8ff0ff' } });
    const px = this.cx - this.face * 6;
    panel(px - 3, this.y + 5, 6, 11, OUTLINE, null, 2.5); panel(px - 2.2, this.y + 5.8, 4.4, 9.4, '#b4b0cc', null, 2);
    drawSprite(img, this.cx, this.y + this.h + 1, this.face < 0, this.flash > 0);
  }
}

registerEnemy('grunt', Grunt);
registerEnemy('gunner', Gunner);
registerEnemy('drone', Drone);
registerEnemy('mortar', Mortar);
registerEnemy('bat', Bat);
registerEnemy('crawler', Crawler);
registerEnemy('window', WindowSniper);
registerEnemy('turret', Turret);
registerEnemy('mine', Mine);
registerEnemy('buggy', Buggy);
registerEnemy('roller', Roller);
registerEnemy('mutant', Mutant);
registerEnemy('jetpack', Jetpack);
