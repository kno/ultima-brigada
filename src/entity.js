// Enemy base class + registries, pickups (items), weapon pods and the secret warp.
import { ctx, sprite, drawSprite, drawArt, ART, text, rect, rr, circ, ell, ball, dot, OUTLINE } from './gfx.js';
import { sfx } from './audio.js';
import { WEAPONS } from './data.js';

export const ENEMY_TYPES = {};
export const BOSS_TYPES = {};
export function registerEnemy(type, cls) { ENEMY_TYPES[type] = cls; cls.prototype.artKey = type; }

// Illustrated enemy art: image name picker, world height, optional bob/no-flip.
const walkFrame = e => (Math.abs(e.vx) > 1 && Math.floor(e.t * 6) % 2 ? 'en_grunt_walk' : 'en_grunt');
export const ENEMY_ART = {
  grunt: { pick: walkFrame, h: 30 },
  gunner: { h: 32 },
  drone: { h: 20, bob: 1.5, noflip: true },
  mortar: { h: 22 },
  bat: { h: 17, bob: 2, noflip: true },
  crawler: { h: 15 },
  turret: { h: 18, noflip: true },
  mine: { h: 8, noflip: true },
  buggy: { h: 30 },
  mutant: { h: e => (e.small ? 11 : 19) },
  jetpack: { h: 30, bob: 1 },
};
export function registerBoss(type, cls) { BOSS_TYPES[type] = cls; }

export function createEnemy(world, spawn) {
  if (spawn.type === 'pod') return new Pod(world, spawn);
  const C = ENEMY_TYPES[spawn.type];
  if (!C) { console.warn('Unknown enemy type', spawn.type); return null; }
  return new C(world, spawn);
}
export function createBoss(world, type, arenaX, groundY) {
  const C = BOSS_TYPES[type];
  if (!C) { console.warn('Unknown boss', type); return null; }
  return new C(world, arenaX, groundY);
}

export class Enemy {
  // spawn.x = center x, spawn.y = feet y (top of the ground tile)
  constructor(world, spawn, w = 14, h = 20) {
    this.world = world;
    this.w = w; this.h = h;
    this.x = spawn.x - w / 2; this.y = spawn.y - h;
    this.vx = 0; this.vy = 0;
    this.hp = 1; this.maxHp = 1; this.score = 100;
    this.t = 0; this.flash = 0; this.dead = false; this.face = -1;
    this.gravity = true; this.contact = true; this.invuln = false; this.isBoss = false;
    this.onGround = false; this.flying = false; this.spawn = spawn;
    this.dropChance = 0.06; // chance to drop a random pickup
  }
  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }
  setHp(hp) { this.hp = this.maxHp = hp * (this.isBoss ? this.world.bossHpMul : this.world.diff); }
  target() { return this.world.nearestPlayer(this.cx, this.cy); }
  facePlayer() { const p = this.target(); if (p) this.face = p.cx < this.cx ? -1 : 1; return p; }
  update(dt) {
    this.t += dt;
    if (this.flash > 0) this.flash -= dt;
    this.behave(dt);
  }
  behave(dt) { this.physics(dt); }
  physics(dt) {
    if (this.gravity) this.vy = Math.min(this.vy + this.world.grav * dt, 500);
    this.world.moveBody(this, dt);
  }
  // returns true if damage was applied
  hit(dmg) {
    if (this.invuln || this.dead) return false;
    this.hp -= dmg; this.flash = 0.07;
    sfx(this.isBoss ? 'bosshit' : 'hit');
    if (this.hp <= 0) this.die();
    return true;
  }
  die() {
    if (this.dead) return;
    this.dead = true;
    this.world.explode(this.cx, this.cy, 10, { small: !this.isBoss });
    this.world.onEnemyKilled(this);
    if (!this.isBoss && Math.random() < this.dropChance) this.world.dropItem(this.cx, this.cy, null);
  }
  // fire an enemy bullet toward a point (or the nearest player when tx is undefined)
  shootAt(speed = 110, o = {}, tx, ty, sx = this.cx, sy = this.cy) {
    if (tx === undefined) { const p = this.target(); if (!p) return; tx = p.cx; ty = p.cy; }
    const a = Math.atan2(ty - sy, tx - sx) + (o.spread || 0);
    this.world.fireE(sx, sy, Math.cos(a) * speed, Math.sin(a) * speed, o);
    sfx('enemyshot');
  }
  onScreen(margin = 0) { return this.world.onScreen(this.x, this.y, this.w, this.h, margin); }
  draw() { rect(this.x, this.y, this.w, this.h, this.flash > 0 ? '#fff' : '#f0f'); }
  // Draw the illustrated version when available; returns false to fall back to procedural art.
  drawArt() {
    const cfg = ENEMY_ART[this.artKey];
    if (!cfg) return false;
    const name = cfg.pick ? cfg.pick(this) : 'en_' + this.artKey;
    if (!ART[name]) return false;
    const h = typeof cfg.h === 'function' ? cfg.h(this) : cfg.h;
    const bob = cfg.bob ? Math.sin(this.t * 6) * cfg.bob : 0;
    let sq = 1;
    if (this.artKey === 'mutant') sq = this.onGround ? 1 + Math.sin(this.t * 10) * 0.06 : 0.9;
    return drawArt(name, this.cx, this.y + this.h + 1 + bob, h * sq, cfg.noflip ? false : this.face > 0, this.flash > 0);
  }
}

// ---------------- Pickups ----------------
const ITEM_INFO = {
  M: { c: WEAPONS.M.color, l: 'M' }, L: { c: WEAPONS.L.color, l: 'L' }, F: { c: WEAPONS.F.color, l: 'F' }, R: { c: WEAPONS.R.color, l: 'R' }, N: { c: WEAPONS.N.color, l: 'N' },
  B: { c: '#4aff8a', l: 'V' }, S: { c: '#7ab8ff', l: 'P' }, U: { c: '#ff4f8a', l: '♥' }, H: { c: '#ff6a6a', l: '+' }, G: { c: '#ffd84a', l: '★' },
};
const ITEM_ART = { M: 'prop_w_M', L: 'prop_w_L', F: 'prop_w_F', R: 'prop_w_R', B: 'prop_p_speed', S: 'prop_p_shield', U: 'prop_p_life', H: 'prop_p_health', G: 'prop_coin' };
export const ITEM_NAMES = { M: 'ABANICO', L: 'LÁSER', F: 'LLAMARADA', R: 'COHETES', N: 'BLÁSTER', B: 'VELOCIDAD', S: 'ESCUDO', U: '¡VIDA EXTRA!', H: 'BOTIQUÍN', G: 'GEMA' };

export class Item {
  constructor(world, x, y, kind, timed = false) {
    this.world = world; this.kind = kind;
    this.w = 12; this.h = 12; this.x = x - 6; this.y = y - 12;
    this.vx = 0; this.vy = timed ? -120 : 0; this.t = Math.random() * 3; this.dead = false;
    this.life = timed ? 12 : Infinity; this.gravity = kind !== 'G';
  }
  update(dt) {
    this.t += dt; this.life -= dt;
    if (this.life <= 0) this.dead = true;
    if (this.gravity) { this.vy = Math.min(this.vy + this.world.grav * dt, 300); this.world.moveBody(this, dt); }
  }
  draw() {
    if (this.life < 3 && Math.floor(this.t * 10) % 2) return;
    const artName = ITEM_ART[this.kind];
    if (artName && ART[artName]) {
      const bob0 = Math.sin(this.t * 4) * 1.5;
      if (this.kind === 'G') { const sx = Math.abs(Math.cos(this.t * 4)); ctx.save(); ctx.translate(this.x + 6, 0); ctx.scale(Math.max(0.15, sx), 1); drawArt(artName, 0, this.y + 12 + bob0, 11); ctx.restore(); return; }
      drawArt(artName, this.x + 6, this.y + 13 + bob0, 15);
      return;
    }
    const info = ITEM_INFO[this.kind];
    const bob = Math.sin(this.t * 4) * 1.5;
    this.spin = this.kind === 'G' ? Math.floor(this.t * 6) % 6 * 0.5 : 0;
    const img = sprite('item' + this.kind + (this.kind === 'G' ? Math.floor(this.t * 6) % 6 : ''), 13, 13, g => {
      if (this.kind === 'G') {
        const sq = 0.55 + 0.45 * Math.abs(Math.cos(this.spin || 0));
        ell(g, 6.5, 6.5, 5.6 * sq, 6.2, '#d89a1a'); ell(g, 6.3, 6.3, 4.8 * sq, 5.4, '#ffd23f'); ell(g, 6.3, 6.3, 3 * sq, 3.8, '#f2b52a');
        ell(g, 5 , 4.4, 1 * sq, 1.6, '#fff6c0');
        return;
      }
      ball(g, 6.5, 6.5, 6.4, info.c);
      circ(g, 6.5, 7, 4.2, '#ffffffcc');
    });
    drawSprite(img, this.x + 6, this.y + 13 + bob);
    if (this.kind !== 'G') {
      if (this.kind === 'U') { ctx.fillStyle = '#ff6f9a'; ctx.beginPath(); const hx = this.x + 6, hy = this.y + 3.2 + bob; ctx.moveTo(hx, hy + 2); ctx.bezierCurveTo(hx, hy, hx - 3.2, hy, hx - 3.2, hy + 2); ctx.bezierCurveTo(hx - 3.2, hy + 4, hx, hy + 5, hx, hy + 6.5); ctx.bezierCurveTo(hx, hy + 5, hx + 3.2, hy + 4, hx + 3.2, hy + 2); ctx.bezierCurveTo(hx + 3.2, hy, hx, hy, hx, hy + 2); ctx.fill(); }
      else text(info.l, this.x + 6, this.y + 2.2 + bob, '#3b2b4f', 'c', 1, null);
    }
  }
}

// Flying capsule carrying a pickup. Shoot it to release the item.
export class Pod extends Enemy {
  constructor(world, spawn) {
    super(world, spawn, 16, 10);
    this.item = spawn.item || 'M';
    this.gravity = false; this.contact = false; this.score = 50; this.flying = true;
    this.hp = this.maxHp = 1;
    this.baseY = this.y; this.started = false; this.dropChance = 0;
  }
  behave(dt) {
    if (!this.started) { this.started = true; this.x = this.world.cam.x + 400; this.baseY = Math.max(this.world.cam.y + 30, this.baseY - 20); }
    this.x -= 55 * dt;
    this.y = this.baseY + Math.sin(this.t * 2.5) * 14;
    if (this.x < this.world.cam.x - 40) this.dead = true;
  }
  die() {
    if (this.dead) return;
    this.dead = true;
    this.world.explode(this.cx, this.cy, 8, { small: true });
    this.world.items.push(new Item(this.world, this.cx, this.cy, this.item, false));
    this.world.addScore(this.score, this.cx, this.cy);
  }
  draw() {
    if (drawArt('prop_pod', this.cx, this.y + 14, 18, false, this.flash > 0)) { text(this.item === 'U' ? '♥' : this.item, this.cx, this.y + 15, '#fff', 'c', 0.8); return; }
    const f = Math.floor(this.t * 12) % 2;
    const img = sprite('pod' + f, 24, 14, g => {
      ell(g, 5, f ? 3 : 6, 5, 2.2, '#ffffff', f ? -0.3 : 0.2); ell(g, 19, f ? 3 : 6, 5, 2.2, '#ffffff', f ? 0.3 : -0.2);
      ball(g, 12, 8, 7, '#e8e4f4', 5.5);
      rr(g, 7, 9.5, 10, 2.4, 1.2, '#c8c0dc');
      circ(g, 12, 7, 2.6, '#ff9ab0'); circ(g, 11.3, 6.3, 0.8, '#ffffff');
    });
    drawSprite(img, this.cx, this.y + 13, false, this.flash > 0);
    text(this.item === 'U' ? '♥' : this.item, this.cx, this.y + 14, '#fff', 'c', 0.8);
  }
}

// Secret portal to the hidden bonus level.
export class Warp {
  constructor(world, spawn) { this.world = world; this.x = spawn.x - 8; this.y = spawn.y - 28; this.w = 16; this.h = 28; this.t = 0; this.dead = false; }
  update(dt) {
    this.t += dt;
    for (const p of this.world.players) if (p.alive && this.world.overlap(p, this)) { this.world.enterWarp(); this.dead = true; sfx('secret'); }
  }
  draw() {
    if (drawArt('prop_portal', this.x + 8, this.y + 30, 32, false, false, Math.sin(this.t * 2) * 0.1)) return;
    const cx = this.x + 8, cy = this.y + 14;
    ctx.fillStyle = OUTLINE; ctx.beginPath(); ctx.ellipse(cx, cy, 10, 15, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#c9a8ff'; ctx.beginPath(); ctx.ellipse(cx, cy, 9, 14, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.ellipse(cx, cy, 6 + Math.sin(this.t * 4), 10 + Math.sin(this.t * 4), 0, 0, 7); ctx.fill();
    for (let i = 0; i < 6; i++) { const a = this.t * 3 + i * 1.05; dot(cx + Math.cos(a) * 7, cy + Math.sin(a) * 11, 1.3, i % 2 ? '#ffffff' : '#ff9ab0'); }
  }
}
