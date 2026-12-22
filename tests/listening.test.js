import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';

// She hears what is said to her: her own quick taps do not start a line over or talk over it.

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

// A voice like audio.js: one line at a time, a newer one cuts it, and a line ends only when it has been said.
const voice = globalThis.__voice = {
  lines: [],
  now: null,
  say(segments) {
    this.stop();
    const line = { text: [segments].flat().filter(Boolean).join(' '), cut: false };
    const ended = new Promise((end) => { line.end = end; });
    this.lines.push(line);
    this.now = line;
    return ended;
  },
  stop() { const line = this.now; if (!line) return; this.now = null; line.cut = true; line.end(); },
  finish() { const line = this.now; this.now = null; line.end(); },
};

const engine = readFileSync(new URL('../src/engine.js', import.meta.url), 'utf8');
const stage = engine.slice(engine.indexOf('export class Stage'), engine.indexOf('\nlet current'));
registerHooks({ load(url, context, next) {
  let source;
  if (url.endsWith('?raw')) source = `export default ${JSON.stringify(readFileSync(new URL(url), 'utf8'))};`;
  if (url.endsWith('/src/engine.js')) source = `import * as THREE from 'three';
    export const camera = new THREE.PerspectiveCamera(42, 1180 / 820, 0.1, 500);
    export const post = { tier: 'medium' };
    export const ease = new Proxy({}, { get: () => (x) => x });
    export const animate = async (ms, fn) => { for (const t of [0, 0.25, 0.5, 0.75, 1]) fn(t); };
    export const wait = () => (globalThis.__held ? new Promise(() => {}) : new Promise(setImmediate));
    export const hop = async () => {};
    export const shakeNo = () => {};
    export const addSkyAndLights = () => {};
    ${stage}`;
  if (url.endsWith('/src/world/portrait.js')) source = `export const portrait = () => ({ texture: null, dispose: () => {} });`;
  if (url.endsWith('/src/audio.js')) source = `export const say = (s) => globalThis.__voice.say(s);
    export const hush = () => globalThis.__voice.stop(); export const sfx = new Proxy({}, { get: () => () => {} });`;
  if (url.endsWith('/src/ui.js')) source = `
    export const badges = { get: () => ({}), add: () => ({}) };
    export const missionHud = () => {};
    export const bubble = (options) => { globalThis.__bubble = options; };
    export const hideBubble = () => {};
    export const nudgeBubble = () => { globalThis.__bounces++; };
    export const setProgress = () => {};
    export const setRounds = () => {};
    export const celebrate = () => {};
    export const liftPanel = () => new Proxy({}, { get: () => () => {} });`;
  return source ? { format: 'module', source, shortCircuit: true } : next(url, context);
} });

const { CONFIG } = await import('../src/config.js');
const { T } = await import('../src/lang/pl.js');
const { getSession, startSession } = await import('../src/session/session.js');
const { LookoutMission } = await import('../src/scenes/lookout.js');

const flush = async () => { for (let i = 0; i < 5; i++) await new Promise(setImmediate); };
const until = async (predicate, what) => {
  for (let i = 0; i < 200; i++) { if (predicate()) return; await flush(); }
  assert.fail(`never reached: ${what}`);
};
const heard = async () => { voice.finish(); await flush(); };
const said = (line) => [line].flat().join(' ');
const started = (from) => voice.lines.slice(from).map((l) => l.text);
const tapBubble = async () => { globalThis.__bubble.onTap(); await flush(); };

async function lookout(t, level) {
  Object.assign(globalThis, { __held: false, __bounces: 0 });
  Object.assign(voice, { lines: [], now: null });
  CONFIG.level = level;
  startSession();
  const s = new LookoutMission({ home() {}, startMission() {} });
  s.build(); s.collect();
  await s.landed;
  t.after(() => { s.alive = false; s.exit(); voice.stop(); });
  return s;
}

/** The first ride of `level`, its story and its question heard to the end. */
async function firstRide(t, level = 3) {
  const s = await lookout(t, level);
  s.round(0);
  await flush();
  await heard();
  await until(() => voice.now, 'the question');
  await heard();
  return s;
}
const wrongFloor = async (s) => { s.onPress(s.last === 1 ? 2 : 1); await flush(); };

test('a tap on the bubble while a line is being said lets it finish and only bounces; once quiet, it says the question again', async (t) => {
  const s = await lookout(t, 3);
  s.round(0);
  await flush();
  for (const what of ['the story', 'the question']) {
    const line = voice.now, lines = voice.lines.length, bounces = globalThis.__bounces;
    await tapBubble();
    assert.deepEqual([started(lines), line.cut, globalThis.__bounces - bounces], [[], false, 1], what);
    await heard();
  }
  const lines = voice.lines.length;
  await tapBubble();
  assert.deepEqual(started(lines), [said(T.kittenWhere())]);
});

test('a tap on the bubble during the "no" does not start the question over it', async (t) => {
  const s = await firstRide(t);
  await wrongFloor(s);
  const no = voice.now, lines = voice.lines.length;
  assert.match(no.text, /^Nie/);
  await tapBubble();
  assert.deepEqual([started(lines), no.cut], [[], false]);
});

test('a tap that only bounced is not logged as help or as a replay; a tap that repeats the question is', async (t) => {
  for (const [repeats, expected] of [[false, { assistLevel: 0, replays: 0 }], [true, { assistLevel: 1, replays: 1 }]]) {
    const s = await lookout(t, 3);
    s.round(0);
    await flush();
    await heard();
    if (repeats) await heard();
    await tapBubble();
    s.onPress(s.last);
    await flush();
    assert.deepEqual({ assistLevel: s.answers[0].assistLevel, replays: getSession().recentQuestions.at(-1).replays }, expected);
  }
});

test('the die bubble lets "Dotknij kostki!" and the number on the die finish', async (t) => {
  const s = await lookout(t, 7);
  s.round(0);
  await flush();
  const unbroken = async (what) => {
    const line = voice.now, lines = voice.lines.length;
    await tapBubble();
    assert.deepEqual([started(lines), line.cut], [[], false], what);
    await heard();
  };
  assert.ok(voice.now.text.endsWith(said(T.diceTap())));
  await unbroken('the story and "Dotknij kostki!"');
  const lines = voice.lines.length;
  await tapBubble();
  assert.deepEqual(started(lines), [said(T.diceTap())], 'once quiet, it says it again');
  await heard();
  const die = s.die;
  die.userData.onTap(die);
  await until(() => voice.now, 'the number on the die');
  await unbroken('the number');
});
