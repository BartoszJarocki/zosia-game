import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

// The rocket and the boat with the real map logic; every animation waits until the test plays it.
const root = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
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
} };
const saved = new Map();
globalThis.localStorage = { getItem: (key) => saved.get(key), setItem: (key, value) => saved.set(key, value) };
const anims = (globalThis.__anims = []);
const lines = (globalThis.__lines = []);
const inMemory = (globalThis.__memory = new Set()); // recordings loaded so far
const engine = readFileSync(root + '/src/engine.js', 'utf8');
const base = engine.slice(engine.indexOf('export class Stage'), engine.indexOf('\nlet current'));
registerHooks({ load(url, context, next) {
  let source;
  if (url.endsWith('?raw')) source = `export default ${JSON.stringify(readFileSync(new URL(url), 'utf8'))};`;
  if (url.endsWith('/src/engine.js')) source = `import * as THREE from 'three';
    export const camera = new THREE.PerspectiveCamera(42, 1180 / 820, 0.1, 500);
    export const renderer = { domElement: { getBoundingClientRect: () => ({ left: 0, top: 0, width: innerWidth, height: innerHeight }) }, info: { autoReset: true, render: { calls: 0 }, reset() {} }, getRenderTarget() { return null; }, setRenderTarget() {}, render() {} };
    export const ease = { inOut: (x) => x, linear: (x) => x, out: (x) => x };
    export const animate = (ms, fn) => new Promise((resolve) => globalThis.__anims.push({ ms, fn, resolve }));
    export const hop = async () => {}; export const wait = async () => {};
    ${base}`;
  if (url.endsWith('/src/audio.js')) source = 'export const say = (s) => { globalThis.__lines.push(...[s].flat()); return globalThis.__held?.([s].flat()[0]) ?? Promise.resolve(); }; export const hush = () => {}; export const unlockAudio = () => {}; export const sfx = new Proxy({}, { get: () => () => {} }); export const preload = async (s) => { if (!globalThis.__noClips) for (const x of s.flat()) globalThis.__memory.add(x); }; export const atHand = (s) => [s].flat().every((x) => globalThis.__memory.has(x));';
  if (url.endsWith('/src/ui.js')) source = `export const badges = { get: () => ({}) }; export const spaceHud = () => {};
    export const launchHud = ({ onNumber } = {}) => { globalThis.__tapNumber = onNumber; return { number(n) { globalThis.__number = n; }, start(fn) { globalThis.__start = fn; }, remove() {} }; };
    export const boatHud = () => ({ start(fn) { globalThis.__start = fn; }, remove() {} });`;
  if (url.endsWith('/src/session/session.js')) source = 'import { createSession } from "./director.js"; const s = globalThis.__session = createSession(1); export const getSession = () => s; export const seasonNow = () => "summer"; export const checkAttention = () => "ok";';
  if (url.endsWith('/src/fx/transition.js')) source = 'export const pawWipe = async (swap) => { await swap(); };';
  return source ? { format: 'module', source, shortCircuit: true } : next(url, context);
} });
const { Space, ROAD_ORDER } = await import(root + '/src/scenes/space.js');
const { Bay } = await import(root + '/src/scenes/bay.js');
const { SEA_ORDER } = await import(root + '/src/levels/sea.js');
const flush = async () => { for (let i = 0; i < 5; i++) await new Promise(setImmediate); };
/** Play an animation from `from` to `to` (0..1) in twenty steps; at 1 it ends. */
const play = (a, from = 0, to = 1) => { for (let i = 0; i <= 20; i++) a.fn(from + (to - from) * i / 20); if (to === 1) a.resolve(); };
/** Play every animation the scene starts until it waits for her. Returns the length of each. */
const settle = async () => {
  const ms = [];
  for (let i = 0; i < 40; i++) { await flush(); const a = anims.shift(); if (!a) break; ms.push(a.ms); play(a); }
  return ms;
};

test('the first trip of a session shows the whole launch; a later trip goes straight to START, quickly, to the map', async () => {
  const { createSession, firstTrip, noteTrip } = await import(root + '/src/session/director.js');
  const s = createSession(1);
  assert.equal(firstTrip(s, 'space'), true);
  noteTrip(s, 'space');
  assert.equal(firstTrip(s, 'space'), false);
  assert.equal(firstTrip(s, 'sea'), true, 'the boat has its own first trip');
  assert.equal(firstTrip(createSession(2), 'space'), true, 'a new session shows the launch again');

  for (const [Map, gear] of [[Space, 'Zakładamy kaski!'], [Bay, 'Zakładamy kamizelki!']]) {
    lines.length = 0; globalThis.__start = null;
    const first = new Map({ hub() {} }, { launch: true });
    first.enter();
    await settle();
    assert.ok(lines.includes(gear), `the first trip boards the crew: ${lines}`);
    assert.ok(globalThis.__start, 'then START');
    globalThis.__start();
    const firstLift = (await settle())[0];
    assert.equal(first.state, 'waiting');
    first.exit();

    lines.length = 0; globalThis.__start = null;
    const later = new Map({ hub() {} }, { launch: true });
    later.enter();
    await flush();
    assert.ok(globalThis.__start, 'a later trip offers START at once');
    assert.deepEqual(anims, [], 'nothing to watch before START');
    assert.ok(!lines.includes(gear), `no boarding again: ${lines}`);
    globalThis.__start();
    const lift = await settle();
    assert.equal(later.state, 'waiting', 'the map');
    assert.ok(lift[0] < firstLift && lift.reduce((a, b) => a + b, 0) <= 3000, `lift-off ${lift} ms`);
    assert.ok(!lines.includes('To nasza Ziemia!') && !lines.includes('Ziemia jest okrągła jak piłka.'));
    later.exit();
  }
});

test('a flight goes straight to the stop she tapped with one line, and a tap on another stop changes course', async () => {
  const started = [];
  const s = new Space({ startMission(kind) { started.push(kind); } });
  s.enter();
  await flush();
  const earth = ROAD_ORDER.indexOf('earth'), stars = ROAD_ORDER.indexOf('stars'), mars = ROAD_ORDER.indexOf('mars');
  assert.equal(s.routeIndex, earth);
  lines.length = 0;
  const trip = s.tapStop('stars');
  await flush();
  assert.equal(anims.length, 1, 'one glide');
  const glide = anims.shift();
  assert.ok(glide.ms <= 3000, `${glide.ms} ms to the far end of the road`);
  const path = [];
  for (let i = 0; i <= 10; i++) { glide.fn(i / 10); path.push(s.routeIndex); }
  assert.deepEqual(path.map((x, i) => i === 0 || x > path[i - 1]), path.map(() => true), 'never stops or turns back on the way');
  assert.equal(path.at(-1), stars);
  glide.resolve();
  assert.deepEqual(lines, ['Lecimy do gwiazd!'], 'one line, no stop named on the way');

  await settle();
  await trip;
  assert.equal(s.visiting, 'stars');
  assert.deepEqual(started, []);

  const back = new Space({ startMission(kind) { started.push(kind); } });
  back.enter();
  await flush();
  const toStars = back.tapStop('stars');
  await flush();
  const first = anims.shift();
  play(first, 0, 0.5);
  const midway = back.routeIndex;
  assert.ok(midway > mars, 'already past Mars');
  lines.length = 0;
  const toMars = back.tapStop('mars');
  await flush();
  assert.equal(anims.length, 1, 'a new course');
  const turn = anims.shift();
  play(first, 0.5, 1); // (the old glide moves nothing any more)
  assert.equal(back.routeIndex, midway);
  turn.fn(0);
  assert.equal(back.routeIndex, midway, 'it turns where it is');
  play(turn);
  assert.deepEqual(lines, ['Lecimy na Marsa!']);
  await settle();
  await Promise.all([toStars, toMars]);
  assert.equal(back.routeIndex, mars);
  assert.deepEqual(started, []);
  assert.equal(back.visiting, 'mars');
  assert.equal(lines[1], 'To jest Mars.');
  s.exit(); back.exit();
});

test('the way home is one glide from wherever the boat is', async () => {
  let home = 0;
  const s = new Bay({ hub() { home++; }, startMission() {} }, { at: SEA_ORDER.at(-1) });
  s.enter();
  await flush();
  lines.length = 0;
  const going = s.returnHome();
  const ms = [];
  for (let i = 0; i < 10 && !home; i++) { await flush(); const a = anims.shift(); if (a) { ms.push(a.ms); play(a); } }
  await going;
  assert.equal(home, 1);
  assert.equal(s.routeIndex, SEA_ORDER.indexOf('island'));
  assert.deepEqual(lines, ['Wracamy na wyspę!'], 'no stop named on the way');
  assert.ok(ms.reduce((a, b) => a + b, 0) <= 5000, `home in ${ms} ms`);
  s.exit();
});

const GEAR = 'Zakładamy kaski!', COUNT = 'Odliczamy! Pięć, cztery, trzy, dwa, jeden!', START = 'Naciśnij START!';
const NUMBERS = ['Pięć!', 'Cztery!', 'Trzy!', 'Dwa!', 'Jeden!'];
const AIR = 'W kosmosie nie ma powietrza, dlatego mamy kaski!';
const EARTH = 'To nasza Ziemia!', ROUND = 'Ziemia jest okrągła jak piłka.';
const LAUNCH = [GEAR, AIR, 'Wsiadamy do rakiety!', COUNT, START];

/** The rocket, the first time in a sitting. */
const rocket = ({ stored = true } = {}) => {
  globalThis.__session.launched = [];
  lines.length = 0;
  anims.length = 0;
  inMemory.clear();
  globalThis.__start = globalThis.__held = null;
  globalThis.__noClips = !stored;
  const s = new Space({ hub() {} }, { launch: true });
  s.enter();
  return s;
};
/** Play the launch until START is offered, in small steps; `during(ms)` may tap after each. Returns the animations' lengths. */
const toStart = async (during = () => {}) => {
  const ms = [];
  for (let i = 0; i < 40 && !globalThis.__start; i++) {
    await flush();
    const a = anims.shift();
    if (!a) continue;
    ms.push(a.ms);
    for (let k = 0; k <= 100; k++) { a.fn(k / 100); during(a.ms, k / 100); }
    a.resolve();
  }
  await flush();
  return ms;
};
const tap = (s, who) => s.tappables.find((o) => o === who).userData.onTap();
const helmetsOn = (s) => s.helmets.map((h) => h.position.y === 0);

test('left alone, she hears the launch in order and the helmets go on by themselves', async () => {
  const s = rocket();
  let aboard;
  globalThis.__held = (line) => { if (line === COUNT) aboard = !s.crew.visible; };
  await toStart();
  assert.deepEqual(lines, LAUNCH);
  assert.equal(aboard, true, 'the count waits until they are aboard');
  assert.deepEqual(helmetsOn(s), [true, true]);
  s.exit();
});

test('each helmet goes on under her tap, while "Zakładamy kaski!" is still being said', async () => {
  let release;
  const s = rocket();
  globalThis.__held = (line) => (line === GEAR ? new Promise((resolve) => { release = resolve; }) : undefined);
  await flush();
  assert.deepEqual(helmetsOn(s), [false, false], 'they wait for her');
  tap(s, s.pup);
  anims.splice(0).forEach((a) => play(a));
  assert.deepEqual(helmetsOn(s), [false, true], 'only the one she tapped');
  tap(s, s.pup);
  assert.equal(anims.length, 0, 'a second tap does not put it on again');
  tap(s, s.girl);
  anims.splice(0).forEach((a) => play(a));
  assert.deepEqual(helmetsOn(s), [true, true]);
  assert.deepEqual(lines, [GEAR], 'a tap says nothing over the line');
  release();
  await toStart();
  assert.deepEqual(lines, LAUNCH);
  s.exit();
});

test('a numeral she taps is said, and every number after it once: under her tap or by itself', async () => {
  for (const [how, tapping, heard] of [
    ['every numeral', () => true, NUMBERS],
    ['only the four', (n) => n === 4, NUMBERS.slice(1)],
    ['the last one', (n) => n === 1, NUMBERS.slice(4)],
  ]) {
    const s = rocket();
    let tapped = null;
    await toStart((ms) => {
      if (ms !== 6200 || tapped === globalThis.__number || !tapping(globalThis.__number)) return;
      tapped = globalThis.__number;
      globalThis.__tapNumber();
      globalThis.__tapNumber();
    });
    assert.deepEqual(lines, [...LAUNCH.slice(0, -1), ...heard, START], how);
    s.exit();
  }
});

test('the first launch of a sitting loads the five numbers as it begins', async () => {
  let ready;
  const s = rocket();
  globalThis.__held = (line) => { if (line === GEAR) ready = NUMBERS.filter((n) => inMemory.has(n)); };
  await toStart();
  assert.deepEqual(ready, NUMBERS);
  s.exit();
});

test('while a number is still loading a tap leaves the long line alone; once they are there, a tap says it', async () => {
  for (const [how, arrive, heard] of [
    ['they never come', () => {}, []],
    ['all but the last one', () => NUMBERS.slice(0, -1).forEach((n) => inMemory.add(n)), []],
    ['they come by the three', () => NUMBERS.forEach((n) => inMemory.add(n)), NUMBERS.slice(2)],
  ]) {
    const s = rocket({ stored: false });
    await toStart((ms) => {
      if (ms !== 6200) return;
      if (globalThis.__number === 3) arrive();
      if ([5, 3].includes(globalThis.__number)) globalThis.__tapNumber();
    });
    assert.deepEqual(lines, [...LAUNCH.slice(0, -1), ...heard, START], how);
    s.exit();
  }
});

test('tapping wildly skips nothing, says nothing twice and costs no time', async () => {
  const quiet = rocket();
  const watched = await toStart();
  quiet.exit();
  const s = rocket();
  const wild = await toStart(() => {
    for (const who of [s.girl, s.pup]) s.tappables.find((o) => o === who)?.userData.onTap();
    globalThis.__tapNumber();
  });
  assert.deepEqual(lines, [...LAUNCH.slice(0, -1), ...NUMBERS, START]);
  assert.deepEqual(wild.filter((ms) => ms > 1000), watched.filter((ms) => ms > 1000), 'the same walk and the same countdown');
  s.exit();
});

test('"Wsiadamy do rakiety!" follows a short line about the air; after a long one she sees the crew in the window and the count comes next', async (t) => {
  let release, now = 0;
  t.mock.method(performance, 'now', () => now);
  for (const [length, after] of [[3000, LAUNCH.slice(2)], [4000, LAUNCH.slice(2)], [4350, [COUNT, START]], [5500, [COUNT, START]]]) {
    now = 0;
    const s = rocket();
    globalThis.__held = (line) => (line === AIR ? new Promise((resolve) => { release = resolve; }) : undefined);
    await toStart();
    assert.equal(s.crew.visible, false, `${length}: aboard while the line is still said`);
    assert.equal(s.rocket.userData.window.material.map, s.portrait.texture, `${length}: and seen in the window`);
    assert.deepEqual(lines, [GEAR, AIR], `${length}: the line is not cut`);
    now = length;
    release();
    await toStart();
    assert.deepEqual(lines, [GEAR, AIR, ...after], `${length}`);
    s.exit();
  }
});

test('START waits until the last number she asked for has been heard', async () => {
  let release;
  const s = rocket();
  globalThis.__held = (line) => (line === 'Jeden!' ? new Promise((resolve) => { release = resolve; }) : undefined);
  await toStart((ms) => { if (ms === 6200 && globalThis.__number === 1) globalThis.__tapNumber(); });
  assert.equal(globalThis.__start, null);
  release();
  await toStart();
  assert.ok(globalThis.__start);
  s.exit();
});

test('after her first tap, each later number gives her a moment to tap it before it says itself', async () => {
  const s = rocket(), saidAt = {};
  await toStart((length, k) => {
    if (length !== 6200) return;
    const at = k * length;
    if (lines.at(-1) === COUNT && at > 500) globalThis.__tapNumber(); // she taps the five
    for (const line of NUMBERS.slice(1)) if (lines.includes(line)) saidAt[line] ??= at;
  });
  // the four comes on screen 2.2 s into the count, and each next number a second later
  NUMBERS.slice(1).forEach((line, i) => {
    const wait = saidAt[line] - (2200 + i * 1000);
    assert.ok(wait >= 300 && wait <= 600, `${line} said ${wait.toFixed(0)} ms after it came`);
  });
  s.exit();
});

test('both lines about Earth begin once it is big, the map waits for them, and then takes taps again', async () => {
  let release;
  const s = rocket();
  await toStart();
  lines.length = 0;
  globalThis.__held = (line) => (line === ROUND ? new Promise((resolve) => { release = resolve; }) : undefined);
  globalThis.__start();
  await flush();
  const climb = anims.shift(), heard = {};
  for (let k = 0; k <= 100; k++) {
    climb.fn(k / 100);
    await flush();
    for (const line of [EARTH, ROUND]) if (lines.includes(line)) heard[line] ??= { visible: s.launchEarth.visible, size: s.launchEarth.scale.x };
  }
  assert.deepEqual(lines, ['Start! Lecimy!', EARTH, ROUND]);
  for (const line of [EARTH, ROUND]) assert.ok(heard[line].visible && heard[line].size >= 0.5, `${line} at size ${heard[line].size}`);
  climb.resolve();
  await settle();
  assert.equal(s.state, 'launch', 'the last line is still being said');
  release();
  await settle();
  assert.equal(s.state, 'waiting');
  assert.ok(s.tappables.includes(s.bodies.mars) && !s.tappables.includes(s.girl), 'the stops, not the crew');
  s.exit();
});
