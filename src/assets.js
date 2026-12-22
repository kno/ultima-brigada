// Loads the AI-illustrated art listed in assets/img/manifest.json into ART.
import { ART } from './gfx.js';

export const loading = { total: 0, done: 0, ready: false };

export async function loadArt() {
  let manifest = {};
  try {
    const res = await fetch('assets/img/manifest.json', { cache: 'no-cache' });
    if (res.ok) manifest = await res.json();
  } catch { /* no art available: the game falls back to procedural drawing */ }
  const names = Object.keys(manifest);
  loading.total = names.length;
  await Promise.all(names.map(name => new Promise(resolve => {
    const img = new Image();
    img.onload = () => { ART[name] = img; loading.done++; resolve(); };
    img.onerror = () => { loading.done++; resolve(); };
    img.src = `assets/img/${name}.webp`;
  })));
  loading.ready = true;
}
