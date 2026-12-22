import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';

// A mesh that leaves the scene during play (a train that drove off, a cone that jumped off the road) is out of reach
// when the scene is dropped, so its mission frees its texture. Played here by the right taps.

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
}, querySelector: () => null, querySelectorAll: () => [] };
const saved = new Map();
globalThis.localStorage = { getItem: (k) => saved.get(k), setItem: (k, v) => saved.set(k, v) };

const engine = readFileSync(new URL('../src/engine.js', import.meta.url), 'utf8');
const stage = engine.slice(engine.indexOf('export class Stage'), engine.indexOf('\nlet current'));
registerHooks({ load(url, context, next) {
  let source;
  if (url.endsWith('?raw')) source = `export default ${JSON.stringify(readFileSync(new URL(url), 'utf8'))};`;
  if (url.endsWith('/src/engine.js')) source = `import * as THREE from 'three';
    export const camera = new THREE.PerspectiveCamera(42, 1180 / 820, 0.1, 500);
    export const post = { tier: 'medium' };
    export const ease = new Proxy({}, { get: () => (x) => x });
    export const animate = async (ms, fn) => { for (const t of [0, 0.5, 1]) fn(t); };
    export const wait = () => new Promise(setImmediate);
    export const hop = async () => {};
    export const shakeNo = () => {};
    export const addSkyAndLights = () => {};
    ${stage}`;
  if (url.endsWith('/src/audio.js')) source = `export const say = async () => {}, hush = () => {}, sfx = new Proxy({}, { get: () => () => {} });`;
  if (url.endsWith('/src/ui.js')) source = `
    export const badges = { get: () => ({}), add: () => ({}) };
    export const missionHud = () => {}, bubble = () => {}, hideBubble = () => {}, nudgeBubble = () => {};
    export const setProgress = () => {}, setRounds = () => {}, celebrate = () => {};`;
  return source ? { format: 'module', source, shortCircuit: true } : next(url, context);
} });

const { CONFIG } = await import('../src/config.js');
const { NameMission } = await import('../src/scenes/name.js');
const { ConesMission } = await import('../src/scenes/cones.js');
const { DeliveryMission } = await import('../src/scenes/delivery.js');

const settle = async (n = 20) => { for (let i = 0; i < n; i++) await new Promise(setImmediate); };
const game = { home() {}, startMission() {} };

/** The mission of a level with its first round asked. */
const start = async (level, make) => {
  CONFIG.level = level;
  const s = new make(game);
  s.build();
  s.collect();
  const round = s.round(0);
  for (let i = 0; i < 400 && !s.learn.current; i++) { s.update(0.05, i * 0.05); await settle(1); }
  assert.ok(s.learn.current, 'the question was asked');
  return { s, round };
};

const freed = (textures) => {
  const gone = new Set();
  for (const t of textures) t.addEventListener('dispose', () => gone.add(t));
  return () => textures.filter((t) => !gone.has(t)).length;
};
const mapsUnder = (roots) => {
  const maps = [];
  for (const root of roots) root.traverse((o) => { if (o.material?.map) maps.push(o.material.map); });
  return maps;
};
const leave = (s) => { s.alive = false; s.exit(); };
const tap = (o) => o.userData.onTap(o);

test('leaving the syllable train frees its blocks, faint syllables and word cards, also from an earlier word', async () => {
  const { s, round } = await start(11, NameMission);
  const face = () => s.card.userData.face.material.map;
  const made = [face()];
  tap(s.card);
  await settle();
  made.push(face(), ...mapsUnder([...s.blocks, ...s.ghosts.filter(Boolean)]));
  const kept = freed(made);
  while (s.learn.current) { await tap(s.blocks.find((b) => b.userData.choice === s.last && b.userData.onTap)); await settle(); }
  await round;
  s.round(1);
  await settle();
  assert.ok(s.blocks.every((b) => !made.includes(b.children[0].material.map)), 'the first word\'s blocks have left');
  leave(s);
  assert.equal(kept(), 0);
});

test('leaving "which train is hers?" frees the name boards of the trains that drove off', async () => {
  const { s, round } = await start(3, NameMission);
  const trains = [...s.trains];
  const left = freed(mapsUnder(trains.map((t) => t.userData.board)));
  await tap(trains.find((t) => t.userData.word === s.last));
  await round;
  await settle();
  assert.ok(trains.every((t) => !t.parent), 'they drove off');
  leave(s);
  assert.equal(left(), 0);
});

test('a cone sign with its counted dots is freed once the cone has left the road', async () => {
  const { s, round } = await start(1, ConesMission);
  const cone = s.tappables.find((c) => c.userData.num === s.last);
  const face = cone.userData.sign.material[4];
  const lit = [], gone = new Set();
  let map = face.map;
  Object.defineProperty(face, 'map', { get: () => map, set: (t) => { map = t; lit.push(t); t.addEventListener('dispose', () => gone.add(t)); } });
  await tap(cone);
  await round;
  assert.ok(lit.length > 0, 'the dots lit up');
  assert.ok(!cone.parent, 'the cone left');
  assert.deepEqual(lit.filter((t) => !gone.has(t)), []);
});

test('leaving the post office frees the picture of a parcel that shrank away', async () => {
  const { s, round } = await start(1, DeliveryMission);
  const parcels = [...s.tappables].filter((o) => o.userData.letter);
  const left = freed(parcels.map((p) => p.children[0].material[4].map));
  await tap(parcels.find((p) => p.userData.letter === s.last));
  await round;
  await settle();
  assert.ok(parcels.some((p) => !p.parent), 'a parcel left');
  leave(s);
  assert.equal(left(), 0);
});
