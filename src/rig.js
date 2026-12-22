// Parametric pixel-art humanoid rig shared by player characters and humanoid enemies.
// Sprites are 24x28 (plus 1px auto outline), facing right, feet at y=27, center x=11.
import { sprite } from './gfx.js';

export const RIG_W = 24, RIG_H = 28;
const AIM = [[1, 0], [0.72, -0.72], [0, -1], [0.72, 0.72], [0, 1]];

function p(g, x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }

function shoulder(pose, bob) {
  if (pose === 'crouch') return [13, 20];
  return [13, 13 + bob];
}

// Muzzle offset relative to (feet center x, feet y) when facing right.
export function muzzle(pose, aim, bulk = 0) {
  const [sx, sy] = shoulder(pose, 0);
  const [dx, dy] = AIM[aim];
  const len = 11 + bulk;
  return [sx - 11 + dx * len, sy - 27 + dy * len];
}

function drawHead(g, s, P, hx, hy, frame) {
  if (s === 'toaster') return;
  const bulk = s === 'bandana' ? 1 : 0;
  p(g, hx, hy, 7 + bulk, 7, P.skin);
  p(g, hx + 5 + bulk, hy + 3, 1, 1, '#1a1020'); // eye
  if (s === 'spiky') {
    p(g, hx - 1, hy - 2, 9, 3, P.hair);
    p(g, hx, hy - 3, 2, 1, P.hair); p(g, hx + 3, hy - 4, 2, 2, P.hair); p(g, hx + 6, hy - 3, 2, 1, P.hair);
    p(g, hx - 2, hy, 2, 3, P.hair); p(g, hx - 1, hy - 1, 3, 1, P.hair2);
    p(g, hx, hy + 2, 8, 2, P.boot); p(g, hx + 4, hy + 2, 3, 2, P.visor);
  } else if (s === 'bandana') {
    p(g, hx - 1, hy - 1, 10, 3, P.acc); p(g, hx - 3, hy + 1, 3, 2, P.acc); p(g, hx - 4, hy + 2 + (frame % 2), 2, 2, P.acc);
    p(g, hx, hy + 5, 8, 3, P.hair); p(g, hx + 5, hy + 5, 2, 1, P.skin);
    p(g, hx + 6, hy + 3, 1, 1, '#1a1020');
  } else if (s === 'hood') {
    p(g, hx - 1, hy - 2, 9, 9, P.hair); p(g, hx - 2, hy, 2, 7, P.hair2);
    p(g, hx + 2, hy + 2, 6, 3, P.skin); p(g, hx + 3, hy + 3, 5, 1, P.visor);
    p(g, hx + 1, hy + 5, 7, 2, P.suit2);
  } else if (s === 'grunt') {
    p(g, hx - 1, hy - 1, 9, 3, P.hair); p(g, hx + 4, hy + 2, 4, 2, P.visor);
    p(g, hx + 1, hy - 3, 2, 2, P.acc); p(g, hx - 1, hy + 3, 2, 2, P.acc);
  } else if (s === 'heavy') {
    p(g, hx - 1, hy - 1, 9, 5, P.hair); p(g, hx + 2, hy + 2, 6, 2, P.visor); p(g, hx + 4, hy - 3, 2, 2, P.acc);
  }
}

function drawGun(g, sx, sy, aim, P, gun, bulk) {
  const [dx, dy] = AIM[aim];
  for (let i = 0; i <= 4; i++) p(g, Math.round(sx + dx * i) - 1, Math.round(sy + dy * i) - 1, 3, 3, P.suit2);
  p(g, Math.round(sx + dx * 4) - 1, Math.round(sy + dy * 4) - 1, 3, 3, P.skin);
  for (let i = 3; i <= 10 + bulk; i++) p(g, Math.round(sx + dx * i) - 1, Math.round(sy + dy * i) - 1, 2 + (i < 7 ? bulk : 0), 2 + (i < 7 ? bulk : 0), i > 8 ? gun.tip : gun.body);
}

function toasterBody(g, P, bx, by, frame) {
  p(g, bx, by, 12, 12, P.suit); p(g, bx, by, 12, 1, '#f4f6fa'); p(g, bx, by + 11, 12, 1, P.suit2);
  p(g, bx + 2, by + 1, 3, 1, '#222'); p(g, bx + 7, by + 1, 3, 1, '#222');
  p(g, bx + 2, by - 3 - (frame % 2), 3, 4, P.hair); p(g, bx + 7, by - 2, 3, 3, P.hair); p(g, bx + 2, by - 3 - (frame % 2), 3, 1, P.hair2);
  p(g, bx + 5, by + 3, 6, 4, '#1a2a1a'); p(g, bx + 6, by + 4, 1, 2, P.visor); p(g, bx + 9, by + 4, 1, 2, P.visor);
  p(g, bx + 6, by + 8, 4, 1, P.acc); p(g, bx - 1, by + 5, 1, 3, '#555');
}

// opts: { pal, style, pose, frame, aim, bulk, gun:{body,tip} }
export function rigSprite(key, o) {
  const { pal: P, style, pose, frame = 0, aim = 0, bulk = 0 } = o;
  const gun = o.gun || { body: '#3a3a44', tip: '#8a8a99' };
  return sprite(`${key}|${pose}|${frame}|${aim}`, RIG_W, RIG_H, g => {
    if (pose === 'dead') {
      if (frame === 0) { // knocked back
        p(g, 6, 12, 9, 8, P.suit); p(g, 4, 20, 3, 6, P.suit2); p(g, 13, 20, 3, 5, P.suit2);
        drawHead(g, style, P, 6, 5, 0); p(g, 2, 10, 3, 3, P.skin); p(g, 16, 9, 3, 3, P.skin);
        if (style === 'toaster') toasterBody(g, P, 5, 9, 0);
      } else {
        p(g, 6, 22, 10, 5, P.suit); p(g, 16, 23, 7, 4, P.suit2); p(g, 21, 22, 2, 5, P.boot);
        if (style === 'toaster') { p(g, 4, 18, 14, 9, P.suit); p(g, 6, 15, 3, 3, P.hair); p(g, 18, 21, 4, 2, '#555'); }
        else { p(g, 0, 21, 6, 6, P.skin); if (style !== 'grunt') p(g, 0, 20, 6, 2, P.hair); else p(g, 0, 20, 6, 2, P.acc); p(g, 4, 23, 1, 1, '#1a1020'); }
      }
      return;
    }
    let bob = 0;
    // legs
    if (pose === 'crouch') {
      p(g, 7, 23, 9, 3, P.suit2); p(g, 14, 24, 4, 3, P.boot); p(g, 5, 25, 4, 2, P.boot);
    } else if (pose === 'jump') {
      p(g, 7, 19, 3, 4, P.suit2); p(g, 12, 19, 3, 3, P.suit2);
      p(g, 6, 23, 4, 2, P.boot); p(g, 13, 22, 4, 2, P.boot);
    } else {
      let fdx = 0, bdx = 0, fl = 0, bl = 0;
      if (pose === 'run') {
        const ph = frame / 6 * Math.PI * 2;
        fdx = Math.round(Math.sin(ph) * 3); bdx = -fdx;
        fl = Math.max(0, Math.round(Math.cos(ph) * 2)); bl = Math.max(0, Math.round(-Math.cos(ph) * 2));
        bob = frame % 3 === 1 ? -1 : 0;
      } else if (pose === 'idle') bob = frame % 2 ? 0 : 0;
      p(g, 8 + bdx, 19, 3, 6 - bl, P.suit2); p(g, 7 + bdx, 25 - bl, 4, 2, P.boot);
      p(g, 12 + fdx, 19, 3, 6 - fl, P.suit2); p(g, 12 + fdx, 25 - fl, 4, 2, P.boot);
    }
    const cy = pose === 'crouch' ? 8 : 0;
    const hurt = pose === 'hurt';
    if (style === 'toaster') {
      toasterBody(g, P, 5 + (hurt ? -1 : 0), 8 + cy + bob, frame);
    } else {
      // torso
      const tx = 7 - bulk, tw = 9 + bulk * 2, ty = 11 + cy + bob;
      p(g, tx, ty, tw, 8, P.suit); p(g, tx, ty, tw, 1, P.suit2); p(g, tx + 1, ty + 1, 2, 4, '#ffffff22');
      p(g, tx, ty + 6, tw, 1, P.boot); p(g, tx + tw / 2 - 1, ty + 6, 2, 1, P.acc);
      if (style === 'spiky' || style === 'hood') { // scarf
        const sw = frame % 2;
        p(g, tx - 3, ty + 1 + sw, 4, 2, P.acc); p(g, tx - 5, ty + 2 - sw, 2, 2, P.acc);
      }
      if (style === 'heavy' || style === 'bandana') { p(g, tx - 1, ty, 3, 3, P.suit2); p(g, tx + tw - 2, ty, 3, 3, P.suit2); }
      drawHead(g, style, P, 8 - (hurt ? 2 : 0), 4 + cy + bob + (hurt ? 1 : 0), frame);
    }
    // arm + gun
    const [sx, sy] = shoulder(pose, bob);
    if (hurt) { p(g, 15, 6, 3, 6, P.suit2); p(g, 15, 4, 3, 2, P.skin); }
    else drawGun(g, sx, sy, aim, P, gun, bulk);
  });
}
