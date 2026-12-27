import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { CONFIG } from '../src/config.js';
import { clipKey } from '../src/voice-key.js';
import { SEA_FACTS, SEA_LINES, SEA_NAMES, allSegments } from '../src/lang/pl.js';
import { SEA_ORDER, BAY_LAYOUT } from '../src/levels/sea.js';

// The real map, the real pictures and the real voice code on one clock that only play() moves, without a WebGL context,
// a page or an audio device.
const noop = () => {};
let clock = 0, jobs = [];
performance.now = () => clock * 1000;
globalThis.setTimeout = (fn, ms = 0) => { const job = { fn, at: clock + ms / 1000 }; jobs.push(job); return job; };
globalThis.clearTimeout = (job) => { jobs = jobs.filter((x) => x !== job); };
const settle = async () => { for (let i = 0; i < 12; i++) await new Promise(setImmediate); };

const touches = new Set(); // who hears a finger anywhere on the screen
globalThis.window = { addEventListener: (event, fn) => event === 'pointerdown' && touches.add(fn), removeEventListener: (event, fn) => touches.delete(fn) };
globalThis.location = { search: '' };
globalThis.innerWidth = 1366;
globalThis.innerHeight = 1024;
globalThis.localStorage = { getItem: () => null, setItem: noop };
let parentReads = false; // the grown-ups' page is open
const looks = new Set(); // who hears that the page is hidden or shown
globalThis.document = { hidden: false, querySelector: (q) => (q === '.parent-view' && parentReads ? {} : null), addEventListener: (event, fn) => looks.add(fn), removeEventListener: (event, fn) => looks.delete(fn), createElement() {
  const canvas = { width: 0, height: 0 };
  const gradient = () => ({ addColorStop: noop });
  const ctx = new Proxy({ canvas, createRadialGradient: gradient, createLinearGradient: gradient, measureText: () => ({ width: 30 }) }, { get: (o, k) => k in o ? o[k] : noop });
  canvas.getContext = () => ctx;
  return canvas;
} };
const recorded = new Map([...Object.values(SEA_FACTS).flat(), ...SEA_LINES.more].map((line) => [`/voice/${clipKey(line, CONFIG)}.mp3`, line]));
globalThis.fetch = async (url) => (url.endsWith('manifest.json')
  ? { ok: true, json: async () => ({ clips: [...recorded.keys()].map((file) => file.slice(7, -4)) }) }
  : { ok: true, arrayBuffer: async () => recorded.get(url) });
const engine = readFileSync(new URL('../src/engine.js', import.meta.url), 'utf8');
const stage = engine.slice(engine.indexOf('export class Stage'), engine.indexOf('\nlet current'));
registerHooks({ load(url, context, next) {
  let source;
  if (url.endsWith('?raw')) source = `export default ${JSON.stringify(readFileSync(new URL(url), 'utf8'))};`;
  if (url.endsWith('/src/engine.js')) source = `import * as THREE from 'three';
    export const camera = new THREE.PerspectiveCamera(42, 1366 / 1024, 0.1, 500);
    export const renderer = { domElement: { getBoundingClientRect: () => ({ left: 0, top: 0, width: innerWidth, height: innerHeight }) }, info: { autoReset: true, render: { calls: 0 }, reset() {} }, getRenderTarget() { return null; }, setRenderTarget() {}, render() {} };
    export const ease = { inOut: (x) => x, linear: (x) => x, out: (x) => x };
    export const animate = (ms, fn) => new Promise((done) => setTimeout(() => { fn(1); done(); }, ms));
    export const hop = async () => {}; export const wait = async () => {};
    ${stage}`;
  if (url.endsWith('/src/ui.js')) source = 'export const badges = { get: () => ({}) }; export const spaceHud = (opts) => { globalThis.__hud = opts; globalThis.__card = 1; return { fact(i) { globalThis.__card = i; }, remove() {} }; }; export const boatHud = () => ({ start() {}, remove() {} });';
  if (url.endsWith('/src/session/session.js')) source = 'import { createSession } from "./director.js"; const s = createSession(1); export const getSession = () => s; export const seasonNow = () => "summer"; export const checkAttention = () => "ok";';
  if (url.endsWith('/src/fx/transition.js')) source = 'export const pawWipe = async (swap) => { await swap(); };';
  return source ? { format: 'module', source, shortCircuit: true } : next(url, context);
} });
const { Bay } = await import('../src/scenes/bay.js');
const { SEA_SHOWS, FRAME, LAMP_AT, FLASHES, BEND, seaBend, lowestSlope, GULL_DOES, ARMS, WALL_AT, BOAT_NAMES } = await import('../src/world/sea-facts.js');
const { LEVELS, ALL_LETTERS } = await import('../src/levels/data.js');
const { camera } = await import('../src/engine.js');

/** The camera as the engine sets it (frameCamera). */
function look(s) {
  const { pos, look: at, minWidth } = s.view, back = pos.clone().sub(at);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  back.setLength(Math.max(back.length(), minWidth / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect)));
  camera.position.copy(at).add(back);
  camera.lookAt(at);
  camera.updateMatrixWorld(true);
  s.scene.updateMatrixWorld(true);
}
async function play(s, seconds, step = 0.1) {
  for (let left = seconds; left > 0.0001; left -= step) {
    clock += step;
    for (const job of jobs.filter((x) => x.at <= clock + 1e-6)) { clearTimeout(job); job.fn(); }
    await settle();
    s.tick(step, clock);
    look(s);
  }
}
async function land(s, kind) {
  if (kind === 'island') s.suggested = null; // (when home is the idea, the boat goes straight home)
  s.tapStop(kind);
  for (let i = 0; i < 900 && !(s.visiting === kind && !s.cameraMove); i++) await play(s, 0.05, 0.05);
  assert.equal(s.visiting, kind);
}
function open() { const s = new Bay({ hub() {}, startMission() {} }); s.enter(); s.collect(); return s; }
const seen = (root) => { const all = []; root.traverseVisible((o) => { if (o.isMesh || o.isSprite) all.push(o); }); return new Set(all); };
const same = (a, b) => a.size === b.size && [...a].every((o) => b.has(o));
const all = Object.entries(SEA_SHOWS).flatMap(([kind, shows]) => Object.keys(shows).map((fact) => [kind, +fact]));
const where = (o) => o.getWorldPosition(new THREE.Vector3());

/** One picture on its own, moved to any second. */
function picture(kind, fact) {
  const show = SEA_SHOWS[kind][fact]({ r: BAY_LAYOUT[kind].r, copy: () => new THREE.Group() }), data = show.userData;
  return Object.assign({ show, to(t) { data.move(t); show.updateMatrixWorld(true); return data; } }, { data });
}

test('every sea stop has a title, its name and three facts, all of them on the recording list', () => {
  const segments = allSegments(LEVELS, ALL_LETTERS);
  for (const kind of SEA_ORDER) {
    assert.equal(SEA_FACTS[kind].length, 4, kind);
    assert.ok(SEA_NAMES[kind], kind);
    for (const line of SEA_FACTS[kind]) assert.ok(segments.includes(line), line);
  }
});

test('every picture belongs to a fact, and the only facts without one are those the stop itself shows', () => {
  for (const [kind, fact] of all) assert.ok(SEA_FACTS[kind]?.[fact] && fact >= 1, `${kind} ${fact}: no such fact`);
  const bare = SEA_ORDER.flatMap((kind) => [1, 2, 3].filter((fact) => !SEA_SHOWS[kind]?.[fact]).map((fact) => SEA_FACTS[kind][fact]));
  assert.deepEqual(bare, ['Foka odpoczywa na kamieniu.', 'W porcie łódki odpoczywają.']);
});

test('a picture comes with its fact, leaves with it, and the map comes back whole', async () => {
  const s = open(), before = Object.fromEntries(SEA_ORDER.map((kind) => [kind, seen(s.bodies[kind])]));
  for (const kind of SEA_ORDER) {
    await land(s, kind);
    await play(s, 5);
    for (let fact = 1; fact <= 3; fact++) {
      if (fact > 1) { __hud.onNext(); await settle(); }
      await play(s, 1);
      assert.equal(__card, fact, `${kind}: the card is on another fact`);
      assert.equal(s.frame.children.length, SEA_SHOWS[kind]?.[fact] ? 1 : 0, `${kind} ${fact}`);
    }
    s.backToMap();
    await play(s, 2);
    assert.equal(s.state, 'waiting', kind);
    assert.equal(s.frame.children.length, 0, `${kind}: its picture is left over`);
  }
  for (const kind of SEA_ORDER) assert.ok(same(seen(s.bodies[kind]), before[kind]), `${kind} did not come back whole`);
  s.exit();
});

test('on every iPad a framed picture stands between the name and the card, and in front of the water', async () => {
  for (const { w, h, name, card } of [{ w: 1366, h: 1024, name: 100, card: 809 }, { w: 1180, h: 820, name: 80, card: 648 }, { w: 1024, h: 1366, name: 141, card: 1112 }]) {
    globalThis.innerWidth = w; globalThis.innerHeight = h;
    const s = open();
    for (const kind of SEA_ORDER) {
      const fact = [1, 2, 3].find((i) => SEA_SHOWS[kind][i] && SEA_SHOWS[kind][i]({ r: 3, copy: () => new THREE.Group() }).userData.framed);
      await land(s, kind);
      await play(s, 5);
      for (let i = 1; i < fact; i++) { __hud.onNext(); await settle(); }
      await play(s, 1);
      for (const [x, y] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
        const p = s.frame.localToWorld(new THREE.Vector3(x * FRAME.width / 2, y * FRAME.height / 2, 0));
        assert.ok(p.y > -0.3, `${kind} at ${w}x${h}: the frame dips into the sea`);
        p.project(camera);
        const px = (1 + p.x) / 2 * w, py = (1 - p.y) / 2 * h;
        assert.ok(px >= 0 && px <= w && py >= name - 2 && py <= card + 2, `${kind} at ${w}x${h}: a corner at ${px.toFixed(0)}, ${py.toFixed(0)}`);
      }
      s.backToMap();
      await play(s, 2);
    }
    s.exit();
  }
  globalThis.innerWidth = 1366; globalThis.innerHeight = 1024;
});

test('the boat sails all the way round the island', () => {
  const p = picture('island', 1), turns = new Set();
  for (let t = 0; t < 20; t += 0.1) { p.to(t); p.show.traverse((o) => { if (o.userData.pane) { const at = where(o); turns.add(Math.floor((Math.atan2(at.z, at.x) + Math.PI) / (Math.PI / 4)) % 8); } }); }
  assert.equal(turns.size, 8);
});

test('the boat keeps between the red buoys and the green ones, clear of every rock', () => {
  const p = picture('buoy', 1), { r } = BAY_LAYOUT.buoy;
  for (let t = 0.5; t < 7.5; t += 0.1) {
    const { boat, rocks, buoys } = p.to(t);
    for (const o of [...rocks, ...buoys]) assert.ok(Math.hypot(o.position.x - boat.position.x, o.position.z - boat.position.z) > 0.3 * r, `at ${t.toFixed(1)} s`);
  }
});

test('the chain always joins the buoy to its block', () => {
  const p = picture('buoy', 2), m = new THREE.Matrix4(), first = new THREE.Vector3(), last = new THREE.Vector3();
  for (let t = 0; t < 9; t += 0.25) {
    const { links, foot, buoy } = p.to(t);
    links.getMatrixAt(0, m); first.setFromMatrixPosition(m);
    links.getMatrixAt(links.count - 1, m); last.setFromMatrixPosition(m);
    assert.ok(first.distanceTo(foot) < 0.12, `${t} s: off its block`);
    assert.ok(Math.hypot(last.x - buoy.position.x, last.y - buoy.position.y) < 0.24, `${t} s: off its buoy`);
  }
});

test('she stands in the shallow water: over her feet, under her waist', () => {
  const { girl, level } = picture('shallows', 1).to(6), box = new THREE.Box3().setFromObject(girl, true);
  const wet = (level - box.min.y) / (box.max.y - box.min.y);
  assert.ok(wet > 0.04 && wet < 0.4, `${(wet * 100).toFixed(0)}% of her is under the water`);
});

test('the water dries up and the salt stays', () => {
  const p = picture('shallows', 3);
  const wide = (t) => { const { water } = p.to(t); return water.visible ? water.scale.x : 0; };
  assert.ok(wide(0.5) > wide(4) && wide(4) > wide(7));
  assert.ok(p.to(7.5).salt.visible);
});

test('the seal has its nose out of the water when it breathes, and is all under it when it dives', () => {
  const p = picture('seal', 3);
  let up = 0, down = 0;
  for (let t = 0; t < 12; t += 0.2) {
    const { seal, level, breathes } = p.to(t), head = where(seal.userData.parts.head).y;
    if (breathes(t) && breathes(t - 0.6) && breathes(t + 0.6)) { up++; assert.ok(head > level, `${t.toFixed(1)} s: it breathes under water`); }
    if (new THREE.Box3().setFromObject(seal, true).max.y < level) down++;
  }
  assert.ok(up > 3 && down > 5, `${up} moments up, ${down} down`);
});

test('one lighthouse flashes once, the other twice', () => {
  assert.equal(FLASHES.left.length, 1);
  assert.equal(FLASHES.right.length, 2);
  assert.ok(FLASHES.right[1] - FLASHES.right[0] > FLASHES.long, 'its two flashes run into one');
  assert.ok(LAMP_AT > 0);
});

test('light runs straight and the sea is round: the low tower does not reach the boat, the tall one does', () => {
  const p = picture('lighthouse', 3);
  assert.equal(p.to(1).sees(), false);
  assert.equal(p.to(8).sees(), true);
  for (const t of [1, 4, 8]) {
    const { ray } = p.to(t), slope = Math.tan(ray.rotation.z);
    for (let x = BEND.tower; x <= BEND.boat; x += 0.05) assert.ok(ray.position.y + slope * (x - BEND.tower) >= seaBend(x) - 0.002, `${t} s: the light goes through the sea`);
  }
  assert.ok(lowestSlope(0.9) < lowestSlope(0));
});

test('the gull flies, walks and swims, in the order of the words', () => {
  assert.deepEqual(GULL_DOES.map(([what]) => what), ['flies', 'walks', 'swims']);
  const p = picture('gulls', 2), middle = ([, a, b]) => p.to(12 * (a + b) / 2).gull;
  const flies = middle(GULL_DOES[0]); assert.ok(flies.userData.parts.wings[0].visible);
  const walks = middle(GULL_DOES[1]); assert.ok(!walks.userData.parts.wings[0].visible && walks.userData.parts.legs[0].visible);
  const swims = middle(GULL_DOES[2]); assert.ok(!swims.userData.parts.wings[0].visible && !swims.userData.parts.legs[0].visible);
});

test('the gull catches one fish and flies up with it', () => {
  const p = picture('gulls', 1);
  assert.ok(where(p.to(1).fish).y < p.data.level);
  assert.ok(where(p.to(5.4).fish).y > p.data.level + 0.1);
});

test('the crab goes sideways: it looks at her and never where it is going', () => {
  const p = picture('reef', 1), xs = [];
  for (let t = 0; t < 8; t += 0.2) {
    p.to(t);
    const crab = p.show.getObjectByProperty('name', 'crab') ?? [...p.show.children[0].children].find((o) => o.userData.step), way = new THREE.Vector3(0, 0, 1).applyQuaternion(crab.quaternion);
    assert.ok(way.z > 0.9, `${t.toFixed(1)} s: it turns`);
    xs.push(crab.position.x);
  }
  assert.ok(Math.max(...xs) - Math.min(...xs) > 1);
});

test('eight arms light up one after another, and then all eight are lit', () => {
  const p = picture('reef', 2), lit = (t) => p.to(t).skins.filter((m) => m.color.g > m.color.b).length;
  assert.equal(p.data.arms.length, 8);
  for (let n = 0; n <= 8; n++) assert.equal(lit(ARMS.first + ARMS.each * n - 0.05), n, `${n} arms`);
});

test('the big waves end at the breakwater and the boat behind it hardly moves', () => {
  const { wave } = picture('port', 2).data, swing = (x) => { const ys = Array.from({ length: 80 }, (_, i) => wave(x, i * 0.1)); return Math.max(...ys) - Math.min(...ys); };
  assert.ok(swing(WALL_AT + 0.9) > 4 * swing(WALL_AT - 0.9), `${swing(WALL_AT + 0.9)} outside, ${swing(WALL_AT - 0.9)} inside`);
});

test('three boats, three names', () => {
  assert.equal(new Set(BOAT_NAMES.map(([name]) => name)).size, 3);
});
