// Procedural chiptune: WebAudio sequencer + synthesized SFX. No external assets.
import { rng } from './gfx.js';

let ac = null, master, musicBus, sfxBus, noiseBuf, pulse25, pulse12;
let muted = localStorage.getItem('ub_muted') === '1';
let musicOn = localStorage.getItem('ub_music') !== '0';
let current = null; // { song, step, nextTime, timer }

export function initAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  const AC = window.AudioContext || /** @type {any} */ (window).webkitAudioContext;
  if (!AC) return;
  ac = new AC();
  master = ac.createGain(); master.gain.value = muted ? 0 : 0.8;
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 4;
  master.connect(comp); comp.connect(ac.destination);
  musicBus = ac.createGain(); musicBus.gain.value = musicOn ? 0.32 : 0; musicBus.connect(master);
  sfxBus = ac.createGain(); sfxBus.gain.value = 0.5; sfxBus.connect(master);
  noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  pulse25 = pulseWave(0.25); pulse12 = pulseWave(0.125);
  decodeSamples();
  decodeTracks();
  if (pendingSong) { const s = pendingSong; pendingSong = null; playSong(s); }
}

function pulseWave(duty) {
  const n = 32, re = new Float32Array(n), im = new Float32Array(n);
  for (let i = 1; i < n; i++) re[i] = (2 / (i * Math.PI)) * Math.sin(i * Math.PI * duty);
  return ac.createPeriodicWave(re, im);
}

export const isMuted = () => muted;
export const isMusicOn = () => musicOn;
export function toggleMute() {
  muted = !muted; localStorage.setItem('ub_muted', muted ? '1' : '0');
  if (master) master.gain.setTargetAtTime(muted ? 0 : 0.8, ac.currentTime, 0.02);
  return muted;
}
export function toggleMusic() {
  musicOn = !musicOn; localStorage.setItem('ub_music', musicOn ? '1' : '0');
  if (musicBus) musicBus.gain.setTargetAtTime(musicOn ? 0.32 : 0, ac.currentTime, 0.05);
  return musicOn;
}

const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

function tone(type, freq, t, dur, vol, bus, slideTo = null, attack = 0.004) {
  const o = ac.createOscillator(), g = ac.createGain();
  if (type === 'p25') o.setPeriodicWave(pulse25); else if (type === 'p12') o.setPeriodicWave(pulse12); else o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(bus);
  o.start(t); o.stop(t + dur + 0.02);
}

function noise(t, dur, vol, bus, filterFreq = 4000, type = 'lowpass', sweepTo = null) {
  const s = ac.createBufferSource(); s.buffer = noiseBuf;
  const f = ac.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(filterFreq, t);
  if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
  const g = ac.createGain();
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(bus);
  s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}

// ---------------- Sampled SFX (Kenney CC0 packs, built by tools/sfx.py) ----------------
const samples = {}; // name -> { bufs: AudioBuffer[], gain }
let rawSamples = null; // fetched before the AudioContext exists (browsers need a user gesture)

export async function loadSamples() {
  try {
    const manifest = await (await fetch('assets/sfx/manifest.json')).json();
    const raw = {};
    await Promise.all(Object.entries(manifest).map(async ([name, s]) => {
      const data = await Promise.all(s.files.map(f => fetch(`assets/sfx/${f}`).then(r => r.arrayBuffer())));
      raw[name] = { gain: s.gain, data };
    }));
    rawSamples = raw;
    if (ac) decodeSamples();
  } catch {
    rawSamples = null; // no samples: every sound keeps its synthesized version
  }
}

function decodeSamples() {
  if (!rawSamples || !ac) return;
  const raw = rawSamples; rawSamples = null;
  for (const [name, s] of Object.entries(raw)) {
    Promise.all(s.data.map(d => ac.decodeAudioData(d)))
      .then(bufs => { samples[name] = { bufs, gain: s.gain }; })
      .catch(() => { /* undecodable: keep the synthesized sound */ });
  }
}

// One random variant at a slightly random pitch, so repeated sounds never feel identical.
function playSample(name) {
  const s = samples[name];
  if (!s || !s.bufs.length) return false;
  const src = ac.createBufferSource();
  src.buffer = s.bufs[Math.floor(Math.random() * s.bufs.length)];
  src.playbackRate.value = 0.94 + Math.random() * 0.12;
  const g = ac.createGain(); g.gain.value = s.gain;
  src.connect(g); g.connect(sfxBus);
  src.start();
  return true;
}

// ---------------- SFX ----------------
const last = {};
function seq(wave, base, notes, t, dt, dur, vol, bus) {
  let i = 0;
  for (const n of notes) { tone(wave, mtof(base + n), t + i * dt, dur, vol, bus); i++; }
}
export function sfx(name) {
  if (!ac || muted) return;
  const t = ac.currentTime;
  // rate-limit spammy sounds
  const lim = { shoot: 0.045, flame: 0.07, hit: 0.03, laser: 0.06, step: 0.1 }[name] || 0;
  if (lim && last[name] && t - last[name] < lim) return;
  last[name] = t;
  if (playSample(name)) return;
  const B = sfxBus;
  switch (name) {
    case 'shoot': tone('p25', 900, t, 0.07, 0.25, B, 220); break;
    case 'spread': tone('square', 600, t, 0.09, 0.18, B, 150); noise(t, 0.05, 0.15, B, 6000); break;
    case 'laser': tone('sawtooth', 1800, t, 0.14, 0.16, B, 300); tone('p12', 2400, t, 0.1, 0.08, B, 800); break;
    case 'flame': noise(t, 0.12, 0.2, B, 1200, 'bandpass', 500); break;
    case 'rocket': noise(t, 0.25, 0.22, B, 800, 'lowpass', 200); tone('triangle', 200, t, 0.2, 0.2, B, 90); break;
    case 'toast': tone('p25', 500, t, 0.06, 0.2, B, 900); break;
    case 'jump': tone('p25', 280, t, 0.14, 0.2, B, 620); break;
    case 'land': noise(t, 0.04, 0.12, B, 900); break;
    case 'hit': tone('square', 220, t, 0.05, 0.15, B, 110); break;
    case 'clank': tone('square', 1300, t, 0.04, 0.1, B, 1200); break;
    case 'hurt': tone('square', 600, t, 0.3, 0.3, B, 80); noise(t, 0.2, 0.2, B, 2000); break;
    case 'die': tone('p25', 800, t, 0.8, 0.3, B, 40); noise(t + 0.05, 0.6, 0.25, B, 1500, 'lowpass', 100); break;
    case 'explode': noise(t, 0.45, 0.5, B, 2200, 'lowpass', 90); tone('triangle', 120, t, 0.35, 0.4, B, 35); break;
    case 'bigexplode': noise(t, 1.2, 0.7, B, 3000, 'lowpass', 50); tone('triangle', 90, t, 1, 0.5, B, 25); break;
    case 'pickup': seq('p25', 76, [0, 4, 7, 12], t, 0.05, 0.09, 0.2, B); break;
    case 'weapon': seq('square', 64, [0, 7, 12, 19], t, 0.06, 0.1, 0.18, B); break;
    case 'oneup': seq('p25', 72, [0, 4, 7, 12, 16, 19, 24], t, 0.06, 0.12, 0.2, B); break;
    case 'shield': tone('sine', 300, t, 0.4, 0.3, B, 1200); tone('p12', 600, t, 0.3, 0.1, B, 2400); break;
    case 'speed': tone('p25', 400, t, 0.25, 0.2, B, 1600); break;
    case 'checkpoint': seq('triangle', 67, [0, 5, 9, 12], t, 0.08, 0.18, 0.35, B); break;
    case 'menu': tone('p25', 990, t, 0.05, 0.18, B); break;
    case 'select': tone('p25', 660, t, 0.06, 0.2, B); tone('p25', 1320, t + 0.06, 0.1, 0.2, B); break;
    case 'pause': tone('p25', 880, t, 0.08, 0.2, B); tone('p25', 660, t + 0.09, 0.1, 0.2, B); break;
    case 'bosshit': tone('square', 160, t, 0.06, 0.18, B, 90); break;
    case 'warn': for (let i = 0; i < 4; i++) tone('square', i % 2 ? 440 : 660, t + i * 0.18, 0.15, 0.2, B); break;
    case 'block': noise(t, 0.12, 0.25, B, 1800, 'lowpass', 300); break;
    case 'slam': noise(t, 0.3, 0.5, B, 600, 'lowpass', 60); tone('sine', 80, t, 0.3, 0.5, B, 30); break;
    case 'dash': noise(t, 0.15, 0.2, B, 3000, 'highpass', 800); break;
    case 'enemyshot': tone('p12', 500, t, 0.08, 0.1, B, 300); break;
    case 'achieve': seq('p12', 79, [0, 7, 12, 16, 19], t, 0.07, 0.14, 0.16, B); break;
    case 'konami': seq('p25', 60, [0, 4, 7, 11, 12, 16, 19, 23, 24], t, 0.07, 0.12, 0.22, B); break;
    case 'secret': seq('triangle', 60, [12, 11, 7, 4, 13, 16, 20, 24], t, 0.09, 0.16, 0.35, B); break;
    case 'coin': tone('p25', mtof(83), t, 0.05, 0.18, B); tone('p25', mtof(88), t + 0.05, 0.12, 0.18, B); break;
  }
}

// ---------------- Music ----------------
const SCALES = {
  minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10],
  harm: [0, 2, 3, 5, 7, 8, 11], major: [0, 2, 4, 5, 7, 9, 11], mixo: [0, 2, 4, 5, 7, 9, 10], lydian: [0, 2, 4, 6, 7, 9, 11],
};
const RHYTHMS = [
  [1, 0, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 0],
  [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0, 1, 1, 0, 0],
  [1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 0, 0, 1, 0, 1, 0],
  [1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 1, 1, 0, 0, 0],
  [1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0],
  [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0],
];

const DRUMS = {
  rock: ['k', null, 'h', null, 's', null, 'h', null, 'k', null, 'h', null, 's', null, 'h', null],
  four: ['k', null, 'h', null, 'k', null, 'h', null, 'k', null, 'h', null, 'k', null, 'h', 's'],
  break: ['k', 'h', null, 'h', 's', 'h', 'k', 'h', null, 'h', 'k', 'h', 's', 'h', null, 'h'],
  boss: ['k', 'h', 'h', 'h', 'k', 'h', 's', 'h', 'k', 'h', 'h', 'h', 'k', 'h', 's', 'h'],
  soft: ['k', null, null, null, null, null, 'h', null, 's', null, null, null, null, null, 'h', null],
};
const drumHit = (pattern, s) => DRUMS[pattern][s];

// Build a song (arrays of MIDI notes per 16th step) from a compact spec.
export function makeSong(spec) {
  const r = rng(spec.seed * 7919 + 13);
  const sc = SCALES[spec.mode];
  const root = spec.root; // MIDI
  const deg = (d, oct = 0) => root + sc[((d % 7) + 7) % 7] + 12 * (Math.floor(d / 7) + oct);
  const prog = spec.prog; // scale degrees, one per bar
  const bars = prog.length;
  const N = bars * 16;
  const empty = () => Array.from({ length: N }, () => null);
  const lead = empty(), bass = empty(), arp = empty(), drum = empty();
  // motifs: two rhythm/pitch motifs reused (A A B A form)
  const motifs = [0, 1].map(() => {
    const rh = RHYTHMS[Math.floor(r() * RHYTHMS.length)];
    let p = 2 + Math.floor(r() * 3);
    const pitches = rh.map((on, i) => {
      if (!on) return null;
      const strong = i % 4 === 0;
      if (strong) p = [0, 2, 4][Math.floor(r() * 3)] + (r() < 0.3 ? 7 : 0);
      else p += Math.floor(r() * 5) - 2;
      return Math.max(-2, Math.min(11, p));
    });
    return pitches;
  });
  for (let b = 0; b < bars; b++) {
    const c = prog[b];
    const m = motifs[(b % 4 === 2) ? 1 : 0];
    for (let s = 0; s < 16; s++) {
      const i = b * 16 + s;
      // lead: motif relative to chord root
      if (m[s] !== null && !(spec.sparse && b % 2 === 1 && s > 8)) lead[i] = deg(c + m[s], 1);
      // bass
      const bp = spec.bass || 'octave';
      if (bp === 'octave' && s % 2 === 0) bass[i] = deg(c, -1) + (s % 4 === 2 ? 12 : 0);
      else if (bp === 'drive') bass[i] = deg(c, -1) + (s % 8 === 6 ? 7 : 0);
      else if (bp === 'walk' && s % 4 === 0) bass[i] = deg(c + [0, 2, 4, 5][s / 4], -1);
      else if (bp === 'slow' && (s === 0 || s === 8 || s === 11)) bass[i] = deg(c, -1);
      // arp
      if (spec.arp !== false && s % (spec.arpRate || 2) === 0) arp[i] = deg(c + [0, 2, 4, 7][(s / (spec.arpRate || 2)) % 4], 2);
      // drums
      drum[i] = drumHit(spec.drums || 'rock', s);
    }
  }
  return { bpm: spec.bpm, N, lead, bass, arp, drum, leadWave: spec.leadWave || 'p25', loop: spec.loop !== false, vol: spec.vol || 1 };
}

// ---------------- Recorded music (AI tracks, built by tools/music.py) ----------------
const tracks = {}; // song name -> { buf, loopStart, gain }
let rawTracks = null;
let trackNode = null;

export async function loadMusic() {
  try {
    const manifest = await (await fetch('assets/music/manifest.json')).json();
    const raw = {};
    await Promise.all(Object.entries(manifest).map(async ([name, t]) => {
      raw[name] = { ...t, data: await (await fetch(`assets/music/${t.file}`)).arrayBuffer() };
    }));
    rawTracks = raw;
    if (ac) decodeTracks();
  } catch {
    rawTracks = null; // no recorded music: every song stays procedural
  }
}

function decodeTracks() {
  if (!rawTracks || !ac) return;
  const raw = rawTracks; rawTracks = null;
  for (const [name, t] of Object.entries(raw)) {
    ac.decodeAudioData(t.data)
      .then(buf => { tracks[name] = { buf, loopStart: t.loopStart, gain: t.gain }; })
      .catch(() => { /* undecodable: keep the procedural song */ });
  }
}

// Intro once, then the loop region forever.
function playTrack(t) {
  const src = ac.createBufferSource();
  src.buffer = t.buf; src.loop = true;
  src.loopStart = t.loopStart; src.loopEnd = t.buf.duration;
  const g = ac.createGain(); g.gain.value = t.gain;
  src.connect(g); g.connect(musicBus);
  src.start(ac.currentTime + 0.05);
  trackNode = src;
}

let pendingSong = null;
export function playSong(song) {
  stopMusic();
  if (!ac) { pendingSong = song; return; }
  const recorded = song.name && tracks[song.name];
  if (recorded) { playTrack(recorded); return; }
  current = { song, step: 0, nextTime: ac.currentTime + 0.06 };
  current.timer = setInterval(schedule, 25);
  schedule();
}
export function stopMusic() {
  pendingSong = null;
  if (current) { clearInterval(current.timer); current = null; }
  if (trackNode) { trackNode.stop(); trackNode = null; }
}

function schedule() {
  if (!current || !ac) return;
  const { song } = current;
  const stepDur = 60 / song.bpm / 4;
  while (current.nextTime < ac.currentTime + 0.15) {
    const i = current.step, t = current.nextTime;
    if (i >= song.N) { if (song.loop) current.step = 0; else { stopMusic(); return; } continue; }
    const v = song.vol;
    if (song.lead[i] != null) {
      let len = 1; while (i + len < song.N && song.lead[i + len] == null && len < 4) len++;
      tone(song.leadWave, mtof(song.lead[i]), t, stepDur * len * 0.95, 0.2 * v, musicBus);
    }
    if (song.bass[i] != null) tone('triangle', mtof(song.bass[i]), t, stepDur * 1.8, 0.45 * v, musicBus);
    if (song.arp[i] != null) tone('p12', mtof(song.arp[i]), t, stepDur * 0.8, 0.06 * v, musicBus);
    const d = song.drum[i];
    if (d === 'k') tone('sine', 150, t, 0.12, 0.6 * v, musicBus, 40);
    else if (d === 's') noise(t, 0.12, 0.3 * v, musicBus, 3000, 'bandpass');
    else if (d === 'h') noise(t, 0.03, 0.12 * v, musicBus, 8000, 'highpass');
    current.step++;
    current.nextTime += stepDur;
  }
}

// Song library: each level gets its own key/mode/tempo/progression.
export const SONGS = {
  title: { seed: 1, root: 57, mode: 'dorian', bpm: 112, prog: [0, 5, 3, 4, 0, 5, 6, 4], bass: 'octave', drums: 'rock', leadWave: 'p25' },
  select: { seed: 2, root: 60, mode: 'mixo', bpm: 126, prog: [0, 3, 6, 4], bass: 'walk', drums: 'four' },
  story: { seed: 3, root: 55, mode: 'minor', bpm: 84, prog: [0, 5, 2, 6, 0, 3, 4, 4], bass: 'slow', drums: 'soft', arpRate: 1, sparse: true, leadWave: 'triangle' },
  l1: { seed: 11, root: 57, mode: 'dorian', bpm: 138, prog: [0, 0, 3, 4, 0, 0, 6, 4], bass: 'octave', drums: 'rock' },
  l2: { seed: 12, root: 52, mode: 'minor', bpm: 144, prog: [0, 5, 6, 4, 0, 5, 3, 4], bass: 'drive', drums: 'break' },
  l3: { seed: 13, root: 50, mode: 'phrygian', bpm: 120, prog: [0, 1, 0, 6, 0, 1, 3, 4], bass: 'walk', drums: 'soft', arpRate: 1 },
  l4: { seed: 14, root: 55, mode: 'harm', bpm: 150, prog: [0, 0, 5, 4, 0, 3, 4, 4], bass: 'drive', drums: 'rock' },
  l5: { seed: 15, root: 53, mode: 'phrygian', bpm: 132, prog: [0, 1, 0, 6, 3, 1, 0, 4], bass: 'octave', drums: 'break' },
  l6: { seed: 16, root: 62, mode: 'minor', bpm: 128, prog: [0, 5, 2, 6, 0, 5, 3, 4], bass: 'walk', drums: 'four', arpRate: 1, leadWave: 'triangle' },
  l7: { seed: 17, root: 48, mode: 'mixo', bpm: 152, prog: [0, 6, 3, 0, 0, 6, 4, 4], bass: 'drive', drums: 'four' },
  l8: { seed: 18, root: 58, mode: 'harm', bpm: 136, prog: [0, 1, 4, 0, 5, 1, 4, 4], bass: 'octave', drums: 'break', leadWave: 'p12' },
  l9: { seed: 19, root: 60, mode: 'lydian', bpm: 118, prog: [0, 1, 4, 3, 0, 1, 5, 4], bass: 'slow', drums: 'soft', arpRate: 1 },
  l10: { seed: 20, root: 50, mode: 'harm', bpm: 160, prog: [0, 5, 3, 4, 0, 5, 1, 4], bass: 'drive', drums: 'boss' },
  bonus: { seed: 21, root: 64, mode: 'major', bpm: 170, prog: [0, 3, 4, 0, 5, 3, 4, 4], bass: 'walk', drums: 'four', arpRate: 1 },
  boss: { seed: 30, root: 52, mode: 'harm', bpm: 168, prog: [0, 0, 1, 1, 0, 0, 5, 4], bass: 'drive', drums: 'boss', leadWave: 'square' },
  finalboss: { seed: 31, root: 49, mode: 'phrygian', bpm: 176, prog: [0, 1, 0, 6, 5, 1, 4, 4], bass: 'drive', drums: 'boss', leadWave: 'sawtooth', vol: 0.8 },
  clear: { seed: 40, root: 60, mode: 'major', bpm: 150, prog: [0, 3, 4, 0], bass: 'walk', drums: 'four', loop: false },
  gameover: { seed: 41, root: 57, mode: 'minor', bpm: 70, prog: [0, 5, 3, 4], bass: 'slow', drums: 'soft', loop: false, sparse: true, leadWave: 'triangle' },
  victory: { seed: 42, root: 60, mode: 'lydian', bpm: 132, prog: [0, 4, 5, 3, 0, 4, 1, 4], bass: 'octave', drums: 'rock' },
};
const built = {};
export function song(name) {
  if (!built[name]) built[name] = { ...makeSong(SONGS[name]), name };
  return built[name];
}
