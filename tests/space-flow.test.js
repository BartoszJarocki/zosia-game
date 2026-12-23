import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const root = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const noop = () => {};
globalThis.window = { addEventListener: noop, removeEventListener: noop };
globalThis.location = { search: '' };
globalThis.innerWidth = 1180;
globalThis.innerHeight = 820;
globalThis.document = { querySelector: () => null, createElement() {
  const canvas = { width: 0, height: 0 };
  const ctx = new Proxy({ canvas, createRadialGradient: () => ({ addColorStop: noop }), createLinearGradient: () => ({ addColorStop: noop }), measureText: () => ({ width: 30 }) }, { get: (o, k) => k in o ? o[k] : noop });
  canvas.getContext = () => ctx;
  return canvas;
} };
const saved = new Map();
globalThis.localStorage = { getItem: (key) => saved.get(key), setItem: (key, value) => saved.set(key, value) };
globalThis.__attention = 'ok';
globalThis.__checks = 0;
globalThis.__lines = [];
globalThis.__numbers = [];
// Exercise the real Stage and scene builders without a WebGL context or audio device.
const engine = readFileSync(root + '/src/engine.js', 'utf8');
const base = engine.slice(engine.indexOf('export class Stage'), engine.indexOf('\nlet current'));
const hopSource = engine.slice(engine.indexOf('export function hop('), engine.indexOf('/** "I felt that"'));
registerHooks({ load(url, context, next) {
  let source;
  if (url.endsWith('?raw')) source = `export default ${JSON.stringify(readFileSync(new URL(url), 'utf8'))};`;
  if (url.endsWith('/src/engine.js')) source = `import * as THREE from 'three';
    export const camera = new THREE.PerspectiveCamera(42, 1180 / 820, 0.1, 500);
    export const renderer = { domElement: { getBoundingClientRect: () => ({ left: 0, top: 0, width: innerWidth, height: innerHeight }) }, info: { autoReset: true, render: { calls: 0 }, reset() {} }, getRenderTarget() { return null; }, setRenderTarget() {}, render() {} };
    export const ease = { inOut: (x) => x, linear: (x) => x };
    export const animate = async (ms, fn) => { if (ms === globalThis.__heldMs) await globalThis.__held; for (let i = 0; i <= 20; i++) { fn(i / 20); globalThis.__onStep?.(ms, i); } };
    export const wait = async () => {};
    ${hopSource}
    ${base}`;
  if (url.endsWith('/src/audio.js')) source = 'export const preload = async () => {}, atHand = () => true; export const say = async (s) => { globalThis.__lines.push([s].flat().join(" ")); await globalThis.__talk; }; export const hush = () => {}; export const unlockAudio = () => {}; export const sfx = { pop() {}, whoosh() {} };';
  if (url.endsWith('/src/ui.js')) source = 'export const badges = { get: () => ({}) }; export const spaceHud = (opts) => { globalThis.__hud = opts; globalThis.__huds = (globalThis.__huds || 0) + 1; }; export const launchHud = () => ({ number(n) { globalThis.__numbers.push(n); }, start(fn) { globalThis.__start = fn; }, remove() {} });';
  if (url.endsWith('/src/session/session.js')) source = 'import { createSession } from "./director.js"; const s = createSession(1); export const getSession = () => s; export const checkAttention = () => { globalThis.__checks++; if (globalThis.__attention === "finish") s.endedEarly = true; return globalThis.__attention; };';
  if (url.endsWith('/src/fx/transition.js')) source = 'export const pawWipe = async (swap) => { await swap(); };';
  return source ? { format: 'module', source, shortCircuit: true } : next(url, context);
} });
const { Space, ROAD_ORDER, LAYOUTS, layoutFor, mapView, parkedPosition } = await import(root + '/src/scenes/space.js');
const { SPACE_FACTS, SPACE_LINES, SPACE_TO } = await import(root + '/src/lang/pl.js');
const { PLACES } = await import(root + '/src/places.js');
const { getSession } = await import(root + '/src/session/session.js');
const { createSession } = await import(root + '/src/session/director.js');
const { getVisited } = await import(root + '/src/progress.js');
const { camera } = await import(root + '/src/engine.js');
const { optimizeScene } = await import(root + '/src/fx/optimize.js');
function frame(s) {
  s.resize?.();
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  const d = s.view.pos.clone().sub(s.view.look);
  d.setLength(Math.max(d.length(), s.view.minWidth / (2 * Math.tan(Math.PI * 21 / 180) * camera.aspect)));
  camera.position.copy(s.view.look).add(d); camera.lookAt(s.view.look); camera.updateMatrixWorld(true);
  s.scene.updateMatrixWorld(true); if (s.rocket) s.tick(0.03, 1);
}

function screenBounds(points) {
  const screen = points.map((p) => p.clone().project(camera));
  return { l: Math.min(...screen.map((p) => p.x)), r: Math.max(...screen.map((p) => p.x)),
    b: Math.min(...screen.map((p) => p.y)), t: Math.max(...screen.map((p) => p.y)) };
}

function visibleBounds(root) {
  root.updateWorldMatrix(true, true);
  const points = [];
  root.traverseVisible((o) => {
    if (!o.geometry || o.isSprite || o.material?.visible === false) return;
    const vertices = o.geometry.getAttribute('position');
    for (let i = 0; i < vertices.count; i++) points.push(new THREE.Vector3().fromBufferAttribute(vertices, i).applyMatrix4(o.matrixWorld));
  });
  return screenBounds(points);
}

const separate = (a, b) => a.l > b.r || a.r < b.l || a.b > b.t || a.t < b.b;
const margin = (b) => b.l >= -0.880001 && b.r <= 0.880001 && b.b >= -0.880001 && b.t <= 0.880001;

test('the built map keeps its rocket, discs and bouncing star inside the margins after resizing', () => {
  const s = new Space({});
  s.enter(); s.collect(); optimizeScene(s.scene);
  for (const [w, h] of [[1180, 820], [1366, 1024], [820, 1180]]) {
    globalThis.innerWidth = w; globalThis.innerHeight = h;
    for (const here of ROAD_ORDER) {
      s.routeIndex = ROAD_ORDER.indexOf(here);
      s.parkRocket();
      for (const suggested of ROAD_ORDER) {
        s.suggested = suggested;
        frame(s);
        const rocket = visibleBounds(s.rocket);
        assert.ok(margin(rocket), `${w}x${h} ${here}: rocket margin`);
        for (const [kind, { at, disc }] of Object.entries(layoutFor(w, h))) {
          const points = Array.from({ length: 64 }, (_, i) => {
            const a = i / 64 * Math.PI * 2;
            return new THREE.Vector3(at[0] + Math.cos(a) * (disc + 0.18), at[1] - 0.02, at[2] + Math.sin(a) * (disc + 0.18));
          });
          const pad = screenBounds(points);
          assert.ok(margin(pad), `${w}x${h} ${kind}: disc margin`);
          assert.ok(separate(rocket, pad), `${w}x${h} ${here}: rocket covers ${kind}`);
          assert.ok(margin(visibleBounds(s.bodies[kind])), `${w}x${h} ${kind}: body margin`);
        }
        for (const t of [0, 0.5, 1, 1.5, 2]) {
          s.updateSuggestion(t);
          const star = visibleBounds(s.suggestion);
          assert.ok(margin(star), `${w}x${h} ${suggested}: star margin`);
          assert.ok(separate(rocket, star), `${w}x${h} ${here}: rocket hides ${suggested} star`);
        }
        const targets = s.stopsOnScreen();
        for (const c of targets) {
          assert.ok(c.r >= 35 && c.x - c.r >= 0 && c.x + c.r <= w && c.y - c.r >= 0 && c.y + c.r <= h, `${w}x${h} ${c.kind}: target`);
          for (const other of targets) if (other !== c) assert.ok(Math.hypot(c.x - other.x, c.y - other.y) > c.r + other.r, `${c.kind} overlaps ${other.kind}`);
        }
      }
    }
  }
  s.exit();
});

test('a game stop carries its badge, a look-only stop none, and Earth shows a small house', () => {
  const s = new Space({});
  s.enter();
  const house = (kind) => { let found = false; s.bodies[kind].traverse((o) => { if (o.userData.home) found = true; }); return found; };
  for (const kind of ROAD_ORDER) {
    assert.equal(s.bodies[kind].children.some((o) => o.isSprite && o.userData.badge === kind), PLACES[kind].game, `${kind}: badge`);
    assert.equal(house(kind), kind === 'earth', `${kind}: house`);
  }
  assert.deepEqual(ROAD_ORDER.filter((kind) => !PLACES[kind].game), ['sun', 'earth', 'uranus', 'neptune']);
  s.exit();
});

test('the trip waits for START, visits every stop, leaves idle visits and returns home', async () => {
  let landed = 0;
  globalThis.__checks = 0;
  const started = [];
  const s = new Space({ hub() { landed++; }, startMission(kind) { started.push(kind); } });
  frame(s);
  s.enter(); s.collect(); optimizeScene(s.scene); frame(s);
  assert.equal(s.state, 'waiting');
  assert.ok(['mercury', 'venus', 'moon', 'mars', 'jupiter', 'saturn', 'pluto', 'blackhole', 'comet', 'stars', 'telescope'].includes(s.suggested), `suggested ${s.suggested}`); // (the director picks among fresh games at random)
  assert.equal(globalThis.__checks, 1);
  let shadow = 0, pointLight = 0;
  s.scene.traverse((o) => { if (o.castShadow || o.receiveShadow) shadow++; if (o.isPointLight) pointLight++; });
  assert.equal(shadow, 0); assert.equal(pointLight, 0);
  let draws = 0;
  s.scene.traverseVisible((o) => {
    if (!o.isMesh && !o.isSprite && !o.isPoints && !o.isLine) return;
    for (const material of [o.material].flat()) {
      if (!material.visible) continue;
      draws += material.transparent && material.side === THREE.DoubleSide && !material.forceSinglePass ? 2 : 1;
    }
  });
  assert.ok(draws + 20 < 100, `${draws} scene draws leave room for the medium post passes`);
  for (const [w, h] of [[1180, 820], [1366, 1024], [820, 1180]]) {
    globalThis.innerWidth = w; globalThis.innerHeight = h; frame(s);
    const circles = s.stopsOnScreen();
    assert.equal(circles.length, 14);
    for (const c of circles) assert.ok(c.r >= 35 && c.x - c.r >= 0 && c.x + c.r <= w && c.y - c.r >= 0 && c.y + c.r <= h, JSON.stringify(c));
  }
  for (const kind of ROAD_ORDER) {
    const before = started.length;
    const visited = getVisited()[kind];
    await s.tapStop(kind); frame(s);
    assert.equal(s.at, kind);
    assert.equal(s.visiting, kind);
    assert.equal(s.state, 'visiting');
    assert.equal(s.stopsOnScreen().length, 1);
    assert.equal(started.length, before, 'a stop lets her listen before playing');
    const hud = globalThis.__hud;
    const [name, first, second, third] = SPACE_FACTS[kind];
    const cue = kind === 'sun' ? SPACE_LINES.more : [];
    assert.equal(globalThis.__lines.at(-1), [name, first, ...cue].join(' '));
    hud.onReplay();
    await s.tapStop(kind);
    hud.onReplay();
    hud.onNext();
    await s.tapStop(kind);
    hud.onReplay();
    assert.deepEqual(globalThis.__lines.slice(-6), [first, second, second, third, third, third], kind);
    if (PLACES[kind].game) {
      assert.equal(getVisited()[kind], visited, 'only a mission start records the game visit');
      hud.onPlay();
      assert.equal(started.at(-1), kind);
    } else {
      assert.ok(!hud.onPlay);
      assert.equal(getVisited()[kind], (visited || 0) + 1);
    }
    await hud.onBack(); frame(s);
    assert.equal(s.state, 'waiting');
    assert.equal(s.visiting, null);
    const after = globalThis.__lines.length;
    hud.onPlay?.();
    hud.onReplay();
    assert.equal(globalThis.__lines.length, after);
    assert.equal(started.length, before + Number(PLACES[kind].game));
  }
  await s.tapStop('uranus');
  s.idleAt = performance.now() - 1; frame(s);
  await new Promise(setImmediate);
  assert.equal(s.state, 'waiting');
  await s.tapStop('earth');
  assert.equal(landed, 0);
  await globalThis.__hud.onLand();
  await new Promise(setImmediate);
  assert.equal(landed, 1); s.exit();
  const interrupted = new Space({ hub() { landed++; } });
  interrupted.enter(); frame(interrupted);
  const trip = interrupted.tapStop('comet');
  await interrupted.returnHome();
  await trip;
  assert.equal(interrupted.state, 'returning');
  assert.equal(interrupted.visiting, null);
  assert.equal(landed, 2);
  interrupted.exit();
  const launch = new Space({ hub() {} }, { launch: true });
  launch.enter(); launch.collect(); optimizeScene(launch.scene);
  await new Promise(setImmediate);
  assert.equal(launch.state, 'launch');
  assert.deepEqual(globalThis.__numbers, [5, 4, 3, 2, 1]);
  assert.ok(globalThis.__start);
  launch.inviteAt = performance.now() - 1; frame(launch);
  assert.equal(launch.state, 'launch');
  assert.ok(globalThis.__lines.includes('Naciśnij wielki guzik START!'));
  globalThis.__start();
  await new Promise(setImmediate);
  await new Promise(setImmediate);
  assert.equal(launch.state, 'waiting');
  assert.ok(globalThis.__lines.includes('To nasza Ziemia!'));
  launch.exit();
});

test('the last fact flies to the next planet without a map invitation, then finishes at Neptune', async () => {
  const s = new Space({});
  globalThis.__attention = 'tired';
  s.enter();
  globalThis.__attention = 'ok';
  assert.equal(s.suggested, 'earth');
  const checks = globalThis.__checks;
  await s.tapStop('sun');
  for (const next of ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune']) {
    const hud = globalThis.__hud;
    hud.onNext();
    hud.onNext();
    const before = globalThis.__lines.length;
    await hud.onNext();
    assert.equal(s.visiting, next);
    assert.deepEqual(globalThis.__lines.slice(before), [SPACE_TO[next], SPACE_FACTS[next].slice(0, 2).join(' ')]);
    assert.equal(globalThis.__checks, checks);
  }
  globalThis.__hud.onNext();
  globalThis.__hud.onNext();
  await globalThis.__hud.onNext();
  assert.equal(s.state, 'waiting');
  assert.equal(s.at, 'neptune');
  assert.equal(globalThis.__checks, checks + 1);
  s.exit();
});

test('the last fact at a standalone stop returns to the map at that stop', async () => {
  const s = new Space({});
  s.enter();
  for (const kind of ['moon', 'pluto', 'blackhole', 'comet', 'stars']) {
    await s.tapStop(kind);
    globalThis.__hud.onNext();
    globalThis.__hud.onNext();
    await globalThis.__hud.onNext();
    assert.equal(s.state, 'waiting', kind);
    assert.equal(s.at, kind);
  }
  s.exit();
});

test('the Moon play button starts the mission and returning parks there', async () => {
  const missions = [];
  const before = getVisited().moon;
  const visits = getSession().visited?.moon ?? 0;
  const s = new Space({ startMission(kind) { missions.push(kind); } });
  s.enter(); frame(s);
  await s.tapStop('moon');
  assert.deepEqual(missions, []);
  globalThis.__hud.onPlay();
  assert.deepEqual(missions, ['moon']);
  assert.equal(getVisited().moon, before, 'left to startMission, so one arrival is one visit');
  assert.equal(getSession().visited.moon, visits + 1);
  assert.equal(s.routeIndex, 4);
  assert.equal(s.road.visible, false);
  s.exit();
  const returned = new Space({}, { at: 'moon' });
  returned.enter(); frame(returned);
  assert.equal(returned.routeIndex, 4);
  assert.equal(returned.state, 'waiting');
  assert.equal(globalThis.__lines.at(-1), 'Lecimy dalej czy do domu?');
  returned.exit();
});

test('map entries check attention once; idle invitations never force a finale flight', async () => {
  const session = getSession();
  session.missionsCompleted = session.targetMissions;
  const s = new Space({});
  globalThis.__checks = 0;
  s.enter(); frame(s);
  assert.equal(globalThis.__checks, 1);
  assert.equal(s.state, 'waiting');
  assert.equal(s.suggested, 'earth');
  assert.equal(globalThis.__lines.at(-1), 'Czas wracać do domu! Polecimy na Ziemię?');
  s.nudgeAt = performance.now() - 1;
  s.activity();
  assert.ok(s.nudgeAt > performance.now() + 24000);
  const due = s.nudgeAt;
  s.resumed(10000);
  assert.equal(s.nudgeAt, due + 10000);
  for (let n = 1; n <= 2; n++) {
    s.nudgeAt = performance.now() - 1;
    frame(s);
    assert.equal(s.nudges, n);
    assert.equal(s.state, 'waiting');
  }
  assert.equal(s.nudgeAt, null);
  const lines = globalThis.__lines.length;
  for (let i = 0; i < 120; i++) s.tick(1, i);
  assert.equal(globalThis.__checks, 1);
  assert.equal(globalThis.__lines.length, lines);
  await s.tapStop('uranus');
  assert.equal(s.visiting, 'uranus');
  assert.equal(s.nudgeAt, null);
  assert.equal(globalThis.__checks, 1);
  await s.backToMap();
  assert.equal(globalThis.__checks, 2);
  assert.equal(s.suggested, 'earth');
  s.exit();

  session.missionsCompleted = 0;
  globalThis.__attention = 'tired';
  let invitedHome = 0;
  const tired = new Space({ hub() { invitedHome++; } });
  tired.enter(); frame(tired);
  assert.equal(tired.state, 'waiting');
  assert.equal(tired.suggested, 'earth');
  await tired.tapStop('earth');
  assert.equal(invitedHome, 1);
  tired.exit();

  globalThis.__attention = 'ok';
  session.finaleDone = true;
  const free = new Space({});
  free.enter(); frame(free);
  assert.equal(free.suggested, null);
  assert.equal(free.suggestion.visible, false);
  assert.equal(free.nudgeAt, null);
  free.exit();

  session.finaleDone = false;
  let landed = 0;
  globalThis.__attention = 'finish';
  const finish = new Space({ hub() { landed++; } });
  finish.enter();
  await new Promise(setImmediate);
  assert.equal(finish.state, 'returning');
  assert.equal(landed, 1);
  assert.equal(session.endedEarly, true);
  assert.ok(globalThis.__lines.includes('Robi się późno. Wracamy do domu!'));
  finish.exit();
});

function wideMap(game = {}, opts = {}) {
  Object.assign(getSession(), createSession(1), { visited: {}, endedEarly: false });
  globalThis.__attention = 'ok';
  globalThis.__onStep = null;
  turn({ resize() {} }, ...WIDE_IPAD);
  return new Space(game, opts);
}

/** She holds the iPad the other way: the engine reshapes the camera, then the map hears the resize (several times on an iPad). */
function turn(s, width, height, events = 1) {
  globalThis.innerWidth = width;
  globalThis.innerHeight = height;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  for (let i = 0; i < events; i++) s.resize();
}
const UPRIGHT_IPAD = [1024, 1366], WIDE_IPAD = [1366, 1024];
const onScreen = (s) => { frame(s); return Object.fromEntries(s.stopsOnScreen().map((c) => [c.kind, c])); };
const nearestStop = (s) => {
  const stops = onScreen(s), p = s.rocket.position.clone().project(camera);
  const x = (p.x + 1) / 2 * innerWidth, y = (1 - p.y) / 2 * innerHeight;
  return Object.values(stops).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0].kind;
};
/** The road she sees climbs from the Sun to the stars and never crosses itself. */
function assertUpright(s, stops = onScreen(s)) {
  assert.equal(Object.keys(stops).length, 14);
  for (const c of Object.values(stops)) assert.ok(c.x - c.r >= 0 && c.x + c.r <= innerWidth && c.y - c.r >= 0 && c.y + c.r <= innerHeight, `${c.kind} off screen`);
  for (let i = 3; i < ROAD_ORDER.length; i++) assert.ok(stops[ROAD_ORDER[i]].y < stops[ROAD_ORDER[i - 3]].y, `${ROAD_ORDER[i]} is not above ${ROAD_ORDER[i - 3]}`);
  const road = s.curve.getSpacedPoints(300).map((p) => p.clone().project(camera));
  const side = (a, b, c) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
  for (let i = 0; i + 1 < road.length; i++) for (let j = i + 2; j + 1 < road.length; j++) {
    const [a, b, c, d] = [road[i], road[i + 1], road[j], road[j + 1]];
    assert.ok(side(a, b, c) === side(a, b, d) || side(c, d, a) === side(c, d, b), 'the road crosses itself');
  }
}

test('turning the iPad on the map draws the other road, keeps the rocket at its stop and moves the names with the stops', async () => {
  const s = wideMap();
  s.enter(); s.collect(); frame(s);
  await s.tapStop('saturn');
  await s.backToMap();
  const wide = onScreen(s), parked = s.rocket.position.clone();
  turn(s, ...UPRIGHT_IPAD, 3);
  assertUpright(s);
  assert.equal(s.at, 'saturn');
  assert.equal(nearestStop(s), 'saturn');
  const stops = onScreen(s);
  for (const { kind, x, y } of globalThis.__hud.labels) {
    const at = { x: x / 100 * innerWidth, y: y / 100 * innerHeight };
    assert.ok(Math.abs(at.x - stops[kind].x) < 20 && at.y > stops[kind].y, `the name of ${kind} is not under it`);
  }
  turn(s, ...WIDE_IPAD, 3);
  const back = onScreen(s);
  for (const kind of ROAD_ORDER) assert.ok(Math.hypot(back[kind].x - wide[kind].x, back[kind].y - wide[kind].y) < 1, `${kind} is back`);
  assert.ok(s.rocket.position.distanceTo(parked) < 1e-6, 'the rocket is back where it waited');
  s.exit();
});

test('twenty turns leave nothing behind, and several resize events in one turn build the road once', () => {
  const s = wideMap();
  s.enter(); s.collect(); optimizeScene(s.scene);
  const alive = new Set();
  let freed = 0;
  const count = () => s.scene.traverse((o) => {
    for (const thing of [o.geometry, ...[o.material].flat().map((m) => m?.map)]) {
      if (!thing || alive.has(thing)) continue;
      alive.add(thing);
      thing.addEventListener('dispose', () => { alive.delete(thing); freed++; });
    }
  });
  count();
  const sizes = [], frees = [];
  for (let i = 1; i <= 20; i++) {
    freed = 0;
    turn(s, ...(i % 2 ? UPRIGHT_IPAD : WIDE_IPAD), i < 11 ? 1 : 5);
    count();
    sizes.push(alive.size);
    frees.push(freed);
  }
  assert.equal(sizes[19], sizes[1], 'geometries and textures after turn 20 as after turn 2');
  assert.equal(frees[19], frees[1], 'five events free no more than one');
  s.exit();
});

test('a turn during a flight ends the flight at the stop she tapped, on the new road', async () => {
  const s = wideMap();
  s.enter(); s.collect(); frame(s);
  globalThis.__onStep = (ms, i) => {
    if (ms <= 1100) return;
    if (i === 10) turn(s, ...UPRIGHT_IPAD, 2);
    if (i === 11) assert.ok(s.rocket.userData.flame.visible, 'the flame stays lit');
    if (i === 20) globalThis.__onStep = null;
  };
  await s.tapStop('neptune');
  assert.equal(s.visiting, 'neptune');
  await s.backToMap();
  assertUpright(s);
  assert.equal(s.at, 'neptune');
  assert.equal(nearestStop(s), 'neptune');
  s.exit();
});

test('a turn after the rocket has arrived, while Chase is still saying where, moves it to that stop on the new road', async () => {
  const s = wideMap();
  s.enter(); s.collect(); frame(s);
  let done;
  globalThis.__talk = new Promise((resolve) => { done = resolve; });
  const flight = s.tapStop('jupiter');
  await new Promise(setImmediate);
  try {
    turn(s, ...UPRIGHT_IPAD);
    frame(s);
    const onto = (o) => o.getWorldPosition(new THREE.Vector3()).project(camera);
    const rocket = onto(s.rocket), far = (kind) => Math.hypot((onto(s.bodies[kind]).x - rocket.x) * innerWidth, (onto(s.bodies[kind]).y - rocket.y) * innerHeight);
    assert.equal(ROAD_ORDER.reduce((a, b) => (far(b) < far(a) ? b : a)), 'jupiter', `the rocket is at ${rocket.x.toFixed(2)}, ${rocket.y.toFixed(2)} of the screen`);
  } finally {
    globalThis.__talk = null; // (or every later line would wait for this one)
    done();
  }
  await flight;
  assert.equal(s.visiting, 'jupiter');
  s.exit();
});

test('a turn during a visit leaves her planet, its picture and its words alone, and the map is upright when she leaves', async () => {
  const s = wideMap();
  s.enter(); s.collect(); frame(s);
  await s.tapStop('mercury');
  globalThis.__hud.onNext();
  assert.ok(s.show, 'the second fact of Mercury has a picture');
  const picture = s.show, lines = globalThis.__lines.length, huds = globalThis.__huds;
  const place = () => { frame(s); return s.bodies.mercury.getWorldPosition(new THREE.Vector3()).project(camera); };
  const wide = place();
  turn(s, ...UPRIGHT_IPAD, 3);
  const tall = place();
  assert.ok(Math.abs(wide.x - tall.x) < 0.05 && Math.abs(wide.y - tall.y) < 0.05, 'the planet stays in the middle');
  assert.equal(s.show, picture);
  assert.equal(picture.parent.parent, s.bodies.mercury);
  assert.equal(globalThis.__lines.length, lines, 'nothing is said again');
  assert.equal(globalThis.__huds, huds, 'what she is reading, and the planets lighting up in turn, are not replaced');
  globalThis.__onStep = (ms, i) => {
    if (ms !== 1100 || i !== 0) return;
    const now = s.bodies.mercury.getWorldPosition(new THREE.Vector3());
    frame(s);
    const seen = now.project(camera);
    assert.ok(Math.abs(seen.x) < 0.05 && Math.abs(seen.y) < 0.2, `her planet jumps to ${seen.x.toFixed(2)}, ${seen.y.toFixed(2)} as the camera leaves`);
    globalThis.__onStep = null;
  };
  await s.backToMap();
  assertUpright(s);
  assert.equal(nearestStop(s), 'mercury');
  s.exit();
});

for (const [name, leave] of [['back to the map', (s) => s.backToMap()], ['home', (s) => s.returnHome()]]) {
  test(`a turn while the camera glides ${name} ends on the upright map`, async () => {
    const s = wideMap({ hub() {} });
    s.enter(); s.collect(); frame(s);
    await s.tapStop('mars');
    let end = null;
    globalThis.__onStep = (ms, i) => {
      if (ms > 1100 || ms < 800) return;
      if (i === 10) turn(s, ...UPRIGHT_IPAD, 2);
      if (i === 20) end = s.view.pos.clone();
    };
    await leave(s);
    globalThis.__onStep = null;
    const upright = mapView(...UPRIGHT_IPAD, s.at, s.suggested);
    assert.ok(end.distanceTo(upright.pos) < 2, `the glide ends ${end.distanceTo(upright.pos).toFixed(1)} from the upright map`);
    s.exit();
  });
}

test('a turn during the flight home frames the upright road and still lands her on the island', async () => {
  let landed = 0;
  const s = wideMap({ hub() { landed++; } });
  s.enter(); s.collect(); frame(s);
  await s.tapStop('jupiter');
  await s.backToMap();
  globalThis.__onStep = (ms, i) => { if (ms > 1100 && i === 10) { globalThis.__onStep = null; turn(s, ...UPRIGHT_IPAD, 2); } };
  await s.returnHome();
  assert.equal(landed, 1);
  frame(s);
  assert.equal(s.at, 'earth');
  const upright = mapView(...UPRIGHT_IPAD, 'earth');
  assert.ok(s.view.pos.distanceTo(upright.pos) < 2, `the camera is ${s.view.pos.distanceTo(upright.pos).toFixed(1)} from the upright map`);
  s.exit();
});

test('a turn during the launch leaves the rocket on its pad, and the map comes up upright', async () => {
  const s = wideMap({ hub() {} }, { launch: true });
  s.enter(); s.collect(); optimizeScene(s.scene);
  await new Promise(setImmediate);
  const pad = s.rocket.position.clone();
  turn(s, ...UPRIGHT_IPAD, 3);
  assert.deepEqual(s.rocket.position.toArray(), pad.toArray());
  globalThis.__start();
  await new Promise(setImmediate);
  await new Promise(setImmediate);
  assert.equal(s.state, 'waiting');
  assertUpright(s);
  assert.equal(nearestStop(s), 'earth');
  s.exit();
});

test('a planet caught in the air by a turn lands where the upright road puts it', async () => {
  const s = wideMap();
  s.enter(); s.collect(); frame(s);
  await s.tapStop('venus');
  turn(s, ...UPRIGHT_IPAD);
  let land;
  globalThis.__held = new Promise((resolve) => { land = resolve; });
  globalThis.__heldMs = 600;
  await s.tapStop('venus'); // (the planet hops)
  await s.backToMap();
  const { r } = LAYOUTS.portrait.venus, stop = s.curve.getPoint(ROAD_ORDER.indexOf('venus') / (ROAD_ORDER.length - 1));
  stop.y += r * 0.55;
  let frames = 0;
  globalThis.__onStep = (ms) => {
    if (ms !== 600) return;
    frames++;
    assert.ok(s.bodies.venus.position.distanceTo(stop) <= r * 0.12 + 1e-6, 'Venus hops somewhere off its stop');
  };
  land();
  await new Promise(setImmediate);
  globalThis.__heldMs = globalThis.__onStep = null;
  assert.equal(frames, 21);
  assert.ok(s.bodies.venus.position.distanceTo(stop) < 1e-6, 'Venus is off its stop on the road');
  assertUpright(s);
  s.exit();
});

for (const [way, from, to] of [['upright', WIDE_IPAD, UPRIGHT_IPAD], ['sideways', UPRIGHT_IPAD, WIDE_IPAD]]) {
  test(`a turn ${way}, a tap on the Sun and a tap back at once leave the rocket at its stop, its own size`, async () => {
    const s = wideMap();
    turn({ resize() {} }, ...from);
    s.enter(); s.collect(); frame(s);
    await s.tapStop('sun');
    for (let i = 1; i < SPACE_FACTS.sun.length; i++) await s.tapStop('sun'); // (to a fact with no picture: there the rocket hops)
    turn(s, ...to);
    let land;
    globalThis.__held = new Promise((resolve) => { land = resolve; });
    globalThis.__heldMs = 500;
    await s.tapStop('sun');
    assert.ok(s.rocket.userData.hopping, 'the rocket hops');
    await s.backToMap();
    land();
    await new Promise(setImmediate);
    globalThis.__heldMs = null;
    const stop = parkedPosition('sun', layoutFor(...to));
    assert.ok(s.rocket.position.distanceTo(stop) < 1e-6, `the rocket is ${s.rocket.position.distanceTo(stop).toFixed(1)} from its stop`);
    assert.deepEqual(s.rocket.scale.toArray(), [1.05, 1.05, 1.05]);
    s.exit();
  });

  test(`a turn ${way} during lift-off leaves the rocket climbing straight up from its pad`, async () => {
    const s = wideMap({ hub() {} }, { launch: true });
    turn({ resize() {} }, ...from);
    s.enter(); s.collect(); optimizeScene(s.scene);
    await new Promise(setImmediate);
    const climb = [];
    globalThis.__onStep = (ms, i) => {
      if (ms !== 5200) return;
      if (i === 8) turn(s, ...to, 5);
      climb.push([s.rocket.position.clone(), s.rocket.scale.x]);
    };
    globalThis.__start();
    await new Promise(setImmediate);
    await new Promise(setImmediate);
    globalThis.__onStep = null;
    assert.equal(climb.length, 21);
    for (const [i, [at, size]] of climb.entries()) {
      assert.deepEqual([at.x, at.z, size], [0, 0, 1.8], `step ${i}: the rocket left its pad's column`);
      if (i) assert.ok(at.y > climb[i - 1][0].y, `step ${i}: the rocket does not climb`);
    }
    assert.equal(s.state, 'waiting');
    assert.ok(s.rocket.position.distanceTo(parkedPosition('earth', layoutFor(...to))) < 1e-6, 'the rocket waits by Earth');
    s.exit();
  });
}

for (const [name, leave] of [['to the next planet', (s) => s.backToMap('jupiter')], ['home', (s) => s.returnHome()]]) {
  test(`two turns while the camera glides ${name} end on the map of the shape she holds`, async () => {
    const s = wideMap({ hub() {} });
    s.enter(); s.collect(); frame(s);
    await s.tapStop('mars');
    let off = null;
    globalThis.__onStep = (ms, i) => {
      if (off !== null || (ms !== 1100 && ms !== 800)) return;
      if (i === 5) turn(s, ...UPRIGHT_IPAD, 2);
      if (i === 12) turn(s, ...WIDE_IPAD, 2);
      if (i === 20) off = s.view.pos.distanceTo(mapView(...WIDE_IPAD, s.at, s.suggested).pos);
    };
    await leave(s);
    globalThis.__onStep = null;
    assert.ok(off < 0.5, `the glide ends ${off?.toFixed(1)} from the map`);
    s.exit();
  });
}

/** Calls seen(x, y) for every corner of every shape a stop draws, in screen pixels. */
function drawn(body, seen) {
  body.traverseVisible((o) => {
    if (!o.isMesh || o === body.userData.hit) return;
    const at = o.geometry.getAttribute('position');
    for (let i = 0; i < at.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld).project(camera);
      seen((v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight);
    }
  });
}

test('held upright the stops as drawn fill at least three quarters of the height', () => {
  for (const size of [[1024, 1366], [820, 1180]]) {
    const s = wideMap();
    s.enter(); s.collect(); turn(s, ...size); frame(s);
    let top = Infinity, bottom = -Infinity;
    for (const body of Object.values(s.bodies)) drawn(body, (x, y) => { top = Math.min(top, y); bottom = Math.max(bottom, y); });
    const share = (bottom - top) / size[1];
    assert.ok(share >= 0.75, `${size.join('x')}: ${(100 * share).toFixed(1)}%`);
    s.exit();
  }
});

test('held upright, in every shape of window, no stop and no badge is under the heading', () => {
  for (const [width, height] of [[1024, 1366], [820, 1180], [1024, 1024], [981, 1024], [678, 1024], [507, 1024]]) {
    const s = wideMap();
    s.enter(); s.collect(); turn(s, width, height); frame(s);
    // the heading as style.css draws it held upright: "Kosmos" with a sparkle each side
    const font = Math.min(0.068 * Math.min(width, height), 0.056 * height, 72), top = 0.016 * height;
    const heading = { left: width / 2 - 2.55 * font, right: width / 2 + 2.55 * font, bottom: top + 1.1 * font };
    const under = (x, y, r = 0) => Math.hypot(Math.max(heading.left - x, 0, x - heading.right), Math.max(top - y, 0, y - heading.bottom)) <= r;
    const onto = (v) => { v.project(camera); return { x: (v.x + 1) / 2 * width, y: (1 - v.y) / 2 * height }; };
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    for (const [kind, body] of Object.entries(s.bodies)) {
      body.traverseVisible((o) => {
        if (!o.userData.badge) return;
        const centre = o.getWorldPosition(new THREE.Vector3()), c = onto(centre.clone()), edge = onto(centre.addScaledVector(right, o.scale.x / 2));
        assert.ok(!under(c.x, c.y, edge.x - c.x), `${width}x${height}: the badge of ${kind} is under the heading`);
      });
      drawn(body, (x, y) => assert.ok(!under(x, y), `${width}x${height}: ${kind} is under the heading`));
    }
    s.exit();
  }
});

test('held upright, no name is printed over another stop', () => {
  for (const [width, height] of [[1024, 1366], [820, 1180], [678, 1024]]) {
    const s = wideMap();
    s.enter(); s.collect(); turn(s, width, height); frame(s);
    const font = 0.024 * width; // (.space-name held upright)
    const names = globalThis.__hud.labels.map((l) => ({ ...l, x: l.x / 100 * width, y: l.y / 100 * height }));
    for (const [kind, body] of Object.entries(s.bodies)) {
      drawn(body, (x, y) => {
        const over = names.find((n) => n.kind !== kind && Math.abs(x - n.x) < 1.5 * font && Math.abs(y - n.y) < 0.5 * font);
        assert.ok(!over, `${width}x${height}: the name of ${over?.kind} is over ${kind}`);
      });
    }
    s.exit();
  }
});

test('held upright the road is drawn all the way from the Sun to the stars: solid between planets, close beads past Neptune', () => {
  for (const [width, height] of [[1024, 1366], [820, 1180]]) {
    const s = wideMap();
    s.enter(); s.collect(); turn(s, width, height); frame(s);
    const corners = [];
    s.road.traverseVisible((o) => {
      if (!o.isMesh) return;
      const at = o.geometry.getAttribute('position'), { index } = o.geometry;
      for (let i = 0; i < (index ?? at).count; i++) { // (only the corners of triangles that are drawn)
        const v = new THREE.Vector3().fromBufferAttribute(at, index ? index.getX(i) : i).applyMatrix4(o.matrixWorld).project(camera);
        corners.push({ x: (v.x + 1) / 2 * width, y: (1 - v.y) / 2 * height });
      }
    });
    const neptune = ROAD_ORDER.indexOf('neptune') / (ROAD_ORDER.length - 1);
    const stops = Object.values(LAYOUTS.portrait).map(({ at, disc }) => ({ at: new THREE.Vector3(...at), disc }));
    for (let i = 0; i <= 500; i++) {
      const t = i / 500, p = s.curve.getPoint(t);
      if (stops.some(({ at, disc }) => p.distanceTo(at) < disc + 0.8)) continue; // (the road ends under a stop)
      const v = s.road.localToWorld(p).project(camera), x = (v.x + 1) / 2 * width, y = (1 - v.y) / 2 * height;
      const gap = Math.min(...corners.map((c) => Math.hypot(c.x - x, c.y - y))) / width;
      assert.ok(gap < (t <= neptune ? 0.007 : 0.012), `${width}x${height}: no road at ${x.toFixed()}, ${y.toFixed()} (${(gap * width).toFixed()} px away)`);
    }
    s.exit();
  }
});

test('turning the iPad leaves the map as cheap to draw as it was', () => {
  const s = wideMap();
  s.enter(); s.collect(); optimizeScene(s.scene);
  const draws = () => {
    let n = 0;
    s.scene.traverseVisible((o) => { if ((o.isMesh && o.material.visible) || o.isLine || o.isPoints || o.isSprite) n++; });
    return n;
  };
  const before = draws();
  turn(s, ...UPRIGHT_IPAD);
  assert.equal(draws(), before, 'upright');
  turn(s, ...WIDE_IPAD);
  assert.equal(draws(), before, 'and back');
  s.exit();
});
