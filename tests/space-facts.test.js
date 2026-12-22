import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';

const noop = () => {};
globalThis.window = { addEventListener: noop, removeEventListener: noop };
globalThis.location = { search: '' };
globalThis.innerWidth = 1366;
globalThis.innerHeight = 1024;
globalThis.localStorage = { getItem: () => null, setItem: noop };
globalThis.document = { createElement() {
  const canvas = { width: 0, height: 0 };
  const gradient = () => ({ addColorStop: noop });
  const ctx = new Proxy({ canvas, createRadialGradient: gradient, createLinearGradient: gradient, measureText: () => ({ width: 30 }) }, { get: (o, k) => k in o ? o[k] : noop });
  canvas.getContext = () => ctx;
  return canvas;
} };
// The real map and the real pictures, without a WebGL context, a page or an audio device.
const engine = readFileSync(new URL('../src/engine.js', import.meta.url), 'utf8');
const stage = engine.slice(engine.indexOf('export class Stage'), engine.indexOf('\nlet current'));
registerHooks({ load(url, context, next) {
  let source;
  if (url.endsWith('?raw')) source = `export default ${JSON.stringify(readFileSync(new URL(url), 'utf8'))};`;
  if (url.endsWith('/src/engine.js')) source = `import * as THREE from 'three';
    export const camera = new THREE.PerspectiveCamera(42, 1366 / 1024, 0.1, 500);
    export const renderer = { domElement: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1366, height: 1024 }) }, info: { autoReset: true, render: { calls: 0 }, reset() {} }, getRenderTarget() { return null; }, setRenderTarget() {}, render() {} };
    export const ease = { inOut: (x) => x, linear: (x) => x };
    export const animate = async (ms, fn) => { fn(1); };
    export const hop = async () => {}; export const wait = async () => {};
    ${stage}`;
  if (url.endsWith('/src/audio.js')) source = 'export const say = async () => {}; export const hush = () => {}; export const unlockAudio = () => {}; export const sfx = { pop() {}, whoosh() {} };';
  if (url.endsWith('/src/ui.js')) source = 'export const badges = { get: () => ({}) }; export const spaceHud = (opts) => { globalThis.__hud = opts; }; export const launchHud = () => ({ number() {}, start() {}, remove() {} });';
  if (url.endsWith('/src/session/session.js')) source = 'import { createSession } from "./director.js"; const s = createSession(1); export const getSession = () => s; export const checkAttention = () => "ok";';
  if (url.endsWith('/src/fx/transition.js')) source = 'export const pawWipe = async (swap) => { await swap(); };';
  return source ? { format: 'module', source, shortCircuit: true } : next(url, context);
} });
const { Space, ROAD_ORDER } = await import('../src/scenes/space.js');
const { FACT_SHOWS } = await import('../src/world/space-facts.js');
const { SPACE_FACTS } = await import('../src/lang/pl.js');
const { PLANETS } = await import('../src/levels/telescope.js');
const { camera } = await import('../src/engine.js');

let clock = 0;
performance.now = () => clock * 1000;

function open() {
  const s = new Space({ hub() {}, startMission() {} });
  s.enter();
  s.collect();
  return s;
}
function play(s, seconds, step = 0.1) {
  for (let left = seconds; left > 0.0001; left -= step) { clock += step; s.tick(step, clock); }
  camera.position.copy(s.view.pos);
  s.scene.updateMatrixWorld(true);
}
const seen = (root) => { const all = []; root.traverseVisible((o) => { if (o.isMesh || o.isSprite) all.push(o); }); return new Set(all); };
const same = (a, b) => a.size === b.size && [...a].every((o) => b.has(o));
const across = (o) => new THREE.Box3().setFromObject(o, true).getSize(new THREE.Vector3()).x;

/** Builds one picture from empty stops, and says where each of them is at a time. */
function picture(kind, fact) {
  const copies = {}, ball = new THREE.Mesh(new THREE.SphereGeometry(1), new THREE.MeshBasicMaterial());
  const show = FACT_SHOWS[kind][fact]({ ball, tilt: new THREE.Quaternion(), copy: (k) => (copies[k] = new THREE.Group()) });
  return { show, copies, at(t) { show.userData.move(t); return Object.fromEntries(Object.entries(copies).map(([k, o]) => [k, o.position.clone()])); } };
}

test('every picture belongs to a fact that Chase says', () => {
  for (const [kind, shows] of Object.entries(FACT_SHOWS)) {
    assert.ok(SPACE_FACTS[kind], kind);
    for (const [fact, build] of Object.entries(shows)) {
      assert.ok(+fact >= 1 && SPACE_FACTS[kind][fact], `${kind} ${fact}: no such fact`);
      assert.equal(typeof build, 'function', `${kind} ${fact}`);
    }
  }
});

test('a picture comes with its fact and leaves with it, and on landing it waits until the name is said', async () => {
  const s = open();
  for (const kind of ROAD_ORDER) {
    const stop = s.bodies[kind], map = seen(stop);
    let alone;
    await s.tapStop(kind);
    play(s, 1);
    assert.ok([...seen(stop)].every((o) => map.has(o)), `${kind}: a picture before Chase has said the name`);
    for (let fact = 1; fact < SPACE_FACTS[kind].length; fact++) {
      if (fact > 1) globalThis.__hud.onNext();
      play(s, 1);
      const now = seen(stop);
      if (FACT_SHOWS[kind]?.[fact]) assert.ok([...now].some((o) => !map.has(o)), `${kind} ${fact}: she hears it and sees nothing new`);
      else {
        alone ??= now;
        assert.ok([...now].every((o) => map.has(o)), `${kind} ${fact}: a picture is left over`);
        assert.ok(same(now, alone), `${kind} ${fact}: the planet did not come back whole`);
      }
    }
    await globalThis.__hud.onBack();
    play(s, 0.1);
    assert.ok(same(seen(stop), map), `${kind}: the stop on the map is not as it was`);
  }
  s.exit();
});

test('tapping fast from the Sun to Neptune and hearing facts again never leaves two pictures', async () => {
  const s = open();
  await s.tapStop('sun');
  for (let tap = 0; tap < 8 * 3 + 2; tap++) {
    const shown = FACT_SHOWS[s.visiting]?.[s.factIndex] ? 1 : 0;
    globalThis.__hud.onReplay();
    globalThis.__hud.onReplay();
    assert.equal(s.frame.children.length, shown, `${s.visiting} ${s.factIndex}`);
    await globalThis.__hud.onNext();
  }
  assert.equal(s.visiting, 'neptune');
  s.exit();
});

test('eight planets circle the Sun in their order, all the same way, the inner ones faster', () => {
  for (const [kind, fact] of [['sun', 2], ['mercury', 3], ['neptune', 1]]) {
    const { copies, at } = picture(kind, fact);
    assert.deepEqual(Object.keys(copies).filter((k) => k !== 'sun').sort(), [...PLANETS].sort());
    const far = Object.fromEntries(PLANETS.map((k) => [k, 0])), turned = { ...far };
    let last = at(3);
    for (let t = 3.05; t < 90; t += 0.05) {
      const now = at(t);
      for (const k of PLANETS) {
        far[k] = Math.max(far[k], now[k].length());
        turned[k] += Math.sign(last[k].x * now[k].y - last[k].y * now[k].x) * last[k].angleTo(now[k]);
      }
      last = now;
    }
    PLANETS.forEach((k, i) => {
      assert.ok(turned[k] > 0, `${k} goes clockwise`);
      if (!i) return;
      assert.ok(far[k] > far[PLANETS[i - 1]] + 0.1, `${k} is not farther out than ${PLANETS[i - 1]}`);
      assert.ok(turned[k] < turned[PLANETS[i - 1]], `${k} is not slower than ${PLANETS[i - 1]}`);
    });
  }
});

test('the Earth turns all the way round, to the east, and its Moon goes the same way', async () => {
  const s = open(), ball = s.bodies.earth.userData.spinner;
  await s.tapStop('earth');
  let last = ball.rotation.y, turned = 0;
  for (let i = 0; i < 600; i++) {
    play(s, 0.1);
    assert.ok(ball.rotation.y > last, 'the Earth stops or turns back');
    turned += ball.rotation.y - last;
    last = ball.rotation.y;
  }
  assert.ok(turned > 2 * Math.PI, `${turned} rad in a minute`);
  s.exit();
  for (const kind of ['earth', 'mars']) {
    const { at } = picture(kind, 2);
    assert.ok(at(1).moon.cross(at(1.5).moon).y > 0, `${kind}: a moon goes clockwise`);
  }
});

test('Jupiter is 11 times as wide as the Earth beside it', async () => {
  const s = open();
  await s.tapStop('jupiter');
  globalThis.__hud.onNext();
  globalThis.__hud.onNext();
  play(s, 4);
  const ratio = across(s.bodies.jupiter.userData.spinner) / across(s.frame);
  assert.ok(Math.abs(ratio - 11) < 0.3, `${ratio}`);
  s.exit();
});

test('the tail of the comet grows all the way to the Sun, and always points away from it', () => {
  const { show, at } = picture('comet', 1), tail = show.children.find((o) => o.isMesh);
  const look = (t) => {
    const { sun, comet } = at(t), out = comet.clone().sub(sun);
    assert.ok(out.clone().normalize().dot(new THREE.Vector3(1, 0, 0).applyQuaternion(tail.quaternion)) > 0.999, `${t} s: the tail points at the Sun or aside`);
    return { far: out.length(), long: tail.scale.x };
  };
  const first = look(1.2);
  let last = first;
  for (let t = 2; t <= 5.5; t += 0.5) {
    const now = look(t);
    assert.ok(now.far < last.far * 1.05 && now.long > last.long * 1.03, `${t} s: ${JSON.stringify([last, now])}`);
    last = now;
  }
  assert.ok(last.long > 2.5 * first.long, 'it hardly grows');
  for (let t = 8; t < 40; t += 0.5) assert.ok(look(t).long <= last.long * 1.1);
});

test('one rock leaves one crater on Mercury', async () => {
  const s = open();
  await s.tapStop('mercury');
  const before = seen(s.scene);
  globalThis.__hud.onNext();
  play(s, 1);
  assert.equal([...seen(s.scene)].filter((o) => !before.has(o)).length, 1, 'the rock flies');
  play(s, 5);
  assert.equal([...seen(s.scene)].filter((o) => !before.has(o)).length, 1, 'the crater stays');
  s.exit();
});
