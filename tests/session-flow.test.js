import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';

const noop = () => {};
globalThis.window = { addEventListener: noop, removeEventListener: noop, innerWidth: 1180, innerHeight: 820 };
globalThis.innerWidth = 1180;
globalThis.innerHeight = 820;
globalThis.location = { search: '' };
globalThis.document = {
  addEventListener: noop, removeEventListener: noop, hidden: false,
  getElementById: () => ({ classList: { add: noop, remove: noop, toggle: noop } }),
  createElement() {
    const canvas = { width: 0, height: 0 };
    const ctx = new Proxy({ canvas, createRadialGradient: () => ({ addColorStop: noop }), createLinearGradient: () => ({ addColorStop: noop }), measureText: () => ({ width: 30 }) },
      { get: (o, k) => k in o ? o[k] : noop });
    canvas.getContext = () => ctx;
    return canvas;
  },
};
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
    export const renderer = { domElement: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1180, height: 820 }) }, info: { autoReset: true, render: { calls: 0 }, reset() {} }, getRenderTarget() { return null; }, setRenderTarget() {}, render() {} };
    export const post = { tier: 'medium' };
    export const ease = { inOut: (x) => x, linear: (x) => x, out: (x) => x, in: (x) => x, back: (x) => x, bounce: (x) => x };
    export const animate = async (ms, fn) => { fn(1); };
    export const wait = () => new Promise(setImmediate);
    export const hop = async () => {};
    export const shakeNo = () => {};
    export function addSkyAndLights(scene) {
      scene.background = new THREE.Color('#cfeeff');
      scene.add(new THREE.Mesh(new THREE.SphereGeometry(1), new THREE.ShaderMaterial({ uniforms: { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() } } })));
      scene.add(new THREE.HemisphereLight(), new THREE.DirectionalLight(), new THREE.DirectionalLight());
    }
    ${stage}`;
  if (url.endsWith('/src/world/portrait.js')) source = `export const portrait = () => ({ texture: null, dispose: () => {} });`;
  if (url.endsWith('/src/audio.js')) source = `export const preload = async () => {}, atHand = () => true; export const say = async (s) => { globalThis.__lines.push(...[s].flat()); };
    export const hush = () => {}; export const unlockAudio = () => {}; export const sfx = new Proxy({}, { get: () => () => {} });`;
  if (url.endsWith('/src/ui.js')) source = `
    export const badges = { get: () => ({}), add: (kind) => ({ [kind]: 1 }) };
    export const missionHud = noop; export const hideBubble = noop; export const nudgeBubble = noop;
    export const setProgress = noop; export const setRounds = noop; export const celebrate = noop; export const confetti = noop;
    export const bubble = (options) => { globalThis.__bubble = options; };
    export const spaceHud = noop; export const boatHud = noop; export const launchHud = () => ({ number: noop, start: noop, remove: noop });
    export const MISSIONS = {};
    function noop() {}`;
  return source ? { format: 'module', source, shortCircuit: true } : next(url, context);
} });

const { Hub } = await import('../src/scenes/hub.js');
const { Space } = await import('../src/scenes/space.js');
const { Bay } = await import('../src/scenes/bay.js');
const { LettersMission } = await import('../src/scenes/letters.js');
const { startSession, getSession, missionDone, dev } = await import('../src/session/session.js');
const { noteEvent, windDown, ending, nextStep } = await import('../src/session/director.js');
const { getSessions, recordSession } = await import('../src/progress.js');
const { T } = await import('../src/lang/pl.js');
const { PAW_PARTS } = await import('../src/paw.js');

const flush = () => new Promise(setImmediate);
const until = async (predicate, what) => {
  for (let i = 0; i < 2000; i++) { if (predicate()) return; await flush(); }
  assert.fail(`never happened: ${what}`);
};
const game = () => ({ opened: [], hub() {}, home() {}, startMission(kind) { this.opened.push(kind); }, map(area) { this.opened.push(area); } });
const stages = [];
const open = (s) => { stages.push(s); s.enter(); return s; };
afterEach(() => { for (const s of stages.splice(0)) { s.alive = false; s.exit(); } globalThis.__lines.length = 0; });

test('after the goodnight, a tap on a place wakes Chase and opens it in a new session', async () => {
  startSession();
  missionDone('letters');
  windDown(getSession());
  const g = game();
  const hub = open(new Hub(g));
  await until(() => hub.asleep, 'the island falls asleep after the goodnight');
  const before = getSessions().count;
  globalThis.__lines.length = 0;

  hub.markers.counting.marker.userData.onTap();
  await until(() => g.opened.length, 'the tapped place opens');

  assert.deepEqual(g.opened, ['counting']);
  assert.deepEqual(globalThis.__lines, T.go('counting'), 'Chase wakes and goes, he does not say he is asleep');
  assert.equal(ending(getSession()), null, 'no goodnight waits in the new session');
  assert.equal(nextStep(getSession()), 'mission', 'the hub suggests places again');
  missionDone('counting');
  assert.equal(getSessions().count, before + 1);
});

test('the paw and gaze point at the tree kitten and either route opens Kitty Park', async () => {
  for (const route of ['kitten', 'star']) {
    startSession();
    dev.suggestOnce = 'letters';
    const g = game();
    const hub = open(new Hub(g));
    const park = hub.markers.letters.marker;
    const kitten = hub.tappables.find(o => o.userData.idle && o.position.z > 10 && o.position.x < 0);
    assert.deepEqual(hub.invite, T.eventKitten());
    assert.ok(kitten.children.some(o => o.isSprite));
    assert.ok(!park.children.some(o => o.isSprite));
    hub.update(0.05, 2);
    assert.ok(hub.pup.userData.gaze.distanceTo(kitten.position) < 0.01);
    const y = park.position.y;
    hub.update(0.05, 3);
    assert.equal(park.position.y, y);
    (route === 'kitten' ? kitten : park).userData.onTap();
    await until(() => g.opened.length, 'Kitty Park opens');
    assert.deepEqual(g.opened, ['letters']);
  }
});

test('a plain invitation animates only the suggested star', () => {
  startSession();
  dev.suggestOnce = 'garage';
  const hub = open(new Hub(game()));
  const heights = () => Object.values(hub.markers).map(m => m.marker.position.y);
  hub.update(0.05, 1);
  const first = heights();
  hub.update(0.05, 1.5);
  assert.deepEqual(Object.keys(hub.markers).filter((_, i) => heights()[i] !== first[i]), ['garage']);
  assert.ok(hub.markers.garage.marker.children.some(o => o.isSprite));
});

test('after a tap on Chase on the island, the invitation comes again', async () => {
  startSession();
  dev.suggestOnce = 'counting';
  const hub = open(new Hub(game()));
  const invite = [...T.suggest('counting'), ...T.tapStar()];
  assert.deepEqual(globalThis.__lines.slice(-2), invite, 'the hub invites her on arrival');
  globalThis.__lines.length = 0;

  hub.pup.userData.onTap();

  assert.ok(T.tapPup().includes(globalThis.__lines[0]), globalThis.__lines[0]);
  assert.deepEqual(globalThis.__lines.slice(1), invite);
});

const QUICK = { correct: true, latencyMs: 1500, assistLevel: 0 };
const LOST = [{ correct: false, errorType: 'timeout' }, { correct: false, errorType: 'overTap' }, { correct: false, errorType: 'overTap' }, { correct: true, latencyMs: 6000, assistLevel: 3 }];

test('"Jeszcze tylko jedno!" comes once a session: "again" after it plays the whole mission', async () => {
  startSession();
  for (let i = 0; i < 4; i++) noteEvent(getSession(), { mission: 'letters', ...QUICK });
  for (let i = 0; i < 5; i++) for (const ev of LOST) noteEvent(getSession(), { mission: 'letters', ...ev });

  const first = new LettersMission(game(), 'letters');
  first.rounds = 4;
  await first.checkAttention(0);
  assert.deepEqual(globalThis.__lines, T.oneMore());
  assert.equal(first.rounds, 2, 'the next round is the last');
  globalThis.__lines.length = 0;

  const again = new LettersMission(game(), 'letters');
  again.rounds = 4;
  await again.checkAttention(0);
  assert.deepEqual(globalThis.__lines, []);
  assert.equal(again.rounds, 4);
});

test('a tap on the bubble repeats an open question, and after the answer does nothing', async () => {
  startSession();
  const kitty = open(new LettersMission(game(), 'letters'));
  const asked = async () => {
    await until(() => kitty.learn.current && globalThis.__bubble, 'Kitty Park asks');
    await until(() => kitty.prompt.length && globalThis.__lines.includes(kitty.prompt.at(-1)), 'the question is spoken');
  };
  const answer = async () => {
    const q = kitty.learn.current;
    kitty.tappables.find((o) => o.userData.letter === q.item).userData.onTap();
    await until(() => kitty.learn.current !== q, 'the answer is taken');
  };

  await asked();
  globalThis.__lines.length = 0;
  globalThis.__bubble.onTap();
  assert.deepEqual(globalThis.__lines, kitty.prompt, 'the open question is said again');
  await answer();
  const praise = globalThis.__lines.length;
  globalThis.__bubble.onTap();
  assert.equal(globalThis.__lines.length, praise, 'nothing is said over the praise');
  await asked();
  await answer();

  const [first, second] = getSession().recentQuestions;
  assert.equal(first.replays, 1);
  assert.equal(second.replays, 0, 'the tap after the answer is not a replay');
});

/** The places the paw is by. */
const pawed = (hub) => Object.keys(hub.markers).filter((k) => hub.markers[k].marker.children.some((o) => o.isSprite));
let clock = Date.now();
/** A new session: she comes back another day. */
const comeBack = () => startSession(clock += 60_000);
const offeredAfterOneGame = () => {
  comeBack();
  missionDone('letters');
  const hub = open(new Hub(game()));
  return { hub, paws: pawed(hub) };
};

test('after one game on the island the paw is by the rocket, or by the harbour once she has played in space', () => {
  recordSession({ id: 1, missions: ['letters'], finale: false }); // sessions saved before trips were noted
  const first = offeredAfterOneGame();
  assert.deepEqual(first.paws, ['rocket']);
  assert.deepEqual(first.hub.invite, [...T.suggest('rocket'), ...T.tapStar()]);

  recordSession({ id: clock + 1, missions: ['letters', 'mars'], finale: false });
  clock += 1;
  assert.deepEqual(offeredAfterOneGame().paws, ['harbour']);
});

test('a trip with no game played is remembered, and is not listed or counted as a session', () => {
  const sessions = () => JSON.stringify(getSessions());
  comeBack();
  const before = sessions();
  open(new Space(game(), { launch: true })); // she goes to space and only looks
  assert.equal(sessions(), before, 'the grown-ups see no new session');
  assert.deepEqual(offeredAfterOneGame().paws, ['harbour']);

  comeBack();
  open(new Bay(game(), { launch: true })); // she only sails, so her last session did not go to space
  assert.deepEqual(offeredAfterOneGame().paws, ['rocket']);
});

const PAW_SIZES = [[1366, 1024], [1180, 820], [1024, 1366], [820, 1180], [678, 1024], [507, 1024]];
/** The paw print on its sprite: a box for the pad and for each toe (PAW_PARTS and the white rim), from the middle in widths. */
const PAINT = PAW_PARTS.map(([cx, cy, rx, ry]) => [cx - rx - 4.5, cy - ry - 4.5, cx + rx + 4.5, cy + ry + 4.5].map((v) => v / 100 - 0.5));
/** The island as the engine shows it on a screen of this size, with the paw by one place. */
function pawOn(width, height, kind) {
  Object.assign(globalThis, { innerWidth: width, innerHeight: height });
  const hub = open(new Hub(game()));
  for (const { marker } of Object.values(hub.markers)) for (const o of marker.children.filter((c) => c.isSprite)) o.removeFromParent();
  hub.highlight(hub.markers[kind]);
  const look = new THREE.Vector3(0, 2.2, 1.2);
  const view = new THREE.PerspectiveCamera(42, width / height, 0.1, 500);
  const back = new THREE.Vector3(0, 27, 31).sub(look);
  back.setLength(Math.max(back.length(), (height > width ? 42 : 40) / (2 * Math.tan(THREE.MathUtils.degToRad(21)) * view.aspect)));
  view.position.copy(look).add(back);
  view.lookAt(look);
  view.updateMatrixWorld(true);
  hub.cameraPosition = view.position;
  const px = (v) => { const q = v.clone().project(view); return [(q.x + 1) / 2 * width, (1 - q.y) / 2 * height]; };
  const paw = hub.markers[kind].marker.children.find((o) => o.isSprite);
  /** [left, top, right, bottom] of each part of the print, after the frame at time t. */
  const pawAt = (t) => {
    hub.update(0.1, t);
    hub.scene.updateMatrixWorld(true);
    const centre = paw.getWorldPosition(new THREE.Vector3());
    const wide = paw.getWorldScale(new THREE.Vector3()).x / (centre.distanceTo(view.position) * Math.tan(THREE.MathUtils.degToRad(21))) * height / 2;
    const [x, y] = px(centre);
    return PAINT.map(([x0, y0, x1, y1]) => [x + x0 * wide, y + y0 * wide, x + x1 * wide, y + y1 * wide]);
  };
  /** Every triangle of these things, on screen. */
  const drawn = (things) => {
    const out = [];
    for (const thing of things) thing.traverse((o) => {
      if (!o.isMesh) return;
      o.updateWorldMatrix(true, false);
      const at = o.geometry.getAttribute('position'), index = o.geometry.index, v = new THREE.Vector3();
      const points = Array.from({ length: at.count }, (_, i) => px(v.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld)));
      for (let i = 0; i < (index?.count ?? at.count); i += 3) out.push([0, 1, 2].map((k) => points[index ? index.getX(i + k) : i + k]));
    });
    return out;
  };
  return { hub, drawn, pawAt };
}
const around = (parts) => [0, 1].map((i) => Math.min(...parts.map((p) => p[i]))).concat([2, 3].map((i) => Math.max(...parts.map((p) => p[i]))));
/** Points all over the print: an oval in each of its boxes. */
const ink = (parts) => parts.flatMap(([l, t, r, b]) => {
  const out = [];
  for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) if (i * i + j * j <= 25) out.push([(l + r) / 2 + (i / 5) * (r - l) / 2, (t + b) / 2 + (j / 5) * (b - t) / 2]);
  return out;
});
const inside = ([x, y], [a, b, c]) => {
  const side = (p, q) => Math.sign((q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]));
  const s = [side(a, b), side(b, c), side(c, a)];
  return !(s.includes(1) && s.includes(-1)) && s.some(Boolean);
};
/** What stands on the island at x, z. */
const standing = (hub, x, z) => hub.scene.children.filter((o) => Math.hypot(o.position.x - x, o.position.z - z) < 0.01 && !o.userData.onTap);

test('the paw by the rocket and by the harbour is on the screen, clear of the badge shelf, the stars, other places, the Lookout and the houses', () => {
  for (const [width, height] of PAW_SIZES) {
    for (const kind of ['rocket', 'harbour']) {
      const { hub, drawn, pawAt } = pawOn(width, height, kind);
      // (the shelf at its fullest: GAME.md and style.css give it the top left, at most 460 px wide, 680 in portrait)
      const right = 32 + (height > width ? Math.min(0.84 * width, 680) : Math.min(0.4 * width, 460));
      const own = kind === 'rocket' ? 3.2 : 4.2; // (the paw may lie on its own place's tap area: both lead there)
      const obstacles = {
        "other places' tap areas": drawn(hub.tappables.filter((o) => o.userData.zone && o.geometry.parameters?.radiusTop !== own && o.geometry.parameters?.height)),
        [kind]: kind === 'rocket' ? drawn([hub.placeGroups.rocket.userData.rocket]) : drawn([hub.placeGroups.harbour]),
        Lookout: drawn(standing(hub, 0, -10.5)),
        houses: drawn([[-20, 2.5], [20, 2.5], [-11, -14], [11, -14]].flatMap(([x, z]) => standing(hub, x, z))),
        shelf: [[[0, 0], [right, 0], [right, 101]], [[0, 0], [right, 101], [0, 101]]],
      };
      obstacles.stars = drawn(Object.values(hub.markers).map((m) => m.big));
      for (const [what, list] of Object.entries(obstacles)) assert.ok(list.length, `found the ${what}`);
      for (let t = 0; t < 3; t += 0.1) {
        const parts = pawAt(t);
        const [left, top, edge, bottom] = around(parts);
        const where = `${kind} paw ${left.toFixed(0)},${top.toFixed(0)}-${edge.toFixed(0)},${bottom.toFixed(0)} at ${width}x${height}`;
        assert.ok(left >= 0 && edge <= width && top >= 0 && bottom <= height, `${where} is off the screen`);
        const paint = ink(parts);
        for (const [what, list] of Object.entries(obstacles)) {
          const near = list.filter((tri) => [0, 1].every((i) => Math.min(...tri.map((p) => p[i])) <= [edge, bottom][i] && Math.max(...tri.map((p) => p[i])) >= [left, top][i]));
          assert.ok(!near.some((tri) => paint.some((p) => inside(p, tri))), `${where} covers the ${what}`);
        }
      }
    }
  }
  Object.assign(globalThis, { innerWidth: 1180, innerHeight: 820 });
});

test('the paw by the rocket and by the harbour is nearer to its own place than to any other', () => {
  for (const [width, height] of PAW_SIZES) {
    for (const kind of ['rocket', 'harbour']) {
      const { hub, drawn, pawAt } = pawOn(width, height, kind);
      /** A place is what she sees of it: its star and the thing itself. */
      const seen = Object.fromEntries(Object.entries(hub.markers).map(([place, { big }]) => {
        const thing = hub.placeGroups[place];
        return [place, drawn([big, ...(thing ? [thing] : standing(hub, 0, -10.5))]).flat()]; // (no group: the Lookout)
      }));
      for (const t of [Math.asin(2 / Math.PI) / 4.5]) { // the middle height of the bounce, over time
        const [left, top, right, bottom] = around(pawAt(t));
        const x = (left + right) / 2, y = (top + bottom) / 2;
        const near = Object.fromEntries(Object.entries(seen).map(([place, points]) =>
          [place, points.reduce((d, p) => Math.min(d, Math.hypot(p[0] - x, p[1] - y)), Infinity)]));
        const [next, away] = Object.entries(near).filter(([place]) => place !== kind).sort((a, b) => a[1] - b[1])[0];
        assert.ok(near[kind] < away, `${kind} paw at ${width}x${height} is ${near[kind].toFixed(0)} px from the ${kind} and ${away.toFixed(0)} from ${next}`);
      }
    }
  }
  Object.assign(globalThis, { innerWidth: 1180, innerHeight: 820 });
});
