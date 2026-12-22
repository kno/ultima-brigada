// Local persistence: high-score ranking, achievements, unlocks.
const KEY_SCORES = 'ub_scores', KEY_ACH = 'ub_ach', KEY_UNLOCK = 'ub_unlock';

function load(key, def) {
  try { const v = JSON.parse(localStorage.getItem(key)); return v ?? def; } catch { return def; }
}
function save(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage full or blocked */ } }

const DEFAULT_SCORES = [
  { name: 'AUR', score: 60000, level: 10, char: 'rayo' },
  { name: 'KAI', score: 45000, level: 8, char: 'sombra' },
  { name: 'BRU', score: 32000, level: 6, char: 'yunque' },
  { name: 'LÍA', score: 21000, level: 5, char: 'rayo' },
  { name: 'MOX', score: 12000, level: 3, char: 'yunque' },
  { name: 'ZED', score: 8000, level: 2, char: 'sombra' },
  { name: 'PIX', score: 5000, level: 2, char: 'rayo' },
  { name: 'TOS', score: 3000, level: 1, char: 'tosti' },
  { name: 'NEO', score: 2000, level: 1, char: 'yunque' },
  { name: 'GRI', score: 1000, level: 1, char: 'sombra' },
];

export function getScores() { return load(KEY_SCORES, DEFAULT_SCORES).slice(0, 10); }
export function qualifies(score) { const s = getScores(); return score > 0 && (s.length < 10 || score > s[s.length - 1].score); }
export function addScore(entry) {
  const s = getScores();
  s.push(entry);
  s.sort((a, b) => b.score - a.score);
  save(KEY_SCORES, s.slice(0, 10));
  return s.indexOf(entry);
}

export const ACHIEVEMENTS = [
  { id: 'first', name: 'PRIMER BROTE', desc: 'Elimina a tu primer enemigo.' },
  { id: 'arsenal', name: 'ARSENAL COMPLETO', desc: 'Usa las cinco armas en una partida.' },
  { id: 'untouched', name: 'INTOCABLE', desc: 'Termina un nivel sin recibir daño.' },
  { id: 'boss1', name: 'PODADOR', desc: 'Derrota al primer jefe.' },
  { id: 'boss5', name: 'CAZAJEFES', desc: 'Derrota a cinco jefes.' },
  { id: 'win', name: 'ÚLTIMA BRIGADA', desc: 'Derrota a Madre Óxido.' },
  { id: 'secret', name: 'EXPLORADOR', desc: 'Encuentra un muro secreto.' },
  { id: 'vault', name: 'BÓVEDA DORADA', desc: 'Entra en el nivel oculto.' },
  { id: 'demolish', name: 'DEMOLEDOR', desc: 'Destruye 40 bloques.' },
  { id: 'combo', name: 'COMBO x15', desc: 'Encadena 15 bajas seguidas.' },
  { id: 'coop', name: 'DÚO DINÁMICO', desc: 'Supera un nivel en cooperativo.' },
  { id: 'konami', name: 'CÓDIGO ANTIGUO', desc: 'Introduce el código secreto.' },
  { id: 'speedrun', name: 'RELÁMPAGO', desc: 'Supera la Selva en menos de 100 s.' },
  { id: 'nodeath', name: 'INMORTAL', desc: 'Supera 3 niveles seguidos sin perder vidas.' },
];

export function getAch() { return load(KEY_ACH, {}); }
// returns achievement def if newly unlocked
export function unlock(id) {
  const a = getAch();
  if (a[id]) return null;
  a[id] = Date.now();
  save(KEY_ACH, a);
  return ACHIEVEMENTS.find(x => x.id === id) || null;
}

export function getUnlocks() { return load(KEY_UNLOCK, {}); }
export function setUnlock(id) { const u = getUnlocks(); u[id] = true; save(KEY_UNLOCK, u); }
