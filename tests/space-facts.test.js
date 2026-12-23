import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { CONFIG } from '../src/config.js';
import { clipKey } from '../src/voice-key.js';
import { SPACE_FACTS, SPACE_LINES } from '../src/lang/pl.js';
import { PLANETS } from '../src/levels/telescope.js';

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
const recorded = new Map([...Object.values(SPACE_FACTS).flat(), ...SPACE_LINES.more].map((line) => [`/voice/${clipKey(line, CONFIG)}.mp3`, line]));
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
    export const ease = { inOut: (x) => x, linear: (x) => x };
    export const animate = (ms, fn) => new Promise((done) => setTimeout(() => { fn(1); done(); }, ms));
    export const hop = async () => {}; export const wait = async () => {};
    ${stage}`;
  if (url.endsWith('/src/ui.js')) source = 'export const badges = { get: () => ({}) }; export const spaceHud = (opts) => { globalThis.__hud = opts; globalThis.__card = 1; return { fact(i) { globalThis.__card = i; }, remove() {} }; }; export const launchHud = () => ({ number() {}, start() {}, remove() {} });';
  if (url.endsWith('/src/session/session.js')) source = 'import { createSession } from "./director.js"; const s = createSession(1); export const getSession = () => s; export const checkAttention = () => "ok";';
  if (url.endsWith('/src/fx/transition.js')) source = 'export const pawWipe = async (swap) => { await swap(); };';
  return source ? { format: 'module', source, shortCircuit: true } : next(url, context);
} });
const { Space, ROAD_ORDER, LAYOUTS, makeSpacePlace } = await import('../src/scenes/space.js');
const { FACT_SHOWS } = await import('../src/world/space-facts.js');
const { unlockAudio } = await import('../src/audio.js');
const { camera } = await import('../src/engine.js');
const { disposeScene } = await import('../src/fx/optimize.js');
const { getSession } = await import('../src/session/session.js');

function open() {
  const s = new Space({ hub() {}, startMission() {} });
  s.enter();
  s.collect();
  return s;
}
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
/** Flies to a stop and lands: the moment its card opens. */
async function land(s, kind) {
  s.tapStop(kind);
  for (let i = 0; i < 900 && !(s.visiting === kind && !s.cameraMove); i++) await play(s, 0.05, 0.05);
  assert.equal(s.visiting, kind);
}
const next = async () => { __hud.onNext(); await settle(); };
/** Lands at a stop and taps on to one of its facts. */
async function hear(s, kind, fact) {
  await land(s, kind);
  for (let i = 1; i < fact; i++) await next();
}
const seen = (root) => { const all = []; root.traverseVisible((o) => { if (o.isMesh || o.isSprite) all.push(o); }); return new Set(all); };
const pictures = (s) => s.frame.children.length;
const same = (a, b) => a.size === b.size && [...a].every((o) => b.has(o));
const all = Object.entries(FACT_SHOWS).flatMap(([kind, shows]) => Object.keys(shows).map((fact) => [kind, +fact]));
const parts = (s) => [...seen(s.frame)].filter((o) => o.isMesh);
/** A globe in the picture, known by its painted surface. */
const ball = (s, kind) => parts(s).filter((o) => o.material.map === s.bodies[kind].userData.spinner.material.map);
const place = (o) => o.getWorldPosition(new THREE.Vector3());
const spots = (o) => { const at = o.geometry.attributes.position; return Array.from({ length: at.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld)); };
/** The part of the screen something covers, in css px. */
function box(...objects) {
  const px = objects.flatMap(spots).map((p) => p.project(camera)).map((p) => [(1 + p.x) / 2 * innerWidth, (1 - p.y) / 2 * innerHeight]), x = px.map((p) => p[0]), y = px.map((p) => p[1]);
  const least = (list) => list.reduce((a, b) => Math.min(a, b)), most = (list) => list.reduce((a, b) => Math.max(a, b));
  return { left: least(x), right: most(x), top: least(y), bottom: most(y) };
}
/** Where the name (with the row of planets under it, or without) ends and where the card begins: measured in Chrome at each size. */
const SCREENS = [{ w: 1366, h: 1024, name: 100, row: 188, card: 809 }, { w: 1180, h: 820, name: 80, row: 151, card: 648 }, { w: 1024, h: 1366, name: 141, row: 250, card: 1112 }];
function hold({ w, h }) { globalThis.innerWidth = w; globalThis.innerHeight = h; }
const across = (o) => new THREE.Box3().setFromObject(o, true).getSize(new THREE.Vector3()).x;

/** Builds one picture from empty stops, and says where each of them is at a time. */
function picture(kind, fact) {
  const copies = {}, ball = new THREE.Mesh(new THREE.SphereGeometry(1), new THREE.MeshBasicMaterial());
  const show = FACT_SHOWS[kind][fact]({ ball, tilt: new THREE.Quaternion(), copy: (k) => (copies[k] = new THREE.Group()) });
  return { show, copies, at(t) { show.userData.move(t); show.updateMatrixWorld(true); return Object.fromEntries(Object.entries(copies).map(([k, o]) => [k, o.getWorldPosition(new THREE.Vector3())])); } };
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

/** Every line she hears from now on, with the moment it begins. lasts and loads: seconds a line takes to say, and to fetch. */
let heard = [];
const lasts = (line) => (line === 'To jest kometa.' ? 1.92 : 3), loads = new Map();
const part = () => new Proxy(() => {}, { get: (o, k) => (k === Symbol.toPrimitive ? () => 0 : part()), set: () => true, apply: part }); // (the pop of a tap: any node, any setting)
const VOICES = {
  'no voice at all'() {},
  'the voice of the device'() {
    let speaking = null;
    globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
    globalThis.speechSynthesis = window.speechSynthesis = {
      speak(u) { heard.push({ line: u.text, at: clock }); speaking = setTimeout(() => u.onend(), lasts(u.text) * 1000); }, cancel() { clearTimeout(speaking); },
    };
  },
  'the recordings'() {
    delete globalThis.speechSynthesis; delete window.speechSynthesis;
    window.AudioContext = class {
      state = 'running';
      currentTime = 0;
      decodeAudioData(line, done) { setTimeout(() => done({ duration: lasts(line), line }), (loads.get(line) ?? 0) * 1000); }
      createGain() { return part(); }
      createOscillator() { return part(); }
      createBufferSource() {
        const src = { connect() {}, start() { heard.push({ line: src.buffer.line, at: clock }); src.done = setTimeout(() => src.onended(), src.buffer.duration * 1000); }, stop() { clearTimeout(src.done); } };
        return src;
      }
    };
    unlockAudio();
  },
  'a recording that loads late'() { loads.set(SPACE_FACTS.comet[1], 4); },
};
/** Seconds from now until a picture comes, or null. */
async function pictureIn(s, seconds) {
  for (const from = clock; clock < from + seconds;) { await play(s, 0.05, 0.05); if (pictures(s)) return clock - from; }
  return null;
}

for (const [voice, use] of Object.entries(VOICES)) {
  test(`on landing the picture comes with the words of its fact, not with the name: ${voice}`, async () => {
    use();
    const s = open();
    heard = [];
    await land(s, 'comet');
    const landed = clock, after = await pictureIn(s, 10), fact = heard.find((h) => h.line === SPACE_FACTS.comet[1]);
    assert.ok(after !== null, 'it never comes');
    if (voice === 'no voice at all') assert.ok(after < 1, `she reads the fact and waits ${after} s`);
    else {
      assert.ok(fact, `the picture comes ${after} s after landing, before a word of the fact`);
      assert.ok(Math.abs(landed + after - fact.at) < 0.06, `the fact begins ${fact.at - landed} s after landing, the picture ${after} s`);
    }
    s.exit();
  });
}

test('on landing, once she has tapped on or left, the picture of that fact never comes', async () => {
  loads.clear();
  for (const [what, act] of [['tapped on', () => __hud.onNext()], ['left', () => __hud.onBack()]]) {
    for (const at of [0.5, 1.8]) { // (at 1.8 s the fact would begin while the camera still moves back to the map)
      const s = open();
      await land(s, 'comet');
      await play(s, at);
      act();
      assert.equal(await pictureIn(s, 6), null, `${what} after ${at} s`);
      s.exit();
    }
  }
});

/** She locks the iPad, or opens another app, and comes back. No frame runs and no timer fires meanwhile. */
async function away(s, seconds) {
  document.hidden = true;
  for (const tell of [...looks]) tell();
  clock += seconds;
  document.hidden = false;
  for (const tell of [...looks]) tell();
  s.resumed(seconds * 1000);
  await settle();
}

test('when she comes back to a locked iPad, Chase says the fact again and its picture starts again', async () => {
  const s = open(), stop = s.bodies.mercury;
  await hear(s, 'mercury', 2);
  await play(s, 0.6);
  const start = seen(stop);
  await play(s, 3.4);
  assert.ok(!same(seen(stop), start), 'the picture has not moved on');
  heard = [];
  await away(s, 300);
  await play(s, 0.6);
  assert.deepEqual(heard.map((h) => h.line), [SPACE_FACTS.mercury[2]]);
  assert.ok(same(seen(stop), start), 'the picture has run on without her');
  await play(s, 19);
  assert.equal(s.visiting, 'mercury', 'she is sent away before she has had time to look');
  s.exit();
});

test('locked while Chase says the name: on return she hears the fact and sees its picture', async () => {
  const s = open();
  await land(s, 'comet');
  await play(s, 1);
  heard = [];
  await away(s, 60);
  assert.ok(await pictureIn(s, 1) !== null, 'no picture');
  assert.deepEqual(heard.map((h) => h.line), [SPACE_FACTS.comet[1]]);
  s.exit();
});

test('locked on the way to a stop: she lands there and hears its name as always', async () => {
  const s = open();
  s.tapStop('comet');
  await play(s, 0.5);
  heard = [];
  await away(s, 60);
  for (let i = 0; i < 200 && !(s.visiting && !s.cameraMove); i++) await play(s, 0.05, 0.05);
  await play(s, 3);
  assert.deepEqual(heard.map((h) => h.line), SPACE_FACTS.comet.slice(0, 2));
  s.exit();
});

test("while the grown-ups' page lies over a visit Chase says nothing, not even when the iPad is unlocked", async () => {
  const s = open();
  await hear(s, 'mercury', 2);
  await play(s, 4);
  parentReads = true;
  globalThis.__sayLog = [];
  await away(s, 60);
  await play(s, 30);
  parentReads = false;
  assert.deepEqual(globalThis.__sayLog, []);
  s.exit();
});

test('at the first stop of a trip Chase says one line more, and the picture runs on under it', async () => {
  getSession().visited = {};
  const s = open();
  heard = [];
  await land(s, 'comet');
  await pictureIn(s, 6);
  await play(s, 1.5);
  const comet = () => place(ball(s, 'comet')[0]);
  for (let i = 0, last = comet(); i < 100; i++) {
    await play(s, 0.05, 0.05);
    assert.ok(comet().distanceTo(last) < 0.2 * LAYOUTS.landscape.comet.r, `the comet jumps ${i * 0.05} s later`);
    last = comet();
  }
  assert.deepEqual(heard.map((h) => h.line), [...SPACE_FACTS.comet.slice(0, 2), ...SPACE_LINES.more]);
  s.exit();
});

test('the card shows the fact she hears, after each tap on the arrow', async () => {
  const s = open();
  for (const kind of ['sun', 'moon']) {
    await land(s, kind);
    for (let fact = 1; fact < SPACE_FACTS[kind].length; fact++) {
      if (fact > 1) await next();
      await play(s, 4);
      assert.equal(SPACE_FACTS[kind][__card], heard.at(-1).line, `${kind} ${fact}`);
    }
    __hud.onBack();
    await play(s, 1.5);
  }
  s.exit();
});

test("the rocket waits beside the Sun, but not in the Sun's picture", async () => {
  const s = open(), rocket = () => seen(s.rocket).size > 0;
  await land(s, 'sun');
  assert.ok(rocket());
  await next();
  await play(s, 2);
  assert.ok(!rocket(), 'it stands among the orbits');
  await next();
  assert.ok(rocket(), 'it does not come back');
  s.exit();
});

test('a picture comes with its fact and leaves with it', async () => {
  const s = open();
  for (const kind of ROAD_ORDER) {
    const stop = s.bodies[kind], map = seen(stop);
    let alone;
    await land(s, kind);
    await play(s, 1);
    assert.ok([...seen(stop)].every((o) => map.has(o)), `${kind}: a picture before Chase has said the name`);
    await play(s, 4);
    for (let fact = 1; fact < SPACE_FACTS[kind].length; fact++) {
      if (fact > 1) await next();
      await play(s, 1);
      const now = seen(stop);
      if (FACT_SHOWS[kind]?.[fact]) assert.ok([...now].some((o) => !map.has(o)), `${kind} ${fact}: she hears it and sees nothing new`);
      else {
        alone ??= now;
        assert.ok([...now].every((o) => map.has(o)), `${kind} ${fact}: a picture is left over`);
        assert.ok(same(now, alone), `${kind} ${fact}: the planet did not come back whole`);
      }
    }
    __hud.onBack();
    await play(s, 1.5);
    assert.ok(same(seen(stop), map), `${kind}: the stop on the map is not as it was`);
  }
  s.exit();
});

test('tapping fast from the Sun to Neptune and hearing facts again never leaves two pictures', async () => {
  const s = open();
  await land(s, 'sun');
  for (let tap = 0; tap < 8 * 3 + 2; tap++) {
    const kind = s.visiting, last = s.factIndex === SPACE_FACTS[kind].length - 1;
    __hud.onReplay();
    __hud.onReplay();
    assert.equal(pictures(s), FACT_SHOWS[kind]?.[s.factIndex] ? 1 : 0, `${kind} ${s.factIndex}`);
    await next();
    if (last) for (let i = 0; i < 200 && (s.visiting === kind || !s.visiting || s.cameraMove); i++) await play(s, 0.05, 0.05);
  }
  assert.equal(s.visiting, 'neptune');
  s.exit();
});

test('eight planets circle the Sun in their order, all the same way, the inner ones faster', () => {
  for (const [kind, fact] of ORBITS) {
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

/** The three facts told over the orbits, and what a planet covers in them: its ball, the rings of Saturn and Uranus, and the white ring that marks it. */
const ORBITS = [['sun', 2], ['mercury', 3], ['neptune', 1]];
const WAYS = Array.from({ length: 36 }, (_, i) => [Math.cos(i * Math.PI / 18), Math.sin(i * Math.PI / 18)]);
/** The white ring round the planet the fact is about: none round the others. */
function markOf(planet) {
  let art = planet;
  while (!art.parent.userData.move) art = art.parent;
  return art.parent.children.filter((o) => o.isMesh && o.visible && o.position.length() > 0 && o.position.distanceTo(art.position) < 0.001);
}
/** How far a planet reaches on the screen in each of 36 directions, in css px. */
function reach(planet) {
  const px = (p) => { p.project(camera); return [(1 + p.x) / 2 * innerWidth, (1 - p.y) / 2 * innerHeight]; };
  const middle = place(planet), edge = middle.clone().add(new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion).multiplyScalar(across(planet) / 2));
  const [x, y] = px(middle), r = px(edge)[0] - x, ring = [...planet.parent.children.filter((o) => o !== planet), ...markOf(planet)].flatMap(spots).map(px);
  return WAYS.map(([a, b]) => ring.reduce((most, [u, v]) => Math.max(most, u * a + v * b), x * a + y * b + r));
}
/** The room between two planets on the screen, in css px: none when they touch or cover each other. */
const room = (a, b) => WAYS.reduce((most, _, i) => Math.max(most, -b[(i + 18) % 36] - a[i]), -Infinity);

test('no two planets touch on the screen for as long as she can watch, however she holds the iPad', async () => {
  for (const screen of [SCREENS[0], SCREENS[2]]) {
    hold(screen);
    for (const [kind, fact] of ORBITS) {
      const s = open();
      await hear(s, kind, fact);
      if (fact === 1) await pictureIn(s, 6);
      await play(s, 1.5); // (the orbits have opened)
      let watched = 1.5;
      for (let touched = false; pictures(s); watched += 0.1) {
        const planets = PLANETS.map((k) => reach(ball(s, k)[0]));
        for (let i = 0; i < 8; i++) for (let j = 0; j < i; j++) assert.ok(room(planets[i], planets[j]) > 3, `${kind}, ${screen.w} x ${screen.h}: ${PLANETS[j]} and ${PLANETS[i]} touch at ${watched.toFixed(1)} s`);
        if (!touched && watched > 16) { touched = true; for (const fn of [...touches]) fn(); } // (a finger on the empty sky keeps the picture for 20 s more)
        await play(s, 0.1);
      }
      assert.ok(watched > 35, `the map comes back after ${watched} s`);
      s.exit();
    }
  }
  hold(SCREENS[0]);
});

test('planets that meet later pass in front of each other, never through', () => {
  const kinds = Object.fromEntries(PLANETS.map((k) => {
    const art = makeSpacePlace(k, new THREE.Quaternion(), 1), ring = art.userData.spinner.parent.children.find((o) => o.geometry.type === 'RingGeometry');
    art.updateMatrixWorld(true);
    return [k, ring && { r: ring.geometry.parameters.outerRadius, out: new THREE.Vector3(0, 0, 1).transformDirection(ring.matrixWorld), rim: spots(ring).filter((p) => p.length() > ring.geometry.parameters.outerRadius - 0.01) }];
  }));
  const v = new THREE.Vector3(), w = new THREE.Vector3();
  /** The ring of a cuts the ball of b. to: from the middle of a to the middle of b. */
  const ringInBall = (a, b, to) => {
    const ring = kinds[a.k];
    if (!ring) return false;
    const off = to.dot(ring.out), far = Math.sqrt(Math.max(0, to.lengthSq() - off * off));
    return Math.hypot(off, Math.max(0, far - ring.r * a.size)) < b.size;
  };
  /** The rim of the ring of a goes through the ring of b. */
  const rimInRing = (a, b, to) => kinds[a.k] && kinds[b.k] && kinds[a.k].rim.some((p, i, rim) => {
    const one = v.copy(p).multiplyScalar(a.size).sub(to), two = w.copy(rim[(i + 1) % rim.length]).multiplyScalar(a.size).sub(to), out = kinds[b.k].out;
    return one.dot(out) * two.dot(out) < 0 && one.length() < kinds[b.k].r * b.size;
  });
  for (const [kind, fact] of ORBITS) {
    const { copies, at } = picture(kind, fact);
    for (let t = 1.4; t < 600; t += 0.1) {
      const where = at(t), all = PLANETS.map((k) => ({ k, at: where[k], size: copies[k].scale.x }));
      for (const a of all) for (const b of all) {
        const far = a.at.distanceTo(b.at);
        if (a === b || far > 2.1 * (a.size + b.size)) continue;
        const to = b.at.clone().sub(a.at);
        assert.ok(far > a.size + b.size && !ringInBall(a, b, to) && !rimInRing(a, b, to), `${kind}: ${a.k} goes through ${b.k} at ${t.toFixed(1)} s`);
      }
    }
  }
});

test('the Earth turns all the way round, to the east, and its Moon goes the same way', async () => {
  const s = open(), ball = s.bodies.earth.userData.spinner;
  await land(s, 'earth');
  let last = ball.rotation.y, turned = 0;
  for (let i = 0; i < 600; i++) {
    await play(s, 0.1);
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

test('planets turn to the east, but Venus to the west and Uranus on its side', async () => {
  const s = open(), up = new THREE.Vector3(0, 1, 0).applyQuaternion(s.face);
  for (const kind of PLANETS.filter((k) => k !== 'jupiter')) { // (it sways, so that the storm stays in view)
    const globe = s.bodies[kind].userData.spinner, from = globe.rotation.y;
    await play(s, 0.5);
    const north = new THREE.Vector3(0, Math.sign(globe.rotation.y - from), 0).applyQuaternion(globe.parent.getWorldQuaternion(new THREE.Quaternion()));
    const leans = north.angleTo(up) * 180 / Math.PI;
    assert.ok(kind === 'uranus' ? Math.abs(leans - 98) < 2 : kind === 'venus' ? leans > 140 : leans < 45, `${kind} leans by ${leans} degrees`);
  }
  s.exit();
});

test('Jupiter is 11 times as wide as the Earth beside it', async () => {
  const s = open();
  await hear(s, 'jupiter', 3);
  await play(s, 4);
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

test('one rock comes down from outside on Mercury and leaves one crater where it hit', async () => {
  const s = open(), stop = s.bodies.mercury;
  await land(s, 'mercury');
  const before = seen(s.scene), fresh = () => [...seen(s.scene)].filter((o) => !before.has(o) && !before.has(o.parent));
  await next();
  const rocks = new Set(), depth = () => place([...rocks][0]).distanceTo(stop.position) / LAYOUTS.landscape.mercury.r;
  let hit;
  for (let i = 0; i < 200 && (i < 10 || depth() > 1.1); i++) {
    await play(s, 0.02, 0.02);
    for (const o of fresh()) if (!o.parent?.isMesh) rocks.add(o);
    assert.equal(rocks.size, 1, 'one rock');
    assert.ok(depth() > 0.99, 'it flies through the planet');
    hit = place([...rocks][0]).sub(stop.position).normalize();
  }
  await play(s, 5);
  const craters = fresh();
  assert.equal(craters.length, 1, 'the crater stays');
  await play(s, 0.02, 0.02);
  const middle = spots(craters[0]).reduce((a, b) => a.add(b), new THREE.Vector3()).divideScalar(craters[0].geometry.attributes.position.count).sub(stop.position).normalize();
  const turned = hit.applyAxisAngle(new THREE.Vector3(0, 1, 0).applyQuaternion(s.bodies.mercury.userData.spinner.parent.getWorldQuaternion(new THREE.Quaternion())), 0.12 * 5);
  assert.ok(middle.dot(turned) > 0.95, 'the crater is somewhere else');
  s.exit();
});

test('among the orbits the Sun is by far the largest, and nothing touches it, not even the ring round Mercury', async () => {
  for (const screen of [SCREENS[0], SCREENS[2]]) {
    hold(screen);
    for (const [kind, fact] of ORBITS) {
      const s = open();
      await hear(s, kind, fact);
      if (fact === 1) await pictureIn(s, 6);
      await play(s, 2);
      const [sun] = ball(s, 'sun'), [mercury] = ball(s, 'mercury'), wide = across(sun);
      assert.ok(wide > 2 * across(ball(s, 'jupiter')[0]), `${kind}: the Sun is ${wide / across(ball(s, 'jupiter')[0])} times as wide as Jupiter`);
      assert.ok(wide > across(ball(s, 'saturn')[0].parent), `${kind}: Saturn with its rings is wider than the Sun`);
      for (let t = 2; t < 16; t += 0.25) {
        await play(s, 0.25, 0.25);
        const px = (o) => { const b = box(o); return { x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2, r: (b.bottom - b.top) / 2 }; };
        const a = px(sun), b = px(markOf(mercury)[0] ?? mercury), free = Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r;
        assert.ok(free > 1.5, `${kind}, ${screen.w} x ${screen.h}, ${t} s: Mercury is ${free.toFixed(1)} px from the Sun`);
      }
      s.exit();
    }
  }
  hold(SCREENS[0]);
});

test('a white ring marks the planet the fact is about, and none at the Sun', async () => {
  for (const [kind, fact] of ORBITS) {
    const { show, at } = picture(kind, fact);
    for (const t of [2, 7]) {
      const where = at(t), rings = show.children.filter((o) => o.isMesh && o.visible && o.position.length() > 0);
      assert.equal(rings.length, kind === 'sun' ? 0 : 1, `${kind}: ${rings.length} rings`);
      for (const ring of rings) assert.ok(place(ring).distanceTo(where[kind]) < 0.001, `the ring is not at ${kind}`);
    }
  }
});

test('light comes from a Sun larger than the Moon, and the side it falls on shines', async () => {
  const s = open();
  await hear(s, 'moon', 2);
  await play(s, 0.4);
  const [sun] = ball(s, 'sun'), [moon] = ball(s, 'moon');
  const bright = (side) => {
    const { normal, color } = moon.geometry.attributes, to = place(sun).sub(place(moon)).normalize().multiplyScalar(side).applyQuaternion(moon.getWorldQuaternion(new THREE.Quaternion()).invert());
    let sum = 0, n = 0;
    for (let i = 0; i < normal.count; i++) if (new THREE.Vector3().fromBufferAttribute(normal, i).dot(to) > 0.6) { sum += color.getX(i); n++; }
    return moon.material.color.r * sum / n;
  };
  const dark = bright(1);
  await play(s, 4);
  assert.ok(bright(1) > 3 * dark, 'it does not light up');
  assert.ok(bright(1) > 5 * bright(-1), 'the side away from the Sun shines');
  assert.ok(across(sun) > 1.3 * across(moon), 'the Sun is not larger than the Moon');
  const beam = parts(s).find((o) => o !== sun && o !== moon), b = box(beam);
  assert.ok(beam.material.opacity > 0.5 && b.left < box(sun).right && b.right > box(moon).left, 'no light goes from the Sun to the Moon');
  s.exit();
});

test('the Moon by day: a blue sky fills the screen, and the Moon is above the house', async () => {
  for (const screen of SCREENS) {
    hold(screen);
    const s = open();
    await hear(s, 'moon', 3);
    await play(s, 3);
    const sky = parts(s).find((o) => { const b = box(o); return b.left <= 0 && b.right >= innerWidth && b.top <= 0 && b.bottom >= innerHeight; });
    assert.ok(sky && sky.material.opacity > 0.95, `${screen.w}: the stars show through`);
    assert.ok(sky.geometry.attributes.color.getZ(0) > 1.5 * sky.geometry.attributes.color.getX(0), 'it is not blue');
    const house = parts(s).filter((o) => o.parent.userData.home);
    const [moon] = ball(s, 'moon'), { color } = moon.geometry.attributes, blue = sky.geometry.attributes.color;
    assert.ok(house.length && box(moon).bottom < box(...house).top, `${screen.w}: the Moon is not above the house`);
    for (let i = 0; i < color.count; i++) { // (what she sees there: the Moon, and the sky through it)
      const solid = moon.material.transparent ? color.getW(i) : 1;
      assert.ok(color.getX(i) * solid + blue.getX(0) * (1 - solid) >= blue.getX(0) && color.getZ(i) * solid + blue.getZ(0) * (1 - solid) >= blue.getZ(0), 'a part of the Moon is darker than the sky');
    }
    s.exit();
  }
  hold(SCREENS[0]);
});

test('ice and rocks fill the rings of Saturn; a block of ice stops beside a house of its size', async () => {
  const s = open();
  await hear(s, 'saturn', 2);
  await play(s, 4);
  const [pieces, ...others] = parts(s);
  assert.ok(pieces.isInstancedMesh && pieces.count > 100 && !others.length, 'not the ring pieces');
  const ring = [...seen(s.bodies.saturn)].find((o) => o.geometry?.type === 'RingGeometry'), at = new THREE.Matrix4();
  for (let i = 0; i < pieces.count; i++) {
    pieces.getMatrixAt(i, at);
    assert.ok(Math.abs(ring.worldToLocal(new THREE.Vector3().setFromMatrixPosition(at.premultiply(pieces.matrixWorld))).z) < 0.1 * LAYOUTS.landscape.saturn.r, 'a piece lies outside the rings');
  }
  await next();
  await play(s, 4);
  const house = parts(s).filter((o) => o.parent.userData.home), ice = parts(s).filter((o) => !house.includes(o));
  assert.equal(ice.length, 1);
  assert.ok(house.length, 'no house');
  const a = box(ice[0]), b = box(...house), high = (a.bottom - a.top) / (b.bottom - b.top), wide = (a.right - a.left) / (b.right - b.left);
  assert.ok(Math.abs(high - 1) < 0.25 && Math.abs(wide - 1) < 0.25, `the ice is ${wide} as wide and ${high} as high as the house`);
  s.exit();
});

test('the Earth beside Jupiter always shows Africa and Europe, whatever side the map showed', async () => {
  for (const turned of [0, 1.2, 2, 3.5, 5]) {
    const s = open();
    s.bodies.earth.userData.spinner.rotation.y = turned;
    await hear(s, 'jupiter', 3);
    await play(s, 4);
    const [earth] = ball(s, 'earth'), her = earth.worldToLocal(camera.position.clone()).normalize();
    const east = (Math.atan2(her.z, -her.x) / (2 * Math.PI) - 0.22) * 360, north = Math.asin(her.y) * 180 / Math.PI; // (the painting puts Greenwich at 0.22 of its width)
    assert.ok(Math.abs(east - 10) < 25 && Math.abs(north) < 30, `turned ${turned}: ${east} east, ${north} north`);
    s.exit();
  }
});

test('a moon keeps the same side to its planet', async () => {
  for (const kind of ['earth', 'mars']) {
    const s = open(), stop = s.bodies[kind];
    await hear(s, kind, 2);
    await play(s, 0.1);
    const moons = ball(s, 'moon'), near = (moon) => {
      const list = spots(moon), i = list.reduce((best, p, k) => (p.distanceTo(stop.position) < list[best].distanceTo(stop.position) ? k : best), 0);
      return new THREE.Vector3().fromBufferAttribute(moon.geometry.attributes.position, i).normalize();
    };
    assert.equal(moons.length, kind === 'earth' ? 1 : 2);
    const first = moons.map(near);
    for (let t = 0; t < 12; t += 1.5) {
      await play(s, 1.5, 0.5);
      moons.forEach((moon, i) => assert.ok(near(moon).dot(first[i]) > 0.98, `${kind}: moon ${i} shows its planet another side after ${t} s`));
    }
    s.exit();
  }
});

test("Neptune's wind blows against its turn", async () => {
  const s = open(), stop = s.bodies.neptune, globe = stop.userData.spinner;
  await hear(s, 'neptune', 2);
  await play(s, 1);
  const axis = new THREE.Vector3(0, 1, 0).applyQuaternion(globe.parent.getWorldQuaternion(new THREE.Quaternion())), arm = (o) => spots(o)[400].sub(stop.position);
  const streaks = parts(s), all = [globe, ...streaks], from = all.map(arm);
  for (const streak of streaks) {
    const heights = spots(streak).map((p) => p.sub(stop.position).dot(axis) / LAYOUTS.landscape.neptune.r);
    assert.ok(Math.max(...heights) - Math.min(...heights) < 0.1, 'a wind does not blow along the stripes');
  }
  await play(s, 0.05, 0.05);
  const [planet, ...wind] = all.map((o, i) => from[i].clone().cross(arm(o)).dot(axis));
  assert.ok(planet > 0 && wind.length && wind.every((w) => w < 0), `${planet} ${wind}`);
  s.exit();
});

test('every picture moves, and a tap in its middle still reaches the stop', async () => {
  const s = open(), ray = new THREE.Raycaster();
  for (const [kind, fact] of all) {
    await hear(s, kind, fact);
    if (fact === 1) await pictureIn(s, 6);
    await play(s, 1);
    const pose = () => parts(s).flatMap((o) => [...o.matrixWorld.elements, ...(o.isInstancedMesh ? o.instanceMatrix.array : [])]), before = pose();
    await play(s, 0.5);
    const now = pose();
    assert.ok(now.length !== before.length || now.some((x, i) => Math.abs(x - before[i]) > 0.01), `${kind} ${fact} stands still`);
    ray.setFromCamera(new THREE.Vector2(0, 0.07), camera);
    let hit = ray.intersectObject(s.bodies[kind], true)[0]?.object;
    while (hit && !hit.userData.onTap) hit = hit.parent;
    assert.equal(hit, s.bodies[kind], `${kind} ${fact}: a tap on it is lost`);
    __hud.onBack();
    await play(s, 1.5);
  }
  s.exit();
});

test('every picture stays on the screen, between the name and the card, however she holds the iPad', async () => {
  for (const screen of SCREENS) {
    hold(screen);
    const s = open();
    for (const [kind, fact] of all) {
      await hear(s, kind, fact);
      if (fact === 1) await pictureIn(s, 6);
      await play(s, 2.5);
      const top = s.order.indexOf(kind) >= 0 && ['sun', ...PLANETS].includes(kind) ? screen.row : screen.name;
      for (let t = 2.5; t < 13; t += 0.5) {
        const here = kind === 'moon' ? ball(s, 'moon') : parts(s).filter((o) => !o.isInstancedMesh); // (the Sun beside the Moon and the day sky go past the edge on purpose)
        if (here.length) {
          const b = box(...here), say = `${kind} ${fact} at ${t} s, ${screen.w} x ${screen.h}: ${JSON.stringify(b)}`;
          assert.ok(b.left >= 0 && b.right <= innerWidth, say);
          assert.ok(b.top >= top && b.bottom <= screen.card, say);
        }
        await play(s, 0.5, 0.5);
      }
      __hud.onBack();
      await play(s, 1.5);
    }
    s.exit();
  }
  hold(SCREENS[0]);
});

test('she turns the iPad in the middle of a picture, and it still fits', async () => {
  for (const [from, to] of [[SCREENS[0], SCREENS[2]], [SCREENS[2], SCREENS[0]]]) {
    hold(from);
    const s = open();
    await hear(s, 'mercury', 3);
    await play(s, 3);
    hold(to);
    look(s);
    await play(s, 0.2);
    const b = box(...parts(s)), say = `${from.w} to ${to.w}: ${JSON.stringify(b)}`;
    assert.ok(b.left >= 0 && b.right <= to.w && b.top >= to.row && b.bottom <= to.card, say);
    assert.ok(b.right - b.left > 0.75 * to.w, `${say}: it stays small`);
    s.exit();
  }
  hold(SCREENS[0]);
});

test('every picture she has seen is freed when she leaves the map', async () => {
  const s = open(), made = new Map();
  for (const [kind, fact] of all) {
    await hear(s, kind, fact);
    if (fact === 1) await pictureIn(s, 6);
    await play(s, 3);
    for (const o of parts(s)) for (const thing of [o.geometry, o.material.map]) if (thing && !thing.userData.shared && !made.has(thing)) { made.set(thing, `${kind} ${fact}`); thing.addEventListener('dispose', () => made.delete(thing)); }
    __hud.onBack();
    await play(s, 1.5);
  }
  assert.ok(made.size > 30, `${made.size}`);
  s.exit();
  disposeScene(s.scene);
  assert.deepEqual([...new Set(made.values())], [], 'left on the GPU');
});
