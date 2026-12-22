// Menu and story scenes: title, story, character select, how-to, ranking, achievements,
// briefing, pause, level clear, game over, name entry, victory and credits.
import { ctx, W, H, text, wrap, panel, drawArt, ART, dot, heart, drawSprite } from './gfx.js';
import { sfx, playSong, song, toggleMute, toggleMusic, isMuted, isMusicOn, stopMusic } from './audio.js';
import { input } from './input.js';
import { CHARS, CHAR_ORDER, WEAPONS, LEVELS, BONUS_LEVEL, BRIEFINGS } from './data.js';
import { getScores, qualifies, addScore, ACHIEVEMENTS, getAch, getUnlocks, setUnlock } from './storage.js';
import { backgrounds, LEVEL_THEMES } from './level.js';
import { rigSprite } from './rig.js';
import { app } from './main.js';

const M = () => input.menu.pressed;
const GOLD = '#ffd84a', NAVY = 'rgba(20,28,56,0.9)';
const STYLE = { bolt: 'spiky', anvil: 'bandana', shade: 'hood', toasty: 'toaster' };

// ---------- shared helpers ----------
function backdrop(name, t = 0, dim = 0.35) {
  const img = ART[name];
  if (img) {
    const s = Math.max(W / img.width, H / img.height) * 1.06;
    const w = img.width * s, h = img.height * s;
    ctx.drawImage(img, (W - w) / 2 + Math.sin(t * 0.2) * 6, (H - h) / 2, w, h);
  } else {
    const bg = backgrounds('fortress');
    ctx.drawImage(bg.sky, 0, 0, W, H);
  }
  if (dim) { ctx.fillStyle = `rgba(10,14,32,${dim})`; ctx.fillRect(0, 0, W, H); }
}
function heroArt(id, x, y, h, frame = 'idle', flip = false) {
  if (drawArt(`hero_${id}_${frame}`, x, y, h, flip)) return;
  const img = rigSprite('sel_' + id, { pal: CHARS[id].pal, style: STYLE[id], pose: frame === 'idle' ? 'stand' : 'run', frame: 0, aim: 0, bulk: id === 'anvil' ? 1 : 0 });
  drawSprite(img, x, y, flip, false, h / 28);
}
function menu(items, sel, x, y, t, gap = 15) {
  items.forEach((it, i) => {
    const on = i === sel;
    if (on) { panel(x - 70, y + i * gap - 3, 140, 13, 'rgba(242,193,78,0.25)', GOLD, 6); if (Math.floor(t * 3) % 2) text('▶', x - 62, y + i * gap - 1, GOLD); }
    text(it, x, y + i * gap - 1, on ? '#ffffff' : '#c8d0f0', 'c');
  });
}
function nav(sel, n) {
  if (M().up) { sfx('menu'); return (sel + n - 1) % n; }
  if (M().down) { sfx('menu'); return (sel + 1) % n; }
  return sel;
}
function logo(x, y, s = 1) {
  text('ÚLTIMA', x, y, '#ffffff', 'c', 2.2 * s);
  text('BRIGADA', x, y + 20 * s, GOLD, 'c', 3.4 * s);
}

// ---------- scenes ----------
const title = {
  enter() { this.t = 0; this.sel = 0; this.surprise = 0; this.toasts = []; playSong(song('title')); },
  items() { return ['JUGAR', 'COOPERATIVO (2J)', 'INSTRUCCIONES', 'RANKING', 'LOGROS', 'SONIDO: ' + (isMuted() ? 'NO' : 'SÍ'), 'MÚSICA: ' + (isMusicOn() ? 'SÍ' : 'NO'), 'CRÉDITOS']; },
  update(dt) {
    this.t += dt;
    if (input.konami) {
      input.konami = false;
      if (!getUnlocks().toasty) { setUnlock('toasty'); app.achieve('konami'); }
      sfx('konami'); this.surprise = 5;
      for (let i = 0; i < 40; i++) this.toasts.push({ x: Math.random() * W, y: -Math.random() * 120, vy: 40 + Math.random() * 60, r: Math.random() * 6 });
    }
    if (this.surprise > 0) this.surprise -= dt;
    for (const s of this.toasts) { s.y += s.vy * dt; s.r += dt * 3; }
    this.toasts = this.toasts.filter(s => s.y < H + 20);
    const items = this.items();
    this.sel = nav(this.sel, items.length);
    if (M().confirm) {
      sfx('select');
      switch (this.sel) {
        case 0: app.go('select', { coop: false }); break;
        case 1: app.go('select', { coop: true }); break;
        case 2: app.go('howto'); break;
        case 3: app.go('ranking', {}); break;
        case 4: app.go('achievements'); break;
        case 5: toggleMute(); break;
        case 6: toggleMusic(); break;
        case 7: app.go('credits'); break;
      }
    }
  },
  draw() {
    backdrop('story_title', this.t, 0.25);
    ctx.fillStyle = 'rgba(10,14,32,0.45)'; ctx.fillRect(0, 0, W, 64);
    logo(W / 2, 8 + Math.sin(this.t * 2) * 1.5);
    panel(W / 2 - 80, 72, 160, 128, NAVY, GOLD, 10);
    menu(this.items(), this.sel, W / 2, 80, this.t);
    let hint = 'FLECHAS + ENTER · M: SILENCIO';
    if (input.touchActive) hint = 'MÓVIL: CONTROLES TÁCTILES';
    else if (input.padCount) hint = 'MANDO DETECTADO';
    text(hint, W / 2, H - 10, '#e8ecff', 'c', 0.8);
    for (const s of this.toasts) { if (!drawArt('hero_toasty_idle', s.x, s.y, 14, false, false, s.r)) dot(s.x, s.y, 3, '#f0b878'); }
    if (this.surprise > 0) {
      panel(30, 150, W - 60, 30, 'rgba(255,216,74,0.92)', '#ffffff', 10);
      text('¡CAPITÁN TOSTI SE UNE A LA BRIGADA!', W / 2, 155, '#3b2b1f', 'c', 1.2);
      text('NUEVO PERSONAJE DESBLOQUEADO EN EL SELECTOR', W / 2, 168, '#3b2b1f', 'c', 0.8);
    }
  },
};

const story = {
  enter(d) { this.pages = d.pages; this.next = d.next; this.i = 0; this.chars = 0; this.t = 0; playSong(song('story')); },
  update(dt) {
    this.t += dt; this.chars += dt * 38;
    const page = this.pages[this.i];
    if (M().back) { sfx('select'); this.next(); return; }
    if (M().confirm || input.players[0].pressed.jump || input.players[0].pressed.shoot) {
      if (this.chars < page.text.length) this.chars = page.text.length;
      else { sfx('menu'); this.i++; this.chars = 0; this.t = 0; if (this.i >= this.pages.length) this.next(); }
    }
  },
  draw() {
    const page = this.pages[Math.min(this.i, this.pages.length - 1)];
    backdrop('story_' + page.scene, this.t, 0.05);
    panel(14, H - 62, W - 28, 54, NAVY, GOLD, 10);
    const shown = page.text.slice(0, Math.floor(this.chars));
    wrap(shown, 58).forEach((l, k) => text(l, 24, H - 55 + k * 11, '#ffffff'));
    text('ENTER: SEGUIR · ESC: SALTAR', W - 22, H - 18, '#ffd84a', 'r', 0.75);
  },
};

const select = {
  enter(d) { this.coop = d.coop; this.t = 0; this.picks = []; this.sel = 0; playSong(song('select')); },
  list() { return CHAR_ORDER.filter(c => !CHARS[c].secret || getUnlocks().toasty); },
  update(dt) {
    this.t += dt;
    const L = this.list();
    if (M().left) { this.sel = (this.sel + L.length - 1) % L.length; sfx('menu'); }
    if (M().right) { this.sel = (this.sel + 1) % L.length; sfx('menu'); }
    if (M().back) { sfx('select'); if (this.picks.length) this.picks.pop(); else app.go('title'); return; }
    if (M().confirm) {
      sfx('select'); this.picks.push(L[this.sel]);
      if (this.picks.length >= (this.coop ? 2 : 1)) app.newGame({ chars: this.picks, coop: this.coop });
    }
  },
  draw() {
    backdrop('bg_jungle', this.t, 0.45);
    const L = this.list();
    const who = this.coop ? `JUGADOR ${this.picks.length + 1}: ELIGE PERSONAJE` : 'ELIGE TU PERSONAJE';
    text(who, W / 2, 6, GOLD, 'c', 1.5);
    const cw = Math.min(88, (W - 20) / L.length);
    L.forEach((id, i) => {
      const x = W / 2 + (i - (L.length - 1) / 2) * cw, on = i === this.sel;
      panel(x - cw / 2 + 3, 26, cw - 6, 92, on ? 'rgba(242,193,78,0.28)' : NAVY, on ? GOLD : '#3e4a78', 9);
      const frames = ['run1', 'run2', 'run3', 'run4'];
      heroArt(id, x, 106, on ? 74 : 62, on ? frames[Math.floor(this.t * 8) % 4] : 'idle');
      text(CHARS[id].name, x, 108, on ? '#fff' : '#c8d0f0', 'c');
      const picked = this.picks.indexOf(id);
      if (picked >= 0) text('P' + (picked + 1), x + cw / 2 - 10, 30, GOLD, 'r');
    });
    const c = CHARS[L[this.sel]];
    panel(12, 124, W - 24, 86, NAVY, GOLD, 10);
    text(c.full, 22, 130, '#ffffff', 'l', 1.2);
    text('ESPECIAL: ' + c.abilityName, 22, 144, GOLD);
    wrap(c.desc, 40).forEach((l, k) => text(l, 22, 156 + k * 10, '#dfe6ff', 'l', 0.9));
    const sx = 262;
    Object.entries(c.stats).forEach(([k, v], i) => {
      text(k, sx, 132 + i * 14, '#c8d0f0');
      for (let j = 0; j < 5; j++) panel(sx + 26 + j * 15, 132 + i * 14, 12, 7, j < v ? GOLD : '#3e4a78', null, 3);
    });
    text('VIDA', sx, 174, '#c8d0f0');
    for (let j = 0; j < c.hp; j++) heart(sx + 32 + j * 11, 173, 8, '#ff3b4f');
    text('◀ ▶ ELEGIR · ENTER CONFIRMAR · ESC VOLVER', W / 2, 198, '#ffffffaa', 'c', 0.75);
  },
};

const HOWTO = [
  ['CONTROLES (1 JUGADOR)', ['MOVER: FLECHAS O WASD', 'SALTAR: Z / K / ESPACIO', 'DISPARAR: X / J (MANTÉN PARA RÁFAGA)', 'ESPECIAL: C / L', 'PAUSA: ENTER / ESC / P · SILENCIO: M', 'APUNTAR: ARRIBA, DIAGONALES; ABAJO EN EL AIRE', 'AGACHARSE: ABAJO EN EL SUELO']],
  ['COOPERATIVO Y MANDOS', ['J1: WASD + J DISPARA, K SALTA, L ESPECIAL', 'J2: FLECHAS + COMA DISPARA, PUNTO SALTA, / ESPECIAL', 'J2 TAMBIÉN: TECLADO NUMÉRICO 1 / 2 / 3', 'MANDO: A SALTAR, X/B DISPARAR, Y/RB ESPECIAL', 'START: PAUSA', 'MÓVIL: JOYSTICK + BOTONES EN PANTALLA']],
  ['ARMAS', Object.values(WEAPONS).map(w => w.name + ({ N: ' · DISPARO CONVENCIONAL', M: ' · DISPARO MÚLTIPLE', L: ' · LÁSER PERFORANTE', F: ' · LANZALLAMAS', R: ' · LANZACOHETES TELEDIRIGIDOS' })[w.id])],
  ['POTENCIADORES Y SECRETOS', ['V · VELOCIDAD DURANTE 12 S', 'P · ESCUDO PROTECTOR DURANTE 10 S', '♥ · VIDA EXTRA', '+ · BOTIQUÍN: RECUPERA UN CORAZÓN', 'MONEDAS · 500 PUNTOS', 'BANDERAS: PUNTOS DE CONTROL', 'DISPARA A LAS PAREDES AGRIETADAS...']],
  ['HABILIDADES ESPECIALES', ['RAYO · DOBLE SALTO + ANILLO DE ENERGÍA', 'YUNQUE · ONDA SÍSMICA (TAMBIÉN EN EL AIRE)', 'SOMBRA · ESQUIVA FANTASMA INVULNERABLE', 'TOSTI (SECRETO) · PLANEO + LLUVIA DE TOSTADAS', 'COMBOS: ENCADENA BAJAS PARA MULTIPLICAR PUNTOS']],
];
const howto = {
  enter() { this.p = 0; this.t = 0; },
  update(dt) {
    this.t += dt;
    if (M().left) { this.p = (this.p + HOWTO.length - 1) % HOWTO.length; sfx('menu'); }
    if (M().right || M().confirm) { if (M().confirm && this.p === HOWTO.length - 1) { app.go('title'); return; } this.p = (this.p + 1) % HOWTO.length; sfx('menu'); }
    if (M().back) app.go('title');
  },
  draw() {
    backdrop('bg_city', this.t, 0.5);
    const [title0, lines] = HOWTO[this.p];
    panel(20, 14, W - 40, H - 28, NAVY, GOLD, 12);
    text(title0, W / 2, 22, GOLD, 'c', 1.5);
    lines.forEach((l, i) => {
      if (this.p === 2) { const w = Object.values(WEAPONS)[i]; dot(44, 53 + i * 16, 4, w.color); }
      text(l, this.p === 2 ? 54 : 36, 49 + i * 16, '#ffffff');
    });
    text(`◀ ${this.p + 1}/${HOWTO.length} ▶ · ESC VOLVER`, W / 2, H - 26, '#c8d0f0', 'c', 0.85);
  },
};

const ranking = {
  enter(d) { this.hl = d && d.highlight; this.t = 0; },
  update(dt) { this.t += dt; if (M().confirm || M().back) { sfx('select'); app.go('title'); } },
  draw() {
    backdrop('bg_bonus', this.t, 0.45);
    panel(30, 8, W - 60, H - 16, NAVY, GOLD, 12);
    text('RANKING LOCAL', W / 2, 14, GOLD, 'c', 1.6);
    getScores().forEach((s, i) => {
      const y = 36 + i * 16, on = i === this.hl && Math.floor(this.t * 4) % 2;
      if (i === this.hl) panel(40, y - 3, W - 80, 14, 'rgba(242,193,78,0.25)', null, 6);
      text(`${i + 1}.`, 56, y, on ? '#fff' : GOLD, 'r');
      text(s.name, 64, y, '#fff');
      text(String(s.score).padStart(7, '0'), 200, y, '#fff', 'r');
      text('NIV ' + s.level, 216, y, '#c8d0f0');
      text(CHARS[s.char] ? CHARS[s.char].name : '-', W - 48, y, '#9ff0e0', 'r');
    });
  },
};

const achievements = {
  enter() { this.t = 0; this.scroll = 0; },
  update(dt) {
    this.t += dt;
    if (M().down) this.scroll = Math.min(ACHIEVEMENTS.length - 8, this.scroll + 1);
    if (M().up) this.scroll = Math.max(0, this.scroll - 1);
    if (M().confirm || M().back) app.go('title');
  },
  draw() {
    backdrop('bg_space', this.t, 0.45);
    const got = getAch();
    panel(20, 8, W - 40, H - 16, NAVY, GOLD, 12);
    text(`LOGROS ${Object.keys(got).length}/${ACHIEVEMENTS.length}`, W / 2, 14, GOLD, 'c', 1.5);
    ACHIEVEMENTS.slice(this.scroll, this.scroll + 8).forEach((a, i) => {
      const on = !!got[a.id], y = 38 + i * 20;
      panel(32, y - 3, W - 64, 18, on ? 'rgba(242,193,78,0.2)' : 'rgba(255,255,255,0.05)', null, 6);
      text(on ? '★' : '·', 42, y, on ? GOLD : '#667', 'c', 1.2);
      text(a.name, 54, y - 1, on ? '#fff' : '#8a90b0');
      text(a.desc, 54, y + 7, on ? '#dfe6ff' : '#6a7090', 'l', 0.8);
    });
    text('▲▼ DESPLAZAR · ESC VOLVER', W / 2, H - 20, '#c8d0f0', 'c', 0.8);
  },
};

const briefing = {
  enter(d) { this.idx = d.idx; this.t = 0; stopMusic(); sfx('warn'); },
  update(dt) { this.t += dt; if ((M().confirm && this.t > 0.3) || this.t > 6) { sfx('select'); app.startLevel(this.idx); } },
  draw() {
    const bonus = this.idx === 'bonus';
    const meta = bonus ? BONUS_LEVEL : LEVELS[this.idx];
    const theme = bonus ? 'bonus' : LEVEL_THEMES[this.idx];
    backdrop('bg_' + theme, this.t, 0.3);
    const k = Math.min(1, this.t * 3);
    panel(26, 40 + (1 - k) * 30, W - 52, 128, NAVY, GOLD, 12);
    text(bonus ? 'NIVEL OCULTO' : `NIVEL ${this.idx + 1} DE 10`, W / 2, 48, '#9ff0e0', 'c');
    text(meta.name, W / 2, 60, GOLD, 'c', 2);
    const brief = bonus ? meta.sub : BRIEFINGS[this.idx];
    wrap(brief, 52).forEach((l, i) => text(l, W / 2, 88 + i * 11, '#ffffff', 'c'));
    text('CONSEJO: ' + meta.tip, W / 2, 128, '#ffd0dc', 'c', 0.85);
    if (!bonus) text('JEFE: ' + meta.boss, W / 2, 142, '#ff9ab0', 'c');
    if (Math.floor(this.t * 2) % 2) text('PULSA ENTER', W / 2, 156, '#fff', 'c');
  },
};

const pause = {
  enter() { this.sel = 0; this.t = 0; sfx('pause'); },
  items() { return ['CONTINUAR', 'MÚSICA: ' + (isMusicOn() ? 'SÍ' : 'NO'), 'SONIDO: ' + (isMuted() ? 'NO' : 'SÍ'), 'SALIR AL MENÚ']; },
  update(dt) {
    this.t += dt;
    if (input.players[0].pressed.pause || M().back) { sfx('pause'); app.go('play', { resume: true }); return; }
    this.sel = nav(this.sel, 4);
    if (M().confirm) {
      sfx('select');
      if (this.sel === 0) app.go('play', { resume: true });
      else if (this.sel === 1) toggleMusic();
      else if (this.sel === 2) toggleMute();
      else app.quitToTitle();
    }
  },
  draw() {
    app.world?.draw();
    ctx.fillStyle = 'rgba(10,14,32,0.6)'; ctx.fillRect(0, 0, W, H);
    panel(W / 2 - 90, 56, 180, 100, NAVY, GOLD, 12);
    text('PAUSA', W / 2, 64, GOLD, 'c', 2);
    menu(this.items(), this.sel, W / 2, 92, this.t);
  },
};

const levelclear = {
  enter(d) {
    this.st = d.stats; this.t = 0;
    const st = this.st, s = app.session;
    this.noDamage = st.damaged ? 0 : 5000;
    this.speed = Math.max(0, Math.round((240 - st.time) * 20));
    this.base = s.score;
    s.score += this.noDamage + this.speed;
  },
  update(dt) { this.t += dt; if ((M().confirm && this.t > 1) || this.t > 7) { sfx('select'); app.nextLevel(); } },
  draw() {
    app.world?.draw();
    ctx.fillStyle = 'rgba(10,14,32,0.55)'; ctx.fillRect(0, 0, W, H);
    panel(60, 26, W - 120, 160, NAVY, GOLD, 12);
    text(app.session.levelIdx === 'bonus' ? '¡BÓVEDA SAQUEADA!' : '¡ZONA LIBERADA!', W / 2, 34, GOLD, 'c', 2);
    const st = this.st;
    const lines = [
      ['PUNTOS', this.base], ['BAJAS', st.kills], ['TIEMPO', Math.floor(st.time) + ' S'], ['SECRETOS', st.secrets],
      ['BONUS SIN DAÑO', '+' + this.noDamage], ['BONUS RAPIDEZ', '+' + this.speed], ['TOTAL', app.session.score],
    ];
    lines.forEach(([k, v], i) => {
      if (this.t < 0.4 + i * 0.35) return;
      if (i === lines.length - 1) panel(80, 54 + i * 15 - 3, W - 160, 14, 'rgba(242,193,78,0.25)', null, 6);
      text(k, 92, 54 + i * 15, '#c8d0f0'); text(String(v), W - 92, 54 + i * 15, '#fff', 'r');
    });
    if (this.t > 3 && Math.floor(this.t * 2) % 2) text('PULSA ENTER', W / 2, 168, '#fff', 'c');
  },
};

const gameover = {
  enter(d) {
    this.t = 0; this.sel = 0; playSong(song('gameover'));
    const s = app.session;
    if (!(d && d.afterName) && qualifies(s.score)) {
      app.go('nameentry', { score: s.score, level: (typeof s.levelIdx === 'number' ? s.levelIdx : 5) + 1, char: s.players[0].char, then: () => app.go('gameover', { afterName: true }) });
    }
  },
  update(dt) {
    this.t += dt;
    this.sel = nav(this.sel, 2);
    if (M().confirm && this.t > 1) { sfx('select'); if (this.sel === 0) app.continueGame(); else app.quitToTitle(); }
  },
  draw() {
    backdrop('story_bloom', this.t, 0.6);
    const k = Math.min(1, this.t);
    text('GAME OVER', W / 2, 40 + (1 - k) * 20, '#ff5a6a', 'c', 3.4);
    text('LA FLORA GRIS AVANZA...', W / 2, 86, '#ffffff', 'c');
    text('PUNTUACIÓN: ' + app.session.score, W / 2, 100, GOLD, 'c');
    panel(W / 2 - 90, 118, 180, 44, NAVY, GOLD, 10);
    menu(['CONTINUAR (PUNTOS A 0)', 'SALIR AL MENÚ'], this.sel, W / 2, 126, this.t);
  },
};

const LETTERS = 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ0123456789 ';
const nameentry = {
  enter(d) { this.d = d; this.name = [0, 0, 0]; this.pos = 0; this.t = 0; },
  update(dt) {
    this.t += dt;
    const n = LETTERS.length;
    if (M().up) { this.name[this.pos] = (this.name[this.pos] + 1) % n; sfx('menu'); }
    if (M().down) { this.name[this.pos] = (this.name[this.pos] + n - 1) % n; sfx('menu'); }
    if (M().left) { this.pos = Math.max(0, this.pos - 1); sfx('menu'); }
    if (M().right) { this.pos = Math.min(3, this.pos + 1); sfx('menu'); }
    if (M().confirm) {
      sfx('select');
      if (this.pos < 3) this.pos++;
      else {
        const name = this.name.map(i => LETTERS[i]).join('').trim() || 'ANÓ';
        const rank = addScore({ name, score: this.d.score, level: this.d.level, char: this.d.char });
        this.d.then(rank);
      }
    }
  },
  draw() {
    backdrop('bg_bonus', this.t, 0.5);
    panel(50, 30, W - 100, 150, NAVY, GOLD, 12);
    text('¡NUEVO RÉCORD!', W / 2, 40, GOLD, 'c', 2);
    text(String(this.d.score), W / 2, 66, '#fff', 'c', 1.5);
    this.name.forEach((li, i) => {
      const x = W / 2 - 40 + i * 30, on = i === this.pos;
      panel(x - 11, 92, 22, 28, on ? 'rgba(242,193,78,0.35)' : 'rgba(255,255,255,0.06)', on ? GOLD : null, 6);
      text(LETTERS[li] === ' ' ? '_' : LETTERS[li], x, 97, '#fff', 'c', 2);
      if (on) { text('▲', x, 84, GOLD, 'c', 0.8); text('▼', x, 122, GOLD, 'c', 0.8); }
    });
    const onFin = this.pos === 3;
    panel(W / 2 + 46, 96, 40, 18, onFin ? GOLD : 'rgba(255,255,255,0.06)', GOLD, 6);
    text('FIN', W / 2 + 66, 101, onFin ? '#1a1a2a' : '#fff', 'c');
    text('▲▼ LETRA · ◀▶ MOVER · ENTER ACEPTAR', W / 2, 150, '#c8d0f0', 'c', 0.85);
  },
};

const victory = {
  enter() {
    this.t = 0; this.sparks = []; playSong(song('victory'));
  },
  update(dt) {
    this.t += dt;
    if (Math.random() < 0.15) { const x = 40 + Math.random() * (W - 80), y = 30 + Math.random() * 80, c = ['#ffd84a', '#ff7ac8', '#8ff0ff', '#9af0b0'][Math.floor(Math.random() * 4)]; for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; this.sparks.push({ x, y, vx: Math.cos(a) * 60, vy: Math.sin(a) * 60, l: 1.2, c }); } sfx('explode'); }
    for (const p of this.sparks) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 40 * dt; p.l -= dt; }
    this.sparks = this.sparks.filter(p => p.l > 0);
    if (M().confirm && this.t > 2) {
      const s = app.session;
      const done = rank => { app.session = null; app.go('ranking', { highlight: rank }); };
      if (qualifies(s.score)) app.go('nameentry', { score: s.score, level: 10, char: s.players[0].char, then: done });
      else done(-1);
    }
  },
  draw() {
    backdrop('story_dawn', this.t, 0.15);
    for (const p of this.sparks) dot(p.x, p.y, 1.6, p.c);
    text('¡VICTORIA!', W / 2, 20, GOLD, 'c', 3.4);
    panel(W / 2 - 120, 70, 240, 76, NAVY, GOLD, 12);
    text('MADRE ÓXIDO HA CAÍDO', W / 2, 78, '#fff', 'c', 1.2);
    text('PUNTUACIÓN FINAL: ' + app.session.score, W / 2, 96, GOLD, 'c', 1.2);
    text('CONTINUACIONES USADAS: ' + app.session.continues, W / 2, 112, '#c8d0f0', 'c');
    if (this.t > 2 && Math.floor(this.t * 2) % 2) text('PULSA ENTER', W / 2, 128, '#fff', 'c');
    app.session.players.forEach((p, i) => heroArt(p.char, 60 + i * 260, H - 6, 70, 'up', i > 0));
  },
};

const CREDITS = ['ÚLTIMA BRIGADA', '', 'DISEÑO Y DESARROLLO', 'EL PARTICIPANTE + EL GENTLEMAN (CLAUDE)', '', 'ARTE', 'ILUSTRACIONES GENERADAS CON IA', '(POLLINATIONS · MAI-IMAGE-2.7)', '', 'MÚSICA', 'CHIPTUNE PROCEDURAL CON WEB AUDIO', 'TEMA DEL NIVEL 1: IA (ELEVENLABS MUSIC)', '', 'EFECTOS DE SONIDO', 'KENNEY.NL (CC0)', 'JEFES: IA (ELEVENLABS SOUND EFFECTS)', '', 'TECNOLOGÍA', 'HTML5 CANVAS + JAVASCRIPT, SIN MOTOR', '', 'GRACIAS POR JUGAR'];
const credits = {
  enter() { this.t = 0; },
  update(dt) { this.t += dt; if (M().confirm || M().back) app.go('title'); },
  draw() {
    backdrop('story_dawn', this.t, 0.55);
    CREDITS.forEach((l, i) => text(l, W / 2, H + 10 + i * 16 - this.t * 22 % (H + CREDITS.length * 16 + 20), i === 0 ? GOLD : '#fff', 'c', i === 0 ? 2 : 1));
  },
};

export const scenes = { title, story, select, howto, ranking, achievements, briefing, pause, levelclear, gameover, nameentry, victory, credits };
