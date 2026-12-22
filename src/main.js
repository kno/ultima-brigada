// Entry point: game loop, scene manager, game session (lives, score, progression, achievements).
import { W, H, fitCanvas, beginFrame, rect, text, panel } from './gfx.js';
import { initAudio, playSong, song, stopMusic, toggleMute, sfx, loadSamples, loadMusic } from './audio.js';
import { input, updateInput, setupTouch, consumeKey } from './input.js';
import { unlock } from './storage.js';
import { CHARS, STORY_INTRO, STORY_END } from './data.js';
import { World } from './world.js';
import { loadArt, loading } from './assets.js';
import './enemies.js';
import './bosses.js';
import { scenes } from './scenes.js';

const LEVEL_SONGS = ['l1', 'l2', 'l3', 'l4', 'l5', 'l6', 'l7', 'l8', 'l9', 'l10'];

export const app = {
  scene: null, sceneName: '', session: null, world: null, toasts: [], time: 0,

  go(name, data = {}) {
    const s = scenes[name] || (name === 'play' ? playScene : null);
    if (!s) { console.error('Unknown scene', name); return; }
    this.sceneName = name; this.scene = s;
    s.enter?.(data);
  },

  newGame({ chars, coop }) {
    input.coop = !!coop;
    this.session = {
      coop: !!coop, score: 0, levelIdx: 0, continues: 0, cleanStreak: 0, bossesBeaten: 0, afterBonus: null,
      players: chars.map(c => ({ char: c, lives: 3, weapon: 'N' })),
      usedWeapons: new Set(),
      event: (name, data) => this.onEvent(name, data),
    };
    this.go('story', { pages: STORY_INTRO, next: () => this.go('briefing', { idx: 0 }) });
  },

  startLevel(idx) {
    this.session.levelIdx = idx;
    this.world = new World(idx, this.session);
    playSong(song(idx === 'bonus' ? 'bonus' : LEVEL_SONGS[idx]));
    this.go('play');
  },

  // after the level-clear tally
  nextLevel() {
    const s = this.session;
    if (s.levelIdx === 'bonus') { this.go('briefing', { idx: s.afterBonus }); return; }
    if (s.levelIdx >= 9) {
      this.achieve('win');
      this.go('story', { pages: STORY_END, next: () => this.go('victory') });
      return;
    }
    if (this.world && this.world.warpTaken) { s.afterBonus = s.levelIdx + 1; this.go('briefing', { idx: 'bonus' }); return; }
    this.go('briefing', { idx: s.levelIdx + 1 });
  },

  continueGame() {
    const s = this.session;
    s.score = 0; s.continues++;
    for (const p of s.players) { p.lives = 3; p.weapon = 'N'; }
    const idx = s.levelIdx === 'bonus' ? s.afterBonus : s.levelIdx;
    this.go('briefing', { idx });
  },

  quitToTitle() { this.world = null; this.session = null; input.coop = false; this.go('title'); },

  toast(title, desc) { this.toasts.push({ title, desc, t: 3.5 }); },
  achieve(id) { const a = unlock(id); if (a) { this.toast(a.name, a.desc); sfx('achieve'); } },

  onEvent(name, data) {
    const s = this.session;
    if (!s) return;
    switch (name) {
      case 'kill':
        this.achieve('first');
        if (data && data.combo >= 15) this.achieve('combo');
        break;
      case 'weapon':
        s.usedWeapons.add(data);
        if (s.usedWeapons.size >= 4) this.achieve('arsenal'); // N is always used, + 4 pickups = all five
        break;
      case 'secret': this.achieve('secret'); break;
      case 'vault': this.achieve('vault'); break;
      case 'block':
        s.blocks = (s.blocks || 0) + 1;
        if (s.blocks >= 40) this.achieve('demolish');
        break;
    }
  },

  // called by the play scene when the world reports completion
  levelDone() {
    const s = this.session, w = this.world, st = w.stats;
    if (typeof s.levelIdx === 'number') {
      if (!st.damaged) this.achieve('untouched');
      if (s.levelIdx === 0 && st.time < 100) this.achieve('speedrun');
      if (s.coop) this.achieve('coop');
      s.bossesBeaten++;
      if (s.bossesBeaten >= 1) this.achieve('boss1');
      if (s.bossesBeaten >= 5) this.achieve('boss5');
      s.cleanStreak = st.livesLost === 0 ? s.cleanStreak + 1 : 0;
      if (s.cleanStreak >= 3) this.achieve('nodeath');
    }
    // revive players that ran out of lives in coop when the partner clears the level
    for (const p of s.players) if (p.lives <= 0) { p.lives = 1; p.weapon = 'N'; }
    this.go('levelclear', { stats: { ...st, weaponsUsed: [...st.weaponsUsed] } });
  },
};

// ---------------- Play scene ----------------
const playScene = {
  enter() { this.exitT = 0; },
  update(dt) {
    const w = app.world;
    if (!w) return;
    if (input.players[0].pressed.pause || input.players[1].pressed.pause) { app.go('pause'); return; }
    w.update(dt);
    if (w.warpRequested) {
      w.warpRequested = false; w.warpTaken = true;
      app.session.afterBonus = app.session.levelIdx + 1;
      // the bonus starts right after this level is cleared (see nextLevel); notify the player
      w.addText('¡PORTAL ACTIVADO! TRAS EL JEFE...', w.players[0]?.cx || w.cam.x + 190, (w.players[0]?.y || 100) - 20, '#ffd84a');
    }
    if (w.gameOver) {
      this.exitT += dt;
      if (this.exitT > 1.2) { stopMusic(); app.go('gameover'); }
    } else if (w.complete && w.completeT > 3) app.levelDone();
  },
  draw() { app.world?.draw(); },
};

// ---------------- Boot & loop ----------------
const boot = {
  enter() { this.t = 0; },
  update(dt) {
    this.t += dt;
    if (!loading.ready) return;
    if (input.anyPressed || input.menu.pressed.confirm) { input.anyPressed = false; initAudio(); app.go('title'); }
  },
  draw() {
    rect(0, 0, W, H, '#2b1e40');
    text('ÚLTIMA BRIGADA', W / 2, 74, '#ffe08a', 'c', 3.2);
    if (!loading.ready) {
      const k = loading.total ? loading.done / loading.total : 0;
      panel(W / 2 - 80, 140, 160, 10, 'rgba(20,28,56,0.9)', '#f2c14e', 5);
      panel(W / 2 - 78, 142, Math.max(6, 156 * k), 6, '#ffd84a', null, 3);
      text('CARGANDO ARTE...', W / 2, 126, '#ffffff', 'c');
    } else if (Math.floor(this.t * 2) % 2) text('PULSA CUALQUIER TECLA', W / 2, 140, '#fff', 'c', 1.2);
    text('(ACTIVA EL SONIDO)', W / 2, 158, '#b8a8d8', 'c');
  },
};
scenes.boot = boot;

function drawToasts(dt) {
  const t = app.toasts[0];
  if (!t) return;
  t.t -= dt;
  const k = Math.min(1, (3.5 - t.t) * 4, t.t * 4);
  // compact card sliding in from the bottom-right corner, clear of the HUD and boss bar
  const w = 168, x = Math.round(W - 6 - (w + 10) * Math.max(0, k) + 10), y = H - 62;
  panel(x, y, w, 24, 'rgba(20,28,56,0.92)', '#f2c14e', 7);
  text('★ ' + t.title, x + w / 2, y + 3, '#ffd84a', 'c', 0.9);
  text(t.desc, x + w / 2, y + 13, '#ffffff', 'c', 0.7);
  if (t.t <= 0) app.toasts.shift();
}

let last = performance.now(), acc = 0;
const STEP = 1 / 60;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now; acc += dt;
  let steps = 0;
  while (acc >= STEP && steps < 4) {
    updateInput();
    if (consumeKey('KeyM')) toggleMute();
    if (input.anyPressed) initAudio();
    app.time += STEP;
    app.scene?.update(STEP);
    acc -= STEP; steps++;
  }
  if (steps === 4) acc = 0;
  beginFrame();
  app.scene?.draw();
  drawToasts(dt);
  requestAnimationFrame(frame);
}

async function start() {
  fitCanvas();
  const artReady = loadArt();
  loadSamples();
  loadMusic();
  const q0 = new URLSearchParams(location.search);
  if (q0.has('level')) await artReady;
  addEventListener('resize', fitCanvas);
  setupTouch(() => initAudio());
  addEventListener('pointerdown', () => initAudio());
  // Debug/quick-start: ?level=3&char=shade&coop=1 jumps straight into a level.
  const q = new URLSearchParams(location.search);
  if (q.has('level')) {
    const chars = (q.get('char') || 'bolt').split(',').filter(c => CHARS[c]);
    input.coop = chars.length > 1;
    app.session = {
      coop: chars.length > 1, score: 0, levelIdx: 0, continues: 0, cleanStreak: 0, bossesBeaten: 0, afterBonus: null,
      players: chars.map(c => ({ char: c, lives: 3, weapon: q.get('weapon') || 'N' })), usedWeapons: new Set(),
      event: (n, d) => app.onEvent(n, d),
    };
    const lv = q.get('level');
    app.startLevel(lv === 'bonus' ? 'bonus' : Math.max(0, Math.min(9, parseInt(lv, 10) - 1)));
    if (q.has('boss')) { const w = app.world; for (const p of w.players) p.spawnAt(w.lvl.arenaX - 40, w.lvl.startY); w.cam.x = w.lvl.arenaX - 200; w.spawnIdx = w.spawns.length; }
    if (q.has('god')) for (const p of app.world.players) p.shield = 1e9;
  } else app.go('boot');
  requestAnimationFrame(t => { last = t; requestAnimationFrame(frame); });
}
start();
window.__app = app; // handy for automated tests
