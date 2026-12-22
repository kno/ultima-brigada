// Cartoon humanoid rig shared by heroes and humanoid enemies.
// Sprites are 24x28 world units, facing right, feet at y=27, center x=12.
import { sprite, shade, rr, ell, circ, cap, poly, ball } from './gfx.js';

export const RIG_W = 24, RIG_H = 28;
const AIM = [[1, 0], [0.72, -0.72], [0, -1], [0.72, 0.72], [0, 1]];

function shoulder(pose, bob) {
  if (pose === 'crouch') return [14, 20];
  return [14.5, 14.5 + bob];
}
// Muzzle offset relative to (feet center x, feet y) when facing right.
export function muzzle(pose, aim, bulk = 0) {
  const [sx, sy] = shoulder(pose, 0);
  const [dx, dy] = AIM[aim];
  const len = 13 + bulk;
  return [sx - 12 + dx * len, sy - 27 + dy * len];
}

function eyes(g, hx, hy, mood) {
  if (mood === 'x') {
    for (const ex of [hx + 2.6, hx + 5]) { cap(g, ex - 1, hy - 1, ex + 1, hy + 1, 0.45, '#3b2b4f'); cap(g, ex - 1, hy + 1, ex + 1, hy - 1, 0.45, '#3b2b4f'); }
    return;
  }
  ell(g, hx + 2.4, hy, 1.7, 2.2, '#ffffff'); ell(g, hx + 5, hy + 0.1, 1.3, 2, '#ffffff');
  ell(g, hx + 2.9, hy + 0.3, 0.9, 1.3, '#2b2140'); ell(g, hx + 5.4, hy + 0.4, 0.75, 1.2, '#2b2140');
  circ(g, hx + 2.6, hy - 0.4, 0.35, '#ffffff');
  if (mood !== 'grim') ell(g, hx + 1.5, hy + 2.6, 1.1, 0.6, '#ff9db0');
}

function drawHead(g, s, P, cx, cy, frame, mood) {
  if (s === 'toaster') return;
  const r = s === 'bandana' ? 6.4 : 6;
  if (s === 'hood') {
    ball(g, cx - 0.5, cy - 0.3, r + 1.6, P.hair);
    ell(g, cx + 2, cy + 0.5, 4.6, 4.4, P.skin);
    rr(g, cx - 1, cy - 1.6, 8, 2.6, 1.3, P.visor);
    circ(g, cx + 4.3, cy - 0.3, 0.6, '#ffffff');
    rr(g, cx - 1, cy + 2, 7.5, 3, 1.5, P.suit2);
    poly(g, [cx - 6, cy - 2, cx - 9.5, cy + 4 + frame % 2, cx - 5, cy + 3], P.hair2);
    return;
  }
  if (s === 'spiky') {
    poly(g, [cx - 7, cy + 1, cx - 9, cy - 4, cx - 5, cy - 5, cx - 6, cy - 9, cx - 1, cy - 7, cx + 1, cy - 10, cx + 3, cy - 6.5, cx + 7, cy - 7, cx + 5, cy - 3], P.hair);
  }
  ball(g, cx, cy, r, P.skin);
  if (s === 'spiky') {
    ell(g, cx - 1.5, cy - 4.4, 6, 2.8, P.hair);
    poly(g, [cx - 6.5, cy - 2, cx - 4, cy - 6, cx - 1, cy - 4.5], P.hair2);
    rr(g, cx - 5.5, cy - 5, 11, 1.6, 0.8, P.boot);
    circ(g, cx + 2.4, cy - 4.6, 1.6, P.visor); circ(g, cx + 5, cy - 4.4, 1.3, P.visor);
    eyes(g, cx, cy + 0.2, mood);
    if (mood !== 'x') cap(g, cx + 2.5, cy + 3.5, cx + 4.5, cy + 3.2, 0.4, '#b0506a');
  } else if (s === 'bandana') {
    ell(g, cx + 0.5, cy + 3.6, 5.8, 3.2, P.hair);
    rr(g, cx - 6.4, cy - 5.2, 12.8, 3.4, 1.7, P.acc);
    poly(g, [cx - 6, cy - 4, cx - 10, cy - 2 + (frame % 2), cx - 9.5, cy + 1, cx - 6, cy - 2], P.acc);
    eyes(g, cx + 0.5, cy - 0.3, mood === 'x' ? 'x' : 'grim');
    cap(g, cx + 2, cy - 2.4, cx + 6, cy - 2.6, 0.45, P.hair2);
  } else if (s === 'grunt') {
    ell(g, cx - 0.5, cy - 2.5, 6.8, 5, P.hair);
    rr(g, cx - 1, cy - 1.4, 8, 3, 1.5, P.visor);
    circ(g, cx + 4.6, cy - 0.6, 0.7, '#ffffff');
    ell(g, cx - 3, cy - 7.4, 1.4, 2.2, '#8fd694', -0.5); ell(g, cx - 0.5, cy - 8, 1.1, 1.9, '#a8e6a0', 0.4);
    circ(g, cx - 4.5, cy - 2.5, 1, P.acc);
  } else if (s === 'heavy') {
    ell(g, cx - 0.5, cy - 2, 7, 5.6, P.hair);
    ball(g, cx + 2.5, cy + 2, 3.2, shade(P.hair, -0.2));
    ell(g, cx + 3.2, cy - 0.4, 2.6, 1.6, P.visor);
    circ(g, cx - 2, cy - 7, 1.2, P.acc);
  }
}

function drawGun(g, sx, sy, aim, P, gun, bulk) {
  const [dx, dy] = AIM[aim];
  const hx = sx + dx * 5, hy = sy + dy * 5;
  cap(g, sx, sy, hx, hy, 1.8 + bulk * 0.4, P.suit);
  circ(g, hx, hy, 1.8, P.skin);
  const gx = hx + dx * 8.5, gy = hy + dy * 8.5;
  cap(g, hx - dx * 1.5, hy - dy * 1.5, gx, gy, 1.9 + bulk * 0.5, gun.body);
  cap(g, hx + dx * 2, hy + dy * 2, gx - dx * 1, gy - dy * 1, 0.7, shade(gun.body, 0.35));
  circ(g, gx, gy, 1.6 + bulk * 0.3, gun.tip);
}

function toasterBody(g, P, bx, by, frame) {
  rr(g, bx + 3, by - 4 - (frame % 2), 4, 6, 2, P.hair); rr(g, bx + 9, by - 3, 4, 5, 2, P.hair);
  rr(g, bx + 3, by - 4 - (frame % 2), 4, 1.5, 0.8, P.hair2); rr(g, bx + 9, by - 3, 4, 1.5, 0.8, P.hair2);
  rr(g, bx, by, 16, 14, 4, shade(P.suit, -0.2));
  rr(g, bx, by, 16, 12.5, 4, P.suit);
  rr(g, bx + 2, by + 1, 8, 2, 1, shade(P.suit, 0.5));
  rr(g, bx + 6, by + 4, 8.5, 6, 2, '#2c3a3a');
  rr(g, bx + 7.5, by + 5.5, 1.6, 2.6, 0.8, P.visor); rr(g, bx + 11.4, by + 5.5, 1.6, 2.6, 0.8, P.visor);
  cap(g, bx + 8, by + 9, bx + 12, by + 9, 0.4, P.visor);
  rr(g, bx - 1.5, by + 6, 2, 4, 1, '#8a90a0');
}

// opts: { pal, style, pose, frame, aim, bulk, gun:{body,tip} }
export function rigSprite(key, o) {
  const { pal: P, style, pose, frame = 0, aim = 0, bulk = 0 } = o;
  const gun = o.gun || { body: '#5a5670', tip: '#b8b4d0' };
  return sprite(`${key}|${pose}|${frame}|${aim}`, RIG_W, RIG_H, g => {
    if (pose === 'dead') {
      if (frame === 0) {
        cap(g, 10, 20, 6, 25, 1.8, P.suit2); cap(g, 14, 20, 17, 25, 1.8, P.suit2);
        rr(g, 7, 12, 10, 9, 3.5, P.suit);
        cap(g, 8, 14, 3, 10, 1.6, P.suit); cap(g, 16, 14, 20, 9, 1.6, P.suit);
        if (style === 'toaster') toasterBody(g, P, 4, 9, 0);
        else drawHead(g, style, P, 11, 7, 0, 'x');
      } else {
        cap(g, 15, 24.5, 22, 25.5, 1.8, P.suit2); ell(g, 22.5, 25, 2, 1.6, P.boot);
        rr(g, 7, 21, 10, 6, 3, P.suit);
        if (style === 'toaster') { rr(g, 2, 17, 16, 10, 4, P.suit); rr(g, 4, 14, 4, 4, 2, P.hair); }
        else { ball(g, 4.5, 22.5, 4.3, P.skin); eyes(g, 2.5, 22, 'x'); if (style === 'hood' || style === 'grunt' || style === 'heavy') ell(g, 3.5, 20, 4.4, 2.6, P.hair); else if (style === 'spiky') ell(g, 3, 19.5, 4, 2.2, P.hair); else rr(g, 0.5, 19, 8, 2.2, 1, P.acc); }
      }
      return;
    }
    let bob = 0;
    const hurt = pose === 'hurt';
    // back arm (only visible when not aiming hard up/down)
    // legs
    if (pose === 'crouch') {
      cap(g, 11, 24, 7.5, 26, 2, P.suit2); cap(g, 13, 24, 16.5, 26, 2, P.suit2);
      ell(g, 7, 26, 3, 1.8, P.boot); ell(g, 17.5, 26, 3, 1.8, P.boot);
    } else if (pose === 'jump') {
      cap(g, 11, 19, 8.5, 23.5, 1.8, P.suit2); cap(g, 13.5, 19, 16, 22.5, 1.8, P.suit2);
      ell(g, 8, 24, 2.8, 1.8, P.boot); ell(g, 16.8, 23, 2.8, 1.8, P.boot);
    } else {
      let fx = 13.5, bx = 10.5, fl = 0, bl = 0;
      if (pose === 'run') {
        const ph = frame / 6 * Math.PI * 2;
        fx += Math.sin(ph) * 4; bx -= Math.sin(ph) * 4;
        fl = Math.max(0, Math.cos(ph)) * 2.4; bl = Math.max(0, -Math.cos(ph)) * 2.4;
        bob = frame % 3 === 1 ? -1 : 0;
      } else if (pose === 'stand') bob = frame % 2 ? 0.5 : 0;
      cap(g, 11, 19, bx, 25.5 - bl, 1.8, shade(P.suit2, -0.1)); ell(g, bx + 0.6, 26 - bl, 2.9, 1.7, shade(P.boot, -0.1));
      cap(g, 13, 19, fx, 25.5 - fl, 1.8, P.suit2); ell(g, fx + 0.8, 26 - fl, 2.9, 1.7, P.boot);
    }
    const cy = pose === 'crouch' ? 7 : 0;
    if (style === 'toaster') {
      toasterBody(g, P, 4 + (hurt ? -1 : 0), 8 + cy + bob, frame);
    } else {
      const tx = 7 - bulk, tw = 10 + bulk * 2, ty = 12 + cy + bob;
      if (style === 'spiky' || style === 'hood') {
        const sw = Math.sin((frame + (pose === 'run' ? 1 : 0)) * 1.3) * 1.5;
        cap(g, tx + 2, ty + 1.5, tx - 4, ty + 3 + sw, 1.4, P.acc); cap(g, tx - 4, ty + 3 + sw, tx - 7, ty + 1.5 - sw, 1.1, P.acc);
      }
      rr(g, tx, ty, tw, 9, 3.5, shade(P.suit, -0.18));
      rr(g, tx, ty, tw, 7.8, 3.5, P.suit);
      rr(g, tx + 1.5, ty + 1, tw * 0.4, 2, 1, shade(P.suit, 0.45));
      rr(g, tx, ty + 6.4, tw, 1.8, 0.9, P.boot); circ(g, tx + tw / 2, ty + 7.3, 1, P.acc);
      if (style === 'bandana' || style === 'heavy') { ball(g, tx + 1, ty + 1.6, 2.6, P.suit2); ball(g, tx + tw - 1, ty + 1.6, 2.6, P.suit2); }
      drawHead(g, style, P, 12.5 - (hurt ? 1.5 : 0), 7 + cy + bob + (hurt ? 1 : 0), frame, hurt ? 'x' : '');
    }
    const [sx, sy] = shoulder(pose, bob);
    if (hurt) { cap(g, 15, 13, 19, 7, 1.7, P.suit); circ(g, 19, 6.5, 1.8, P.skin); }
    else drawGun(g, sx, sy, aim, P, gun, bulk);
  });
}
