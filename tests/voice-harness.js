// Scenes run in node with a voice like audio.js: one line at a time, a newer one cuts it, and a line ends only when
// the test says it has been said. Animations finish at once; `__moves` keeps them so a test can look half way through.
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';

const noop = () => {};
globalThis.window = { addEventListener: noop, removeEventListener: noop };
globalThis.location = { search: '' };
globalThis.innerWidth = 1180;
globalThis.innerHeight = 820;
globalThis.document = { createElement() {
  const canvas = { width: 0, height: 0 };
  const ctx = new Proxy({ canvas, createRadialGradient: () => ({ addColorStop: noop }), createLinearGradient: () => ({ addColorStop: noop }), measureText: () => ({ width: 30 }) }, { get: (o, k) => k in o ? o[k] : noop });
  canvas.getContext = () => ctx;
  return canvas;
}, querySelectorAll: () => [] };
const saved = new Map();
globalThis.localStorage = { getItem: (k) => saved.get(k), setItem: (k, v) => saved.set(k, v) };
globalThis.__sfx = [];
globalThis.__hops = [];
globalThis.__moves = [];

export const voice = globalThis.__voice = {
  lines: [],
  now: null,
  say(segments) {
    this.stop();
    const parts = [segments].flat().filter(Boolean);
    // (heard: how many of its segments were said to their end before it was cut)
    const line = { parts, text: parts.join(' '), cut: false, heard: 0 };
    const ended = new Promise((end) => { line.end = end; });
    this.lines.push(line);
    this.now = line;
    return ended;
  },
  stop() { const line = this.now; if (!line) return; this.now = null; line.cut = true; line.end(line.parts.slice(0, line.heard)); },
  finish() { const line = this.now; this.now = null; line.end(line.parts); },
};

const engine = readFileSync(new URL('../src/engine.js', import.meta.url), 'utf8');
const stage = engine.slice(engine.indexOf('export class Stage'), engine.indexOf('\nlet current'));
registerHooks({ load(url, context, next) {
  let source;
  if (url.endsWith('?raw')) source = `export default ${JSON.stringify(readFileSync(new URL(url), 'utf8'))};`;
  if (url.endsWith('/src/engine.js')) source = `import * as THREE from 'three';
    export const camera = new THREE.PerspectiveCamera(42, 1180 / 820, 0.1, 500);
    export const post = { tier: 'medium' };
    export const renderer = { getRenderTarget: () => null, setRenderTarget: () => {}, render: () => {} };
    export const ease = new Proxy({}, { get: () => (x) => x });
    export const animate = async (ms, fn) => { globalThis.__moves.push(fn); for (const t of [0, 0.25, 0.5, 0.75, 1]) fn(t); };
    export const wait = () => new Promise(setImmediate);
    export const hop = async (obj) => { globalThis.__hops.push(obj); };
    export const shakeNo = () => {};
    export const addSkyAndLights = () => {};
    ${stage}`;
  if (url.endsWith('/src/world/portrait.js')) source = `export const portrait = () => ({ texture: null, dispose: () => {} });`;
  if (url.endsWith('/src/audio.js') && !globalThis.__realAudio) source = `export const say = (s) => globalThis.__voice.say(s);
    export const hush = () => globalThis.__voice.stop();
    export const sfx = new Proxy({}, { get: (_, name) => () => globalThis.__sfx.push(name) });`;
  if (url.endsWith('/src/ui.js')) source = `
    export const badges = { get: () => ({}), add: () => ({}) };
    export const missionHud = () => {};
    export const bubble = () => {};
    export const hideBubble = () => {};
    export const nudgeBubble = () => {};
    export const setProgress = () => {};
    export const setRounds = () => {};
    export const celebrate = () => {};
    export const liftPanel = () => new Proxy({}, { get: () => () => {} });`;
  return source ? { format: 'module', source, shortCircuit: true } : next(url, context);
} });

export const flush = async () => { for (let i = 0; i < 5; i++) await new Promise(setImmediate); };
export const until = async (predicate, what) => {
  for (let i = 0; i < 200; i++) { if (predicate()) return; await flush(); }
  throw new Error(`never reached: ${what}`);
};
/** The line being said has been said. */
export const heard = async () => { voice.finish(); await flush(); };
export const said = (line) => [line].flat().join(' ');
export const started = (from = 0) => voice.lines.slice(from).map((l) => l.text);
export const forget = () => Object.assign(voice, { lines: [], now: null });
