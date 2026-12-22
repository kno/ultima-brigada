// Player character: movement, abilities, aiming, shooting, damage, death/respawn, rendering.
import { ctx, drawSprite, rect, drawArt, ART } from './gfx.js';
import { sfx } from './audio.js';
import { input } from './input.js';
import { CHARS, WEAPONS } from './data.js';
import { rigSprite, muzzle } from './rig.js';
import { fireWeapon, Particle } from './projectiles.js';
import { T } from './level.js';

const STYLE = { bolt: 'spiky', anvil: 'bandana', shade: 'hood', toasty: 'toaster' };
// gun tip offsets (feet-relative, facing right) for the illustrated hero frames, by aim
const ART_MUZZLE = [[17, -21], [15, -33], [6, -41], [14, -10], [4, -2]];
const RUN_SEQ = ['run1', 'run2', 'run3', 'run2'];
const AIM_RUN_SEQ = ['1', '2', '3', '2'];
const GUN = { N: '#ffe066', M: '#ff7a3d', L: '#57e8ff', F: '#ff4b1f', R: '#b6ff4a' };

export class Player {
  constructor(world, idx, ps) {
    this.world = world; this.idx = idx; this.ps = ps; // ps: persistent per-player session state {char, lives, weapon}
    this.def = CHARS[ps.char];
    this.w = 10; this.hStand = 22; this.hCrouch = 13; this.h = this.hStand;
    this.vx = 0; this.vy = 0; this.face = 1; this.aim = 0;
    this.onGround = false; this.crouch = false;
    this.hp = this.def.hp; this.state = 'alive';
    this.inv = 2; this.shield = 0; this.speedT = 0;
    this.fireCd = 0; this.coyote = 0; this.jumpBuf = 0; this.airJumps = 0;
    this.dashT = 0; this.dashCd = 0; this.slamming = false; this.slamCd = 0; this.hoverT = 0;
    this.runT = 0; this.hurtT = 0; this.deadT = 0; this.shootAnim = 0;
    this.groundTile = 0; this.platform = null;
    this.spawnAt(world.lvl.startX + idx * 20, world.lvl.startY);
  }
  get alive() { return this.state === 'alive'; }
  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }
  spawnAt(x, y) { this.x = x - this.w / 2; this.h = this.hStand; this.y = y - this.h - 1; this.vx = 0; this.vy = 0; }

  update(dt) {
    const I = input.players[this.idx];
    const W = this.world;
    if (this.state === 'dead') {
      this.deadT += dt;
      this.vy = Math.min(this.vy + W.grav * dt, 400); this.vx *= 0.96;
      if (this.y < W.ph + 30) W.moveBody(this, dt);
      if (this.deadT > 1.6) this.afterDeath();
      return;
    }
    if (this.state !== 'alive') return;
    this.inv = Math.max(0, this.inv - dt); this.shield = Math.max(0, this.shield - dt);
    this.speedT = Math.max(0, this.speedT - dt); this.fireCd -= dt; this.hurtT -= dt;
    this.dashCd -= dt; this.slamCd -= dt; this.shootAnim -= dt;

    const left = I.held.left, right = I.held.right, up = I.held.up, down = I.held.down;
    const ice = this.groundTile === T.ICE;
    const spd = this.def.speed * (this.speedT > 0 ? 1.35 : 1);

    // crouch only when on ground and pressing down without horizontal input
    const wantCrouch = this.onGround && down && !left && !right;
    if (wantCrouch !== this.crouch) {
      if (wantCrouch) { this.y += this.hStand - this.hCrouch; this.h = this.hCrouch; this.crouch = true; }
      else if (!W.solidRect(this.x, this.y - (this.hStand - this.hCrouch), this.w, this.hStand - this.hCrouch)) { this.y -= this.hStand - this.hCrouch; this.h = this.hStand; this.crouch = false; }
    }

    // horizontal
    let move = 0;
    if (!this.crouch) { if (left) move -= 1; if (right) move += 1; }
    if (left && !right) this.face = -1; else if (right && !left) this.face = 1;
    if (this.dashT > 0) {
      this.dashT -= dt; this.vx = this.face * 260;
      if (Math.random() < 0.8) W.particles.push(new Particle(this.cx, this.cy + (Math.random() - 0.5) * 16, 0, 0, 0.25, this.def.pal.acc, 3, 0, 'shrink'));
    } else {
      const target = move * spd;
      let acc = this.onGround ? 22 : 12;
      if (ice) acc = 3.2;
      this.vx += (target - this.vx) * Math.min(1, acc * dt);
      if (!ice && Math.abs(target - this.vx) < 4) this.vx = target;
    }
    let extraVx = 0;
    if (this.onGround && this.groundTile === T.CONV_L) extraVx = -45;
    if (this.onGround && this.groundTile === T.CONV_R) extraVx = 45;

    // jumping
    this.coyote = this.onGround ? 0.09 : this.coyote - dt;
    this.jumpBuf = I.pressed.jump ? 0.12 : this.jumpBuf - dt;
    if (this.onGround) { this.airJumps = this.def.ability === 'doublejump' ? 1 : 0; this.hoverT = 0.9; }
    if (this.jumpBuf > 0 && !this.crouch) {
      if (this.coyote > 0) this.doJump(1);
      else if (this.airJumps > 0 && I.pressed.jump) { this.airJumps--; this.doJump(0.88); for (let i = 0; i < 8; i++) W.particles.push(new Particle(this.cx, this.y + this.h, (Math.random() - 0.5) * 80, Math.random() * 40, 0.3, '#ffd23f', 2)); }
    } else if (this.jumpBuf > 0 && this.crouch && (this.groundTile === T.PLAT || this.platform)) {
      this.dropT = 0.25; this.jumpBuf = 0; this.platform = null; this.onGround = false; // drop through one-way platform
    }
    this.dropT = Math.max(0, (this.dropT || 0) - dt);
    if (!I.held.jump && this.vy < -120) this.vy = -120; // variable jump height
    let g = W.grav;
    if (this.def.ability === 'hover' && I.held.jump && this.vy > 0 && this.hoverT > 0) { this.hoverT -= dt; this.vy = Math.min(this.vy, 30); g = 0; if (Math.random() < 0.5) W.particles.push(new Particle(this.cx, this.y + this.h, (Math.random() - 0.5) * 20, 40, 0.3, '#ffb030', 2)); }
    if (this.dashT > 0) g = 0;
    this.vy = Math.min(this.vy + g * dt, 420);
    if (this.dashT > 0) this.vy = 0;

    // ability button
    if (I.pressed.special) this.useAbility();
    if (this.slamming) { this.vy = 420; this.vx = 0; }

    const ovx = this.vx;
    this.vx += extraVx;
    const wasGround = this.onGround;
    W.moveBody(this, dt);
    this.vx = ovx;
    if (!wasGround && this.onGround) { sfx('land'); if (this.slamming) this.landSlam(); }
    // keep inside camera
    const minX = W.cam.x, maxX = W.cam.x + 384 - this.w;
    if (this.x < minX) { this.x = minX; this.vx = Math.max(0, this.vx); }
    if (this.x > maxX) { this.x = maxX; this.vx = Math.min(0, this.vx); }

    // aim
    if (up && (left || right)) this.aim = 1;
    else if (up) this.aim = 2;
    else if (down && (left || right)) this.aim = 3;
    else if (down && !this.onGround) this.aim = 4;
    else this.aim = 0;

    // shooting
    if (I.held.shoot && this.fireCd <= 0 && this.dashT <= 0) this.shoot();

    // animation
    if (this.onGround && Math.abs(this.vx) > 10) this.runT += dt * Math.abs(this.vx) / 9; else this.runT = 0;

    // hazards: tiles
    const tl = W.tileUnder(this);
    if (tl === T.SPIKE || tl === T.ACID) this.hurt(1, true);
    if (this.y > W.ph + 8) this.die(true);
  }

  doJump(mul) {
    this.vy = -this.def.jump * mul * Math.sqrt(this.world.lvl.gravity);
    this.coyote = 0; this.jumpBuf = 0; this.onGround = false; this.platform = null;
    sfx('jump');
  }

  useAbility() {
    const W = this.world;
    switch (this.def.ability) {
      case 'dash':
        if (this.dashCd <= 0) { this.dashT = 0.2; this.dashCd = 0.75; this.inv = Math.max(this.inv, 0.3); sfx('dash'); }
        break;
      case 'slam':
        if (this.slamCd > 0) break;
        if (this.onGround) { this.slamCd = 1.2; this.landSlam(); }
        else { this.slamming = true; sfx('dash'); }
        break;
      case 'doublejump':
        // Bolt's special: quick air burst shot ring when available
        if (this.slamCd <= 0) {
          this.slamCd = 2.5;
          for (let i = 0; i < 8; i++) fireWeapon(W, this, 'N', this.cx, this.cy, i / 8 * Math.PI * 2, this.def.dmgMul, false);
        }
        break;
      case 'hover':
        if (this.slamCd <= 0) { this.slamCd = 3; for (let i = -2; i <= 2; i++) fireWeapon(W, this, 'N', this.cx, this.cy - 4, -Math.PI / 2 + i * 0.35, 1.2, true); }
        break;
    }
  }

  landSlam() {
    const W = this.world;
    this.slamming = false; this.slamCd = 1.2;
    sfx('slam'); W.shakeCam(5);
    W.explode(this.cx, this.y + this.h - 4, 46, { dmg: 4 * this.def.dmgMul, fromPlayer: true, noSound: true, ring: true });
  }

  shoot() {
    const W = this.world;
    const wid = this.ps.weapon;
    const pose = this.crouch ? 'crouch' : 'stand';
    let [mx, my] = muzzle(pose, this.aim, this.ps.char === 'anvil' ? 1 : 0);
    if (ART[`hero_${this.ps.char}_idle`]) {
      const m = this.crouch ? [16, -13] : ART_MUZZLE[this.aim];
      mx = m[0]; my = m[1] + (this.crouch ? this.hCrouch - this.h : 0);
    }
    const fx = this.cx + mx * this.face, fy = this.y + this.h + my;
    const angles = [0, -Math.PI / 4, -Math.PI / 2, Math.PI / 4, Math.PI / 2];
    let a = angles[this.aim];
    if (this.face < 0) a = Math.PI - a;
    fireWeapon(W, this, wid, fx, fy, a, this.def.dmgMul, this.ps.char === 'toasty');
    const rate = WEAPONS[wid].rate * this.def.fireMul * (this.speedT > 0 ? 0.8 : 1);
    this.fireCd = rate; this.shootAnim = 0.12;
    W.muzzle.push({ x: fx, y: fy, t: 0.05 });
    W.stats.weaponsUsed.add(wid);
  }

  hurt(dmg = 1, hazard = false) {
    if (!this.alive || this.inv > 0 || this.dashT > 0) return false;
    if (this.shield > 0) { this.inv = 0.3; sfx('clank'); return false; }
    this.hp -= dmg; this.inv = hazard ? 1.2 : 1.6; this.hurtT = 0.3;
    this.vy = -160; this.vx = -this.face * 80;
    this.world.stats.damaged = true;
    this.world.shakeCam(3);
    sfx('hurt');
    if (this.hp <= 0) this.die(false);
    return true;
  }

  die(pit) {
    if (this.state !== 'alive') return;
    this.state = 'dead'; this.deadT = 0; this.hp = 0;
    this.slamming = false; this.dashT = 0;
    this.vy = pit ? 0 : -200; this.vx = -this.face * 60;
    if (this.crouch) { this.y -= this.hStand - this.hCrouch; this.h = this.hStand; this.crouch = false; }
    sfx('die');
    this.world.stats.livesLost++;
    this.world.onPlayerDied(this);
  }

  afterDeath() {
    this.ps.lives--;
    this.ps.weapon = 'N';
    if (this.ps.lives <= 0) { this.state = 'out'; this.world.checkGameOver(); return; }
    const [x, y] = this.world.respawnPoint(this);
    this.state = 'alive'; this.hp = this.def.hp; this.inv = 2.5; this.spawnAt(x, y);
    this.slamming = false; this.dashT = 0;
  }

  draw() {
    if (this.state === 'out') return;
    const P = this.def.pal;
    let pose = 'stand', frame = 0;
    if (this.state === 'dead') { pose = 'dead'; frame = this.onGround && this.deadT > 0.3 ? 1 : 0; }
    else if (this.hurtT > 0) pose = 'hurt';
    else if (this.crouch) pose = 'crouch';
    else if (!this.onGround) pose = 'jump';
    else if (Math.abs(this.vx) > 10) { pose = 'run'; frame = Math.floor(this.runT) % 6; }
    else { pose = 'stand'; frame = Math.floor(this.world.t * 2) % 2; }
    if (this.state === 'alive' && this.inv > 0 && this.shield <= 0 && Math.floor(this.inv * 20) % 2) return;
    if (this.drawIllustrated()) { this.drawExtras(); return; }
    const img = rigSprite(`pl_${this.ps.char}_${this.ps.weapon}`, {
      pal: P, style: STYLE[this.ps.char], pose, frame, aim: pose === 'crouch' ? 0 : this.aim,
      bulk: this.ps.char === 'anvil' ? 1 : 0, gun: { body: '#3a3a44', tip: GUN[this.ps.weapon] },
    });
    const flash = this.state === 'alive' && this.hurtT > 0.15;
    drawSprite(img, this.cx, this.y + this.h + 1, this.face < 0, flash, 1.2);
    this.drawExtras();
  }

  // AI-illustrated hero frames (assets/img/hero_<char>_<frame>.webp)
  // grounded frame: run cycles exist for forward, straight-up and diagonal-up aims
  groundFrame(base) {
    const moving = Math.abs(this.vx) > 10;
    const step = Math.floor(this.runT / 1.5) % 4;
    if (this.aim !== 1 && this.aim !== 2) return moving ? RUN_SEQ[step] : 'idle';
    const still = this.aim === 2 ? 'up' : 'diagup';
    const run = (this.aim === 2 ? 'uprun' : 'diagrun') + AIM_RUN_SEQ[step];
    return moving && ART[base + run] ? run : still;
  }

  drawIllustrated() {
    const base = `hero_${this.ps.char}_`;
    if (!ART[`${base}idle`]) return false;
    let f = 'idle', h = 38;
    if (this.state === 'dead') { f = this.onGround && this.deadT > 0.3 ? 'dead' : 'hurt'; h = f === 'dead' ? 20 : 36; }
    else if (this.hurtT > 0) f = 'hurt';
    else if (this.crouch) { f = 'crouch'; h = 28; }
    else if (this.onGround) f = this.groundFrame(base);
    else f = ({ 1: 'diagup', 2: 'up', 3: 'diagdown', 4: 'diagdown' })[this.aim] || 'jump';
    // the raised gun adds height to these frames; diagonal ones barely clear the head, up clears it a lot
    if (f.startsWith('up')) h = 42;
    else if (f.startsWith('diag') && f !== 'diagdown') h = 36;
    const bob = f === 'idle' ? Math.sin(this.world.t * 3) * 0.4 : 0;
    const flash = this.state === 'alive' && this.hurtT > 0.15;
    return drawArt(base + f, this.cx - this.face * (f === 'dead' ? 0 : 1), this.y + this.h + 1 + bob, h, this.face < 0, flash);
  }

  drawExtras() {
    if (this.shield > 0 && this.state === 'alive') {
      const r = 21 + Math.sin(this.world.t * 10);
      ctx.strokeStyle = this.shield < 2 && Math.floor(this.shield * 8) % 2 ? '#ffffff' : '#7ab8ff';
      ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(this.cx, this.y + this.h - 18, r, 0, 7); ctx.stroke();
    }
    if (this.speedT > 0 && Math.abs(this.vx) > 20 && Math.floor(this.world.t * 30) % 3 === 0) {
      this.world.particles.push(new Particle(this.cx - this.face * 6, this.cy + (Math.random() - 0.5) * 14, -this.face * 20, 0, 0.2, '#4aff8a', 2, 0, 'shrink'));
    }
    // player tag in coop
    if (this.world.coop && this.state === 'alive') rect(this.cx - 2, this.y - 22, 4, 3, this.idx === 0 ? '#ffd23f' : '#47f0ff');
  }
}
