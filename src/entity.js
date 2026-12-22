// Enemy base class + registries, pickups (items), weapon pods and the secret warp.
import { ctx, sprite, drawSprite, rect, text } from './gfx.js';
import { sfx } from './audio.js';
import { WEAPONS } from './data.js';

export const ENEMY_TYPES = {};
export const BOSS_TYPES = {};
export function registerEnemy(type, cls) { ENEMY_TYPES[type] = cls; }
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
}

// ---------------- Pickups ----------------
const ITEM_INFO = {
  M: { c: WEAPONS.M.color, l: 'M' }, L: { c: WEAPONS.L.color, l: 'L' }, F: { c: WEAPONS.F.color, l: 'F' }, R: { c: WEAPONS.R.color, l: 'R' }, N: { c: WEAPONS.N.color, l: 'N' },
  B: { c: '#4aff8a', l: 'V' }, S: { c: '#7ab8ff', l: 'P' }, U: { c: '#ff4f8a', l: '♥' }, H: { c: '#ff6a6a', l: '+' }, G: { c: '#ffd84a', l: '★' },
};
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
    const info = ITEM_INFO[this.kind];
    const bob = Math.round(Math.sin(this.t * 4) * 1.5);
    const img = sprite('item' + this.kind, 12, 12, g => {
      if (this.kind === 'G') {
        g.fillStyle = '#b8860b'; g.fillRect(3, 1, 6, 10); g.fillRect(1, 3, 10, 6);
        g.fillStyle = info.c; g.fillRect(4, 2, 4, 8); g.fillRect(2, 4, 8, 4);
        g.fillStyle = '#fff'; g.fillRect(4, 3, 2, 2); return;
      }
      g.fillStyle = '#222'; g.fillRect(0, 0, 12, 12);
      g.fillStyle = info.c; g.fillRect(1, 1, 10, 10);
      g.fillStyle = '#ffffff66'; g.fillRect(1, 1, 10, 2);
    });
    drawSprite(img, this.x + 6, this.y + 13 + bob);
    if (this.kind !== 'G') text(info.l, this.x + 3, this.y + 3 + bob, '#111', 'l', 1, null);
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
    const f = Math.floor(this.t * 12) % 2;
    const img = sprite('pod' + f, 22, 12, g => {
      g.fillStyle = '#c8ccd8'; g.fillRect(5, 2, 12, 8); g.fillStyle = '#8a90a0'; g.fillRect(5, 8, 12, 2);
      g.fillStyle = '#ff3a3a'; g.fillRect(9, 4, 4, 3);
      g.fillStyle = '#e0e4ee'; if (f) { g.fillRect(0, 1, 5, 2); g.fillRect(17, 1, 5, 2); } else { g.fillRect(0, 4, 5, 2); g.fillRect(17, 4, 5, 2); }
    });
    drawSprite(img, this.cx, this.y + 12, false, this.flash > 0);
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
    for (let i = 0; i < 6; i++) {
      const a = this.t * 3 + i;
      ctx.fillStyle = i % 2 ? '#ffd84a' : '#b04cff';
      ctx.fillRect(Math.round(this.x + 8 + Math.cos(a) * (6 - i * 0.6) - 1), Math.round(this.y + 14 + Math.sin(a) * (12 - i)), 3, 3);
    }
    rect(this.x + 6, this.y + 6, 4, 16, '#ffffff88');
  }
}
