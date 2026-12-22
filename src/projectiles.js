// Player weapons, player bullets, enemy bullets and particles.
import { ctx, dot, OUTLINE } from './gfx.js';
import { sfx } from './audio.js';
import { isSolid, T, TS } from './level.js';

// ---------------- Particles ----------------
export class Particle {
  constructor(x, y, vx, vy, life, color, size = 1, grav = 0, kind = 'sq') {
    Object.assign(this, { x, y, vx, vy, life, max: life, color, size, grav, kind });
  }
  update(dt) { this.x += this.vx * dt; this.y += this.vy * dt; this.vy += this.grav * dt; this.life -= dt; }
  draw() {
    const k = this.life / this.max;
    let s = this.size;
    if (this.kind === 'grow') s = this.size * (1 + (1 - k) * 1.6);
    else if (this.kind === 'shrink') s = this.size * k;
    if (this.kind === 'grow' && k < 0.35) ctx.globalAlpha = Math.max(0, k / 0.35);
    dot(this.x, this.y, Math.max(0.4, s / 2), this.color);
    ctx.globalAlpha = 1;
  }
}

// ---------------- Player bullets ----------------
export class PBullet {
  constructor(o) {
    this.x = o.x; this.y = o.y; this.vx = o.vx; this.vy = o.vy;
    this.dmg = o.dmg; this.kind = o.kind; this.life = o.life ?? 1.2; this.r = o.r ?? 2;
    this.pierce = !!o.pierce; this.hitSet = this.pierce ? new Set() : null;
    this.owner = o.owner; this.toast = !!o.toast; this.t = 0; this.dead = false;
  }
  update(world, dt) {
    this.t += dt; this.life -= dt;
    if (this.kind === 'R') {
      // accelerate + gentle homing
      const sp = Math.min(380, Math.hypot(this.vx, this.vy) + 520 * dt);
      let a = Math.atan2(this.vy, this.vx);
      const tgt = world.nearestEnemy(this.x, this.y, 160);
      if (tgt) {
        const ta = Math.atan2(tgt.y + tgt.h / 2 - this.y, tgt.x + tgt.w / 2 - this.x);
        let d = ta - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
        a += Math.max(-3 * dt, Math.min(3 * dt, d));
      }
      this.vx = Math.cos(a) * sp; this.vy = Math.sin(a) * sp;
      if (Math.random() < 0.7) world.particles.push(new Particle(this.x, this.y, -this.vx * 0.1 + (Math.random() - 0.5) * 20, -this.vy * 0.1 + (Math.random() - 0.5) * 20, 0.35, Math.random() < 0.5 ? '#ffb347' : '#777', 2, 0, 'grow'));
    }
    if (this.kind === 'F') { this.vx *= 0.96; this.vy = this.vy * 0.96 - 30 * dt; this.r = 2 + this.t * 14; }
    this.x += this.vx * dt; this.y += this.vy * dt;
    if (this.life <= 0) { this.dead = true; if (this.kind === 'R') this.explode(world); return; }
    const tx = Math.floor(this.x / TS), ty = Math.floor(this.y / TS);
    const t = world.tileAt(tx, ty);
    if (isSolid(t)) {
      if (t === T.BREAK || t === T.SECRET) world.damageTile(tx, ty, this.kind === 'R' ? 5 : this.dmg);
      else if (this.kind !== 'F') world.spark(this.x, this.y, '#fff');
      this.dead = true;
      if (this.kind === 'R') this.explode(world);
    }
    if (this.x < world.cam.x - 40 || this.x > world.cam.x + 424 || this.y < world.cam.y - 60 || this.y > world.cam.y + 260) this.dead = true;
  }
  explode(world) {
    world.explode(this.x, this.y, 30, { dmg: 3 * (this.dmgMul || 1), fromPlayer: true });
  }
  onHit(world, enemy) {
    if (this.pierce) { this.hitSet.add(enemy); }
    else this.dead = true;
    if (this.kind === 'R') this.explode(world);
  }
  draw() {
    const x = this.x, y = this.y;
    switch (this.kind) {
      case 'N':
        if (this.toast) { ctx.fillStyle = OUTLINE; ctx.beginPath(); ctx.roundRect(x - 4, y - 4, 8, 8, 3); ctx.fill(); ctx.fillStyle = '#f0b878'; ctx.beginPath(); ctx.roundRect(x - 3, y - 3, 6, 6, 2.5); ctx.fill(); ctx.fillStyle = '#fbe2b8'; ctx.beginPath(); ctx.roundRect(x - 2, y - 2, 4, 4, 1.5); ctx.fill(); break; }
        dot(x, y, 3, OUTLINE); dot(x, y, 2.3, '#ffe08a'); dot(x - 0.6, y - 0.6, 1, '#ffffff'); break;
      case 'M': dot(x, y, 2.8, OUTLINE); dot(x, y, 2.1, '#ffab7a'); dot(x - 0.5, y - 0.5, 0.9, '#fff3e0'); break;
      case 'L': {
        const a = Math.atan2(this.vy, this.vx), L = 22;
        ctx.save(); ctx.translate(x, y); ctx.rotate(a);
        ctx.fillStyle = OUTLINE; ctx.beginPath(); ctx.roundRect(-L - 1, -3, L + 2, 6, 3); ctx.fill();
        ctx.fillStyle = '#7ad8ff'; ctx.beginPath(); ctx.roundRect(-L, -2, L, 4, 2); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.roundRect(-L + 3, -0.8, L - 4, 1.6, 0.8); ctx.fill();
        ctx.restore(); break;
      }
      case 'F': {
        const k = this.life / 0.34;
        let c = '#9a6a7a';
        if (k > 0.7) c = '#fff6c4'; else if (k > 0.45) c = '#ffc98a'; else if (k > 0.2) c = '#ff8f7a';
        if (k < 0.25) ctx.globalAlpha = k * 4;
        dot(x, y, this.r, c); ctx.globalAlpha = 1;
        break;
      }
      case 'R': {
        const a = Math.atan2(this.vy, this.vx);
        ctx.save(); ctx.translate(x, y); ctx.rotate(a);
        ctx.fillStyle = OUTLINE; ctx.beginPath(); ctx.roundRect(-7, -3, 13, 6, 3); ctx.fill();
        ctx.fillStyle = '#c8f08a'; ctx.beginPath(); ctx.roundRect(-6, -2, 11, 4, 2); ctx.fill();
        ctx.fillStyle = '#ff9ab0'; ctx.beginPath(); ctx.arc(4, 0, 1.6, 0, 7); ctx.fill();
        ctx.restore(); dot(x - Math.cos(a) * 8, y - Math.sin(a) * 8, 1.8, '#ffd08a'); break;
      }
      default: dot(x, y, 2, '#fff');
    }
  }
}

// Fire the given weapon from (x,y) at angle a. Returns cooldown.
export function fireWeapon(world, owner, wid, x, y, a, dmgMul = 1, toast = false) {
  const push = (ang, sp, o) => world.pbullets.push(new PBullet({ x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, owner, toast, ...o }));
  switch (wid) {
    case 'M':
      for (const d of [-0.26, -0.13, 0, 0.13, 0.26]) push(a + d, 270, { kind: 'M', dmg: 0.85 * dmgMul, life: 0.65 });
      sfx('spread'); break;
    case 'L':
      push(a, 540, { kind: 'L', dmg: 2.3 * dmgMul, pierce: true, life: 0.9, r: 4 });
      sfx('laser'); break;
    case 'F':
      push(a + (Math.random() - 0.5) * 0.25, 190 + Math.random() * 40, { kind: 'F', dmg: 0.42 * dmgMul, pierce: true, life: 0.34, r: 2 });
      sfx('flame'); break;
    case 'R': {
      const b = new PBullet({ x, y, vx: Math.cos(a) * 110, vy: Math.sin(a) * 110, kind: 'R', dmg: 2 * dmgMul, life: 1.6, r: 3, owner });
      b.dmgMul = dmgMul; world.pbullets.push(b);
      sfx('rocket'); break;
    }
    default:
      push(a, 310, { kind: 'N', dmg: 1 * dmgMul, life: 1.0, r: toast ? 3 : 2 });
      sfx(toast ? 'toast' : 'shoot');
  }
}

// ---------------- Enemy bullets ----------------
export class EBullet {
  constructor(o) {
    this.x = o.x; this.y = o.y; this.vx = o.vx || 0; this.vy = o.vy || 0;
    this.r = o.r ?? 3; this.life = o.life ?? 4; this.color = o.color || '#ff4fd8';
    this.grav = o.grav || 0; this.kind = o.kind || 'orb'; this.dmg = o.dmg || 1;
    this.passWalls = !!o.passWalls; this.onDeath = o.onDeath || null; this.t = 0; this.dead = false;
    this.ax = o.ax || 0; this.ay = o.ay || 0;
  }
  update(world, dt) {
    this.t += dt; this.life -= dt;
    this.vx += this.ax * dt; this.vy += (this.grav + this.ay) * dt;
    this.x += this.vx * dt; this.y += this.vy * dt;
    if (this.life <= 0) { this.kill(world); return; }
    if (!this.passWalls && world.solidAtPx(this.x, this.y)) { this.kill(world); return; }
    if (this.y > world.ph + 40 || this.x < world.cam.x - 80 || this.x > world.cam.x + 470) this.dead = true;
  }
  kill(world) {
    if (this.dead) return;
    this.dead = true;
    if (this.onDeath) this.onDeath(world, this);
    else world.spark(this.x, this.y, this.color);
  }
  draw() {
    const x = this.x, y = this.y, r = this.r;
    const flick = Math.floor(this.t * 16) % 2;
    if (this.kind === 'shard') {
      const a = Math.atan2(this.vy, this.vx);
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      ctx.fillStyle = OUTLINE; ctx.beginPath(); ctx.moveTo(r + 2, 0); ctx.lineTo(0, -r * 0.8 - 1); ctx.lineTo(-r - 1.5, 0); ctx.lineTo(0, r * 0.8 + 1); ctx.closePath(); ctx.fill();
      ctx.fillStyle = this.color; ctx.beginPath(); ctx.moveTo(r + 0.8, 0); ctx.lineTo(0, -r * 0.8); ctx.lineTo(-r, 0); ctx.lineTo(0, r * 0.8); ctx.closePath(); ctx.fill();
      ctx.restore(); return;
    }
    if (this.kind === 'beam') {
      const a = Math.atan2(this.vy, this.vx);
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      ctx.fillStyle = OUTLINE; ctx.beginPath(); ctx.roundRect(-r - 1, -2.5, r * 2 + 2, 5, 2.5); ctx.fill();
      ctx.fillStyle = this.color; ctx.beginPath(); ctx.roundRect(-r, -1.5, r * 2, 3, 1.5); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillRect(-r + 1, -0.5, r * 2 - 2, 1);
      ctx.restore(); return;
    }
    if (this.kind === 'rock') { dot(x, y, r + 1, OUTLINE); dot(x, y, r, this.color); dot(x - r * 0.35, y - r * 0.35, r * 0.35, '#ffffff88'); return; }
    dot(x, y, r + 1.1, OUTLINE);
    dot(x, y, r, this.color);
    dot(x, y, r * 0.55, flick ? '#ffffff' : '#fff0fa');
  }
}
