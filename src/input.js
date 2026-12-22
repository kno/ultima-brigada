// Unified input: keyboard (1P / 2P layouts), gamepads (standard mapping), touch, Konami code.
const ACTIONS = ['left', 'right', 'up', 'down', 'jump', 'shoot', 'special', 'pause'];

const SOLO = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down',
  KeyZ: 'jump', KeyK: 'jump', Space: 'jump', KeyX: 'shoot', KeyJ: 'shoot', KeyC: 'special', KeyL: 'special',
  Enter: 'pause', Escape: 'pause', KeyP: 'pause',
};
const COOP = [
  { KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down', KeyK: 'jump', KeyJ: 'shoot', KeyL: 'special', Escape: 'pause', KeyP: 'pause' },
  { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', Period: 'jump', Numpad2: 'jump', Comma: 'shoot', Numpad1: 'shoot', Slash: 'special', Minus: 'special', Numpad3: 'special', Enter: 'pause' },
];
const MENU = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down',
  Enter: 'confirm', Space: 'confirm', KeyZ: 'confirm', KeyK: 'confirm', KeyJ: 'confirm',
  Escape: 'back', Backspace: 'back', KeyX: 'back',
};
const KONAMI = ['up', 'up', 'down', 'down', 'left', 'right', 'left', 'right', 'b', 'a'];

const keys = new Set();
const tapped = new Set(); // keys pressed since the last poll (catches taps shorter than a frame)
const mkState = () => ({ held: {}, pressed: {}, prev: {} });

export const input = {
  coop: false,
  players: [mkState(), mkState()],
  menu: { pressed: {}, prev: {}, held: {} },
  touch: {}, // action -> bool
  touchActive: false,
  konami: false,
  anyPressed: false,
  lastDevice: 'keyboard',
  padCount: 0,
};

const seq = [];
function pushSeq(tok) {
  seq.push(tok); if (seq.length > KONAMI.length) seq.shift();
  if (seq.length === KONAMI.length && seq.every((v, i) => v === KONAMI[i])) { input.konami = true; seq.length = 0; }
}
const KONAMI_KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyB: 'b', KeyA: 'a' };

addEventListener('keydown', e => {
  if (e.code === 'Tab') return;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (!e.repeat) { pushSeq(KONAMI_KEYS[e.code] || e.code); input.anyPressed = true; }
  keys.add(e.code); tapped.add(e.code);
  input.lastDevice = 'keyboard';
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

// -------- Touch --------
export function setupTouch(onFirstTouch) {
  const root = document.getElementById('touch');
  const stick = document.getElementById('stick'), knob = document.getElementById('knob');
  let stickId = null;
  const show = () => { if (root.hidden) { root.hidden = false; input.touchActive = true; } };
  addEventListener('touchstart', () => { show(); input.anyPressed = true; onFirstTouch?.(); }, { passive: true });
  const setStick = t => {
    const r = stick.getBoundingClientRect();
    const dx = (t.clientX - (r.left + r.width / 2)) / (r.width / 2);
    const dy = (t.clientY - (r.top + r.height / 2)) / (r.height / 2);
    const m = Math.min(1, Math.hypot(dx, dy)) / (Math.hypot(dx, dy) || 1);
    knob.style.transform = `translate(${dx * m * 40}%, ${dy * m * 40}%) scale(1)`;
    knob.style.transform = `translate(${dx * m * r.width * 0.35}px, ${dy * m * r.height * 0.35}px)`;
    input.touch.left = dx < -0.35; input.touch.right = dx > 0.35;
    input.touch.up = dy < -0.45; input.touch.down = dy > 0.45;
  };
  stick.addEventListener('touchstart', e => { e.preventDefault(); stickId = e.changedTouches[0].identifier; setStick(e.changedTouches[0]); });
  stick.addEventListener('touchmove', e => { e.preventDefault(); for (const t of e.changedTouches) if (t.identifier === stickId) setStick(t); });
  const endStick = e => {
    for (const t of e.changedTouches) if (t.identifier === stickId) {
      stickId = null; knob.style.transform = '';
      input.touch.left = input.touch.right = input.touch.up = input.touch.down = false;
    }
  };
  stick.addEventListener('touchend', endStick); stick.addEventListener('touchcancel', endStick);
  for (const b of root.querySelectorAll('[data-b]')) {
    const a = b.dataset.b;
    b.addEventListener('touchstart', e => { e.preventDefault(); input.touch[a] = true; });
    const up = e => { e.preventDefault(); input.touch[a] = false; };
    b.addEventListener('touchend', up); b.addEventListener('touchcancel', up);
  }
}

// -------- Gamepads --------
function readPad(p) {
  const s = {};
  if (!p) return s;
  const b = i => p.buttons[i] && p.buttons[i].pressed;
  const ax = p.axes[0] || 0, ay = p.axes[1] || 0;
  s.left = b(14) || ax < -0.4; s.right = b(15) || ax > 0.4;
  s.up = b(12) || ay < -0.5; s.down = b(13) || ay > 0.5;
  s.jump = b(0); s.shoot = b(2) || b(1) || b(7); s.special = b(3) || b(5) || b(6) || b(4);
  s.pause = b(9);
  s.confirm = b(0) || b(9); s.back = b(1) || b(8);
  return s;
}
let padPrev = [{}, {}, {}, {}];

export function updateInput() {
  const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
  input.padCount = pads.length;
  const padStates = pads.map(readPad);
  // Konami from pad edges
  padStates.forEach((ps, i) => {
    const pv = padPrev[i] || {};
    for (const [k, tok] of [['up', 'up'], ['down', 'down'], ['left', 'left'], ['right', 'right'], ['shoot', 'b'], ['jump', 'a']]) {
      if (ps[k] && !pv[k]) { pushSeq(tok); input.anyPressed = true; input.lastDevice = 'pad'; }
    }
  });
  padPrev = padStates;

  for (let pi = 0; pi < 2; pi++) {
    const P = input.players[pi];
    const map = input.coop ? COOP[pi] : SOLO;
    const cur = {};
    for (const a of ACTIONS) cur[a] = false;
    for (const k of keys) { const a = map[k]; if (a) cur[a] = true; }
    for (const k of tapped) { const a = map[k]; if (a) cur[a] = true; }
    let myPads = [];
    if (!input.coop) myPads = pi === 0 ? padStates : [];
    else if (padStates.length === 1) myPads = pi === 1 ? padStates : [];
    else myPads = padStates[pi] ? [padStates[pi]] : [];
    for (const ps of myPads) for (const a of ACTIONS) if (ps[a]) cur[a] = true;
    if (pi === 0) for (const a of ACTIONS) if (input.touch[a]) cur[a] = true;
    for (const a of ACTIONS) { P.pressed[a] = cur[a] && !P.prev[a]; P.held[a] = cur[a]; }
    P.prev = cur;
  }
  // menu
  const M = input.menu, cur = {};
  for (const k of keys) { const a = MENU[k]; if (a) cur[a] = true; }
  for (const k of tapped) { const a = MENU[k]; if (a) cur[a] = true; }
  tapped.clear();
  for (const ps of padStates) for (const a of ['left', 'right', 'up', 'down', 'confirm', 'back']) if (ps[a]) cur[a] = true;
  for (const a of ['left', 'right', 'up', 'down']) if (input.touch[a]) cur[a] = true;
  if (input.touch.jump || input.touch.shoot) cur.confirm = true;
  if (input.touch.pause) cur.back = true;
  for (const a of ['left', 'right', 'up', 'down', 'confirm', 'back']) { M.pressed[a] = !!cur[a] && !M.prev[a]; M.held[a] = !!cur[a]; }
  M.prev = cur;
}

export function keyDown(code) { return keys.has(code); }
export function consumeKey(code) { const had = keys.has(code); keys.delete(code); return had; }
