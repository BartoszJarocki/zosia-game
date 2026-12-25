import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';

const noop = () => {};
globalThis.window = { addEventListener: noop, removeEventListener: noop };
globalThis.location = { search: '' };
globalThis.document = { createElement() {
  const canvas = { width: 0, height: 0 };
  const ctx = new Proxy({ canvas, createRadialGradient: () => ({ addColorStop: noop }), createLinearGradient: () => ({ addColorStop: noop }), measureText: () => ({ width: 30 }) }, { get: (o, k) => k in o ? o[k] : noop });
  canvas.getContext = () => ctx;
  return canvas;
} };
const saved = new Map();
globalThis.localStorage = { getItem: (k) => saved.get(k), setItem: (k, v) => saved.set(k, v) };
globalThis.__lines = [];

const engine = readFileSync(new URL('../src/engine.js', import.meta.url), 'utf8');
const stage = engine.slice(engine.indexOf('export class Stage'), engine.indexOf('\nlet current'));
registerHooks({ load(url, context, next) {
  let source;
  if (url.endsWith('?raw')) source = `export default ${JSON.stringify(readFileSync(new URL(url), 'utf8'))};`;
  if (url.endsWith('/src/engine.js')) source = `import * as THREE from 'three';
    export const camera = new THREE.PerspectiveCamera(42, 1180 / 820, 0.1, 500);
    export const renderer = {};
    export const post = { tier: 'medium' };
    export const ease = { inOut: (x) => x, linear: (x) => x, out: (x) => x };
    export const animate = async (ms, fn) => {
      for (const t of [0, 0.25, 0.5, 0.75, 1]) fn(t);
    };
    export const wait = (ms) => globalThis.__wait?.(ms) ?? new Promise(setImmediate);
    export const hop = async (obj) => { globalThis.__hops.push(obj.userData.place); }; 
    export const shakeNo = () => {};
    export const addSkyAndLights = () => {};
    ${stage}`;
  // while __held, a line is still being said until a newer one (or hush) cuts it
  if (url.endsWith('/src/audio.js')) source = `export const hush = () => { globalThis.__cut?.(); globalThis.__cut = null; };
    export const say = (s) => { globalThis.__lines.push(...[s].flat()); hush();
      return globalThis.__held ? new Promise((end) => { globalThis.__cut = end; }) : Promise.resolve(); };
    export const unlockAudio = () => {}; export const sfx = new Proxy({}, { get: () => () => {} });`;
  if (url.endsWith('/src/ui.js')) source = `
    export const spaceHud = () => {}; export const launchHud = () => {};
    const earned = {};
    export const badges = { get: () => earned, add: (kind) => { earned[kind] = (earned[kind] || 0) + 1; return earned; } };
    export const missionHud = (options) => { globalThis.__hud = options; globalThis.__progress = []; globalThis.__celebration = null; };
    export const bubble = (options) => { globalThis.__bubble = options; };
    export const hideBubble = () => {};
    export const nudgeBubble = () => {};
    export const setProgress = (n) => globalThis.__progress.push(n);
    export const setRounds = () => {};
    export const celebrate = (options) => { globalThis.__celebration = options; };`;
  if (url.endsWith('/src/audio.js')) source += ' export const preload = async () => {}, atHand = () => true;';
  return source ? { format: 'module', source, shortCircuit: true } : next(url, context);
} });

const { BinocularsMission } = await import('../src/scenes/binoculars.js');
const { SEA_THINGS, SEA_QUIZ } = await import('../src/levels/binoculars.js');
const { questionFor, visitQuestion } = await import('../src/levels/telescope.js');
const { EASIER } = await import('../src/levels/easier.js');
const { CONFIG } = await import('../src/config.js');
const { LEVELS } = await import('../src/levels/data.js');
const { SEA_THING_NAMES, SEA_THING_FEATURES, T, allSegments } = await import('../src/lang/pl.js');
const { ALL_LETTERS } = await import('../src/levels/data.js');
const { startSession, getSession } = await import('../src/session/session.js');
const { optimizeScene } = await import('../src/fx/optimize.js');
const flush = () => new Promise(setImmediate);
/** Past the end of the fact about her last answer and the breath after it: the next question is being asked. */
const toQuestion = async () => { await flush(); await flush(); };
const stop = (s) => { s.alive = false; s.exit(); };
const scene = (level) => {
  CONFIG.level = level;
  Object.assign(getSession(), { told: [], begun: [] }); // (each test hears the facts from the first)
  globalThis.__lines = [];
  globalThis.__hops = [];
  globalThis.__held = false;
  const s = new BinocularsMission({});
  s.build(); s.collect(); optimizeScene(s.scene);
  return s;
};

const things = Object.keys(SEA_THINGS);
const right = (s) => s.choices.find((o) => o.userData.place === s.last);

test('every thing has a name, a question of its own and lines on the recording list', () => {
  const segments = allSegments(LEVELS, ALL_LETTERS);
  for (const kind of things) {
    for (const line of [...T.binocularsName(kind), ...T.binocularsThis(kind), ...T.binocularsFeature(kind)]) assert.ok(segments.includes(line), line);
    assert.ok(T.binocularsFact(kind, null).length === 1, kind);
  }
  assert.deepEqual(Object.keys(SEA_THING_NAMES).sort(), [...things].sort());
  assert.deepEqual(Object.keys(SEA_THING_FEATURES).sort(), [...things].sort());
});

test('no question has a second right answer among its choices', () => {
  const alsoTrue = { buoy: ['lighthouse'], lighthouse: ['buoy'] };
  for (const level of LEVELS.binoculars.flatMap((l) => [l, EASIER.binoculars(l)])) for (const item of level.pool) for (let i = 0; i < 100; i++) {
    const q = questionFor(level, item, Math.random, SEA_QUIZ);
    assert.equal(new Set(q.options).size, level.choices);
    assert.ok(q.options.includes(item));
    assert.equal(q.skill, 'sea');
    if (level.ask === 'feature') assert.ok(!q.options.some((k) => alsoTrue[item]?.includes(k)), `${item} beside ${q.options}`);
  }
});

test('a fact never gives the next answer away', () => {
  const words = { buoy: /drogę/, seal: /na brzuchu/, lighthouse: /świeci|światło|z daleka/, gull: /latać/, boat: /W porcie/, crab: /bokiem/, octopus: /osiem/, coral: /krzaczek/, shell: /Fale przynoszą/ };
  for (const about of things) for (const next of things) for (let told = [], n = 0; n < 4; n++) {
    const [line] = T.binocularsFact(about, next, told);
    if (!line) break;
    assert.doesNotMatch(line, words[next], `after ${about}, before ${next}: ${line}`);
    told.push(line);
  }
});

test('the last question is about something at a stop she has visited', () => {
  const level = LEVELS.binoculars[3];
  for (const [stop, from] of [['reef', ['crab', 'octopus', 'coral']], ['port', ['boat']], ['shallows', ['shell']], ['island', ['shell']], ['gulls', ['gull']]]) {
    const q = visitQuestion(level, { [stop]: 1 }, {}, Math.random, null, SEA_QUIZ);
    assert.ok(from.includes(q.target), `${stop}: ${q.target}`);
    assert.equal(q.ask, 'feature');
  }
  assert.equal(visitQuestion(level, { mars: 1 }, {}, Math.random, null, SEA_QUIZ), null, 'a visit in space is no visit at sea');
});

test('at every level she finds what she is asked for, big enough for a finger and all inside the glasses', async () => {
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 500);
  for (let level = 1; level <= LEVELS.binoculars.length; level++) {
    startSession();
    const s = scene(level);
    const run = s.round(0);
    await toQuestion();
    assert.equal(s.choices.length, s.L.choices);
    assert.ok(right(s), 'the right thing is among them');
    for (const [w, h] of [[1180, 820], [820, 1180], [1024, 1366]]) {
      camera.aspect = w / h; camera.updateProjectionMatrix();
      camera.position.set(0, 0, Math.max(22, s.view.minWidth / (2 * Math.tan(Math.PI * 21 / 180) * camera.aspect))); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(true);
      s.scene.updateMatrixWorld(true);
      const spots = s.choices.map((o) => {
        const c = o.getWorldPosition(new THREE.Vector3()), edge = c.clone().add(new THREE.Vector3(1.28 * o.scale.x, 0, 0)).project(camera), mid = c.clone().project(camera);
        return { x: (1 + mid.x) / 2 * w, y: (1 - mid.y) / 2 * h, r: (edge.x - mid.x) / 2 * w };
      });
      for (const [i, a] of spots.entries()) {
        assert.ok(a.r * 2 >= 120, `${w}x${h}: ${(a.r * 2).toFixed(0)} px`);
        assert.ok(a.x - a.r > 0 && a.x + a.r < w && a.y - a.r > 0 && a.y + a.r < h, `${w}x${h}: off the screen`);
        for (const b of spots.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > a.r + b.r, `${w}x${h}: two pads touch`);
      }
    }
    void run;
    stop(s);
  }
});

test('every thing stands in front of its pad, inside its rim, and the pad in front of the view', () => {
  const s = scene(4);
  for (const kind of things) {
    const g = s.model(kind), pads = g.children.filter((o) => o.geometry?.type === 'CircleGeometry'), thing = g.children.at(-1), at = new THREE.Vector3();
    g.updateMatrixWorld(true);
    assert.equal(pads.length, 2, kind);
    for (const pad of pads) assert.ok(pad.position.z * s.radius(kind) > -2.4, `${kind}: its pad is behind the view (${pad.position.z.toFixed(2)})`);
    let far = 0;
    thing.traverseVisible((o) => {
      const p = o.isMesh && o.geometry.attributes.position;
      for (let i = 0; i < (p?.count ?? 0); i++) { at.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); far = Math.max(far, Math.hypot(at.x, at.y)); assert.ok(at.z > pads[1].position.z, `${kind} reaches through its pad`); }
    });
    assert.ok(far > 0.75 && far < 1.25, `${kind}: ${far.toFixed(2)} of a pad of 1.28`);
  }
  stop(s);
});

test('few draws, no shadows and no point lights', () => {
  const s = scene(4);
  for (const kind of things) s.place(kind, 1);
  let draws = 0;
  s.scene.traverseVisible((o) => { assert.ok(!o.isPointLight && !o.castShadow); if (o.isMesh || o.isSprite) draws++; });
  assert.ok(draws < 80, `${draws} draws with all nine things on screen`);
  stop(s);
});
