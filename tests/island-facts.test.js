import test from 'node:test';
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
globalThis.__sounds = [];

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
    export const animate = async (ms, fn) => { if (globalThis.__hold) await new Promise(() => {}); fn(0.5); fn(1); };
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
    export const hush = () => {}; export const unlockAudio = () => {}; export const sfx = new Proxy({}, { get: (_, name) => () => { globalThis.__sounds.push(name); } });`;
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
const { LIVING_SPOTS } = await import('../src/scenes/hub-living.js');
const { addStory } = await import('../src/scenes/hub-stories.js');
const { EVENTS } = await import('../src/adventure/events.js');
const { ISLAND_SHOWS, CATERPILLAR, HATCH, DRINKS, APPLE, SEED, DROP, TRIP } = await import('../src/world/island-facts.js');
const { FRAME } = await import('../src/world/fact-stage.js');
const { dev, startSession, getSession, missionDone } = await import('../src/session/session.js');
const { getSkills, getWorld } = await import('../src/progress.js');
const { learning } = await import('../src/learning/events.js');
const { letterPicture, nearView, GARDEN_SPOTS } = await import('../src/scenes/hub-garden.js');
const { wordChoices } = await import('../src/config.js');
const { SEASONS, seasonOf } = await import('../src/world/season.js');
const more = await import('../src/world/island-facts-more.js');
const { WINTER_SHOWS } = await import('../src/world/island-facts.js');
const { ISLAND_FACTS, ISLAND_QUESTIONS, WINTER_QUESTIONS, SEASON_LINES, WINTER_FACTS, T, allSegments } = await import('../src/lang/pl.js');
const { LEVELS, ALL_LETTERS } = await import('../src/levels/data.js');
const { camera } = await import('../src/engine.js');
const { optimizeScene } = await import('../src/fx/optimize.js');

const flush = () => new Promise(setImmediate);
let clock = 1000;
performance.now = () => clock;
const later = (hub, ms) => { clock += ms; hub.living.move(); };
const KINDS = Object.keys(ISLAND_FACTS);

/** The island as she stands on it, seen from its home camera on a w x h screen. */
async function island([w, h] = [1180, 820], { told = {}, played = [], season = 'summer', greet = false } = {}) {
  dev.season = season; // (never the day the tests run on)
  globalThis.innerWidth = w; globalThis.innerHeight = h;
  startSession();
  getWorld().told = told;
  played.forEach((kind) => missionDone(kind));
  const hub = new Hub({ startMission() {}, map() {} }, { greet });
  if (greet) globalThis.__lines = [];
  hub.enter(); hub.collect();
  const greeting = globalThis.__lines; optimizeScene(hub.scene);
  camera.aspect = w / h;
  const { pos, look, minWidth } = hub.view, dir = pos.clone().sub(look), d = Math.max(dir.length(), minWidth / 2 / Math.tan(THREE.MathUtils.degToRad(21)) / camera.aspect);
  camera.position.copy(look).addScaledVector(dir.normalize(), d);
  camera.lookAt(look); camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
  hub.scene.updateMatrixWorld(true);
  await flush();
  globalThis.__lines = []; globalThis.__sounds = [];
  hub.greeting = greeting;
  return hub;
}
const thing = (hub, kind) => hub.living.things[kind][0].obj;
const spritesAndPoints = (hub) => { let n = 0; hub.scene.traverse((o) => { if (o.isPoints || (o.isSprite && o.parent === hub.scene)) n++; }); return n; };

test('eight things, four facts each, every fact with a picture and on the recording list', () => {
  const segments = allSegments(LEVELS, ALL_LETTERS);
  assert.equal(KINDS.length, 8);
  assert.deepEqual(Object.keys(ISLAND_SHOWS), KINDS);
  for (const kind of KINDS) {
    assert.equal(ISLAND_FACTS[kind].length, 4, kind);
    assert.equal(ISLAND_SHOWS[kind].length, 4, `${kind}: a picture for each`);
    for (const line of ISLAND_FACTS[kind]) { assert.ok(segments.includes(line), line); assert.match(line, /^[A-ZŁŚŻ].*\.$/); assert.ok(line.length < 60, `short enough for her: ${line}`); }
  }
});

test('a tap says one fact and opens its picture; the next tap, on the thing or its picture, tells the other', async () => {
  const hub = await island();
  for (const kind of KINDS) {
    globalThis.__lines = [];
    const obj = thing(hub, kind);
    obj.userData.onTap(obj);
    await flush();
    assert.deepEqual(globalThis.__lines, [ISLAND_FACTS[kind][0]], kind);
    assert.deepEqual([hub.living.open.kind, hub.living.open.i], [kind, 0]);
    hub.living.panel.userData.onTap(hub.living.panel);
    await flush();
    assert.deepEqual(globalThis.__lines, ISLAND_FACTS[kind].slice(0, 2), kind);
    assert.deepEqual([hub.living.open.kind, hub.living.open.i], [kind, 1]);
    assert.equal(hub.living.frame.children.filter((o) => o.userData.framed).length, 1, 'one picture at a time');
  }
  hub.exit();
});

test('a picture stays until it has shown its fact, then goes by itself; a drive closes it at once', async () => {
  const hub = await island(), mill = thing(hub, 'windmill');
  mill.userData.onTap(mill);
  await flush();
  later(hub, 5000);
  assert.ok(hub.living.open, 'still there after 5 s');
  for (let i = 0; i < 12; i++) later(hub, 1000);
  assert.equal(hub.living.open, null);
  assert.equal(hub.living.frame.visible, false);
  assert.equal(hub.living.panel.visible, false, 'nothing invisible is left to tap');
  mill.userData.onTap(mill);
  hub.go('letters');
  await flush();
  assert.equal(hub.living.open, null);
  mill.userData.onTap(mill);
  assert.equal(hub.living.open, null, 'and none opens while she is on her way');
  hub.exit();
});

test('she goes on where she was: the facts she has heard are kept', async () => {
  const hub = await island(undefined, { told: { bird: 1 } }), bird = thing(hub, 'bird');
  bird.userData.onTap(bird);
  assert.equal(hub.living.open.i, 1);
  assert.equal(JSON.parse(saved.get('pup-patrol-progress')).world.told.bird, 2);
  hub.exit();
});

test('after a game one thing she has not asked about stirs, once: no word, no sparkle, no siren, no horn', async () => {
  const stirred = [];
  const spy = (hub) => { for (const [kind, list] of Object.entries(hub.living.things)) for (const t of list) { const stir = t.stir; t.stir = () => { stirred.push(kind); return stir(); }; } };
  const hub = await island(undefined, { told: { cloud: 2, butterfly: 1 } }), before = spritesAndPoints(hub);
  spy(hub);
  hub.showOne(getSession());
  assert.deepEqual(stirred, ['bird']);
  assert.equal(hub.living.open, null, 'a picture opens only when she asks');
  await flush();
  assert.deepEqual(globalThis.__lines, []);
  assert.deepEqual(globalThis.__sounds, ['chirp'], 'only its own sound');
  assert.equal(spritesAndPoints(hub), before);
  hub.exit();
});

test('it stirs when she comes back from a game, not when she comes back without one', async () => {
  const hub = await island(undefined, { played: ['cones'] });
  assert.equal(getSession().shown?.length, 1);
  hub.exit();
  const again = new Hub({ startMission() {}, map() {} });
  again.enter(); again.collect();
  await flush();
  assert.equal(getSession().shown.length, 1);
  again.exit();
});

test('the siren and the police lights only for a rescue; any other drive has an engine', async () => {
  const drives = async (pendingEvent, kind) => {
    const hub = await island(), lights = [];
    getSession().pendingEvent = pendingEvent;
    hub.truck.userData.setFlashing = (on) => lights.push(on);
    await hub.go(kind);
    hub.exit();
    return [globalThis.__sounds.filter((s) => s === 'siren' || s === 'engine').join(), lights.some(Boolean)];
  };
  assert.deepEqual(await drives(null, 'cones'), ['engine', false]);
  assert.deepEqual(await drives('lost-kitten', 'letters'), ['siren', true]);
  assert.deepEqual(await drives('lost-kitten', 'cones'), ['engine', false], 'the story is somewhere else');
  assert.deepEqual(await drives('lookout-alarm', 'lookout'), ['siren', true]);
});

test('a story says what happens, then where to go, and all of it is on the recording list', () => {
  const list = new Set(allSegments(LEVELS, ALL_LETTERS));
  for (const e of EVENTS) for (const line of T[e.line]()) assert.ok(list.has(line), `${e.id}: ${line}`);
  assert.deepEqual(T.eventParcels(), ['Ojej! Listonosz zgubił paczki!', 'Może na pocztę?', 'Dotknij gwiazdki!']);
});

test('every story is on the screen in both shapes, moves, and a tap on it goes to its place', async () => {
  for (const size of [[1180, 820], [1024, 1366]]) {
    const hub = await island(size), went = [];
    hub.go = (kind) => went.push(kind);
    for (const event of EVENTS) {
      const before = new Set(hub.tappables), were = new Set();
      hub.scene.traverse((o) => were.add(o));
      const { nudge } = addStory(hub, event), added = [];
      hub.scene.traverse((o) => { if (!were.has(o)) { added.push(o); o.userData.tick?.(0.016, 3); } });
      assert.ok(added.length, event.id);
      hub.scene.updateMatrixWorld(true);
      const seen = added.filter((o) => o.isMesh || o.isSprite).map((o) => o.getWorldPosition(new THREE.Vector3()).project(camera));
      assert.ok(seen.some((p) => Math.abs(p.x) < 0.97 && Math.abs(p.y) < 0.97), `${event.id} at ${size}`);
      for (const o of hub.tappables) if (!before.has(o)) { went.length = 0; o.userData.onTap(o); assert.deepEqual(went, [event.mission], event.id); }
      nudge();
    }
    hub.exit();
  }
});

test('a story\'s bubble stays behind an open picture', async () => {
  const hub = await island();
  for (const id of ['hungry-chase', 'lost-kitten', 'balloons-escaping']) {
    const were = new Set(); hub.scene.traverse((o) => were.add(o));
    addStory(hub, EVENTS.find((e) => e.id === id));
    const bubbles = []; hub.scene.traverse((o) => { if (!were.has(o) && o.isSprite && o.renderOrder === 5) bubbles.push(o); });
    if (id === 'hungry-chase') assert.equal(bubbles.length, 1);
    const seen = () => bubbles.map((b) => { let o = b; while (o && !o.userData.tick) o = o.parent; o.userData.tick(0.016, 1); return b.material.depthTest; });
    assert.ok(seen().every((d) => d === false), `${id}: in front of the island`);
    hub.living.show('house', 0, thing(hub, 'house'));
    assert.ok(seen().every((d) => d === true), `${id}: behind the picture`);
    hub.living.clear();
  }
  hub.exit();
});

// ---------- the riddle ----------
const HEARD = { windmill: 2, butterfly: 2, bird: 2, cloud: 2, lighthouse: 2, tree: 2, house: 2, boat: 2 };
/** The island after a game, with Chase's riddle about one thing just asked. */
async function riddle(kind, opts = {}) {
  const hub = await island(undefined, { told: { ...HEARD }, ...opts }), answers = [], off = learning.subscribe((e) => answers.push(e));
  hub.living.ask(kind);
  await flush();
  const tap = async (k) => { globalThis.__lines = []; const obj = thing(hub, k); obj.userData.onTap(obj); await flush(); return globalThis.__lines; };
  const quiet = async (ms) => { globalThis.__lines = []; later(hub, ms); await flush(); return globalThis.__lines; };
  const stirred = [];
  for (const [k, list] of Object.entries(hub.living.things)) for (const t of list) { const { stir } = t; t.stir = () => { stirred.push(k); return stir(); }; }
  return { hub, answers, stirred, tap, quiet, end: () => { off(); hub.exit(); } };
}

test('a riddle after a game: Chase asks, she taps the right one, and it tells the fact that answers it', async () => {
  const segments = allSegments(LEVELS, ALL_LETTERS);
  for (const [season, kinds] of [['summer', Object.keys(ISLAND_QUESTIONS)], ['winter', ['cloud', 'bird', 'windmill', 'lighthouse']]]) for (const kind of kinds) {
    const r = await riddle(kind, { season }), line = (season === 'winter' && WINTER_QUESTIONS[kind]) || ISLAND_QUESTIONS[kind];
    assert.deepEqual(globalThis.__lines, ['Mam zagadkę!', line]);
    for (const l of globalThis.__lines) assert.ok(segments.includes(l), l);
    clock += 3000;
    const said = await r.tap(kind), fact = season === 'winter' && kind === 'cloud' ? WINTER_FACTS.cloud : ISLAND_FACTS[kind][{ windmill: 1, butterfly: 1 }[kind] ?? 0];
    assert.deepEqual(said, ['Tak!', fact]);
    assert.equal(r.hub.living.open.kind, kind, 'with its picture');
    assert.equal(r.hub.living.question, null);
    assert.equal(getWorld().told[kind], 2, 'the facts go on where she was');
    assert.equal(r.answers.length, 1);
    const [e] = r.answers;
    assert.deepEqual([e.mission, e.skill, e.item, e.correct, e.firstTry, e.assistLevel, e.latencyMs], ['island', 'nature', kind, true, true, 0, 3000]);
    assert.ok(e.options >= 6);
    assert.deepEqual(globalThis.__sounds.filter((s) => ['fanfare', 'siren', 'win', 'tada', 'no'].includes(s)), [], 'no fuss');
    r.end();
  }
});

test('another thing tells its own fact and the riddle comes again; after two the right one stirs; after three he lets it go', async () => {
  const r = await riddle('bird'), again = ISLAND_QUESTIONS.bird;
  assert.deepEqual(await r.tap('cloud'), [ISLAND_FACTS.cloud[2], again]);
  assert.deepEqual(r.stirred, []);
  assert.deepEqual(await r.tap('windmill'), [ISLAND_FACTS.windmill[2], again]);
  assert.deepEqual(r.stirred, ['bird'], 'a clue, without a word');
  assert.deepEqual(await r.tap('house'), [ISLAND_FACTS.house[2]]);
  assert.equal(r.hub.living.question, null);
  assert.deepEqual(r.answers.map((e) => [e.item, e.correct, e.errorType, e.chosen]), [['bird', false, 'wrongChoice', 'cloud'], ['bird', false, 'wrongChoice', 'windmill'], ['bird', false, 'wrongChoice', 'house']]);
  r.end();
  const s = await riddle('bird');
  await s.tap('cloud'); await s.tap('windmill');
  assert.deepEqual(await s.tap('bird'), ['Tak!', ISLAND_FACTS.bird[0]]);
  assert.deepEqual([s.answers.at(-1).firstTry, s.answers.at(-1).assistLevel, s.answers.at(-1).attempt], [false, 3, 3], 'she was shown it');
  s.end();
});

test('when she is quiet: the riddle once more, then the right one stirs, then nothing', async () => {
  const r = await riddle('lighthouse');
  assert.deepEqual(await r.quiet(5000), []);
  assert.deepEqual(await r.quiet(4000), [ISLAND_QUESTIONS.lighthouse]);
  assert.deepEqual(await r.quiet(8500), []);
  assert.deepEqual(r.stirred, ['lighthouse']);
  assert.ok(r.hub.living.question);
  await r.quiet(8500);
  assert.equal(r.hub.living.question, null);
  assert.deepEqual(await r.quiet(30000), []);
  assert.deepEqual(r.answers, [], 'silence says nothing about what she knows');
  r.end();
});

test('a tap on Chase says the riddle again; a drive or the garden ends it', async () => {
  const r = await riddle('cloud');
  globalThis.__lines = [];
  r.hub.tapPup(); await flush();
  assert.deepEqual(globalThis.__lines, [ISLAND_QUESTIONS.cloud]);
  await r.tap('cloud');
  assert.equal(r.answers[0].assistLevel, 1);
  r.hub.living.ask('bird'); await flush();
  r.hub.go('letters');
  assert.equal(r.hub.living.question, null);
  r.end();
  const g = await riddle('cloud');
  g.hub.leanIn(() => ({ pos: g.hub.view.pos.clone(), look: g.hub.view.look.clone() }));
  assert.equal(g.hub.living.question, null);
  g.end();
});

test('the riddle comes in turn with the things that stir, and never makes her seem tired', async () => {
  const hub = await island(undefined, { told: { ...HEARD } }), session = getSession();
  hub.showOne(session);
  assert.equal(hub.living.question, null, 'first something stirs');
  hub.showOne(session); await flush();
  assert.ok(hub.living.question);
  assert.equal(session.shown.at(-1), `ask:${hub.living.question.kind}`);
  const before = JSON.stringify([session.recentErrors, session.recentLatency, session.pending]), other = thing(hub, 'house');
  other.userData.onTap(other); await flush();
  assert.equal(JSON.stringify([session.recentErrors, session.recentLatency, session.pending]), before);
  hub.exit();
});

test('the sleeping island tells no facts', async () => {
  const hub = await island();
  hub.sleep({ now: true });
  globalThis.__lines = [];
  clock += 10000;
  const boat = thing(hub, 'boat');
  boat.userData.onTap(boat);
  await flush();
  assert.equal(hub.living.open, null);
  assert.deepEqual(globalThis.__lines, T.asleep());
  hub.exit();
});

test('the invitation she cut short comes again after the fact, and only then', async () => {
  const hub = await island(), house = thing(hub, 'house');
  hub.invite = ['Może do Bazy?'];
  hub.cutShort = true;
  house.userData.onTap(house);
  await flush();
  assert.deepEqual(globalThis.__lines, [ISLAND_FACTS.house[0], 'Może do Bazy?']);
  house.userData.onTap(house);
  await flush();
  assert.deepEqual(globalThis.__lines.slice(2), [ISLAND_FACTS.house[1]]);
  hub.exit();
});

test('on every iPad the picture is whole, clear of the thing it is about, and its back stays behind the rim', async () => {
  for (const size of [[1180, 820], [820, 1180], [1366, 1024], [1024, 1366], [1024, 768]]) {
    const hub = await island(size), [w, h] = size;
    for (const kind of KINDS) for (const { obj } of hub.living.things[kind]) {
      const { spot } = hub.living.show(kind, 0, obj);
      clock += 1000;
      hub.living.fit();
      hub.living.frame.updateWorldMatrix(false, true);
      const seen = (x, y, z = 0) => { const p = new THREE.Vector3(x, y, z).applyMatrix4(hub.living.frame.matrixWorld).project(camera); return [(p.x + 1) / 2 * w, (1 - p.y) / 2 * h]; };
      const [left, top] = seen(-FRAME.width / 2, FRAME.height / 2), [right, bottom] = seen(FRAME.width / 2, -FRAME.height / 2);
      assert.ok(left >= 0 && top >= 0 && right <= w && bottom <= h, `${kind} at ${size}: ${[left, top, right, bottom].map(Math.round)}`);
      assert.ok((right - left) > Math.min(w, h) * 0.5, `${kind} at ${size}: big enough to see`);
      const p = spot.clone().project(camera), [x, y] = [(p.x + 1) / 2 * w, (1 - p.y) / 2 * h];
      if (x > 0 && x < w && y > 0 && y < h) assert.ok(x < left || x > right || y < top || y > bottom, `${kind} at ${size}: hides the thing`);
      const [bl, bt] = seen(-1.74, 1.07, -FRAME.depth), [ol, ot] = seen(-FRAME.open.x, FRAME.open.y);
      assert.ok(bl >= left - 0.5 && bt >= top - 0.5, `${kind} at ${size}: the back shows outside the frame`);
      assert.ok(bl <= ol + 0.5 && bt <= ot + 0.5, `${kind} at ${size}: a gap inside the frame`);
    }
    hub.exit();
  }
});

test('every living thing is on the home screen in both shapes, except the boats, which sail', async () => {
  for (const size of [[1180, 820], [1024, 1366]]) {
    const hub = await island(size);
    for (const kind of KINDS.filter((k) => k !== 'boat')) {
      const p = thing(hub, kind === 'house' ? 'house' : kind).getWorldPosition(new THREE.Vector3()).project(camera);
      assert.ok(Math.abs(p.x) < 1 && Math.abs(p.y) < 1, `${kind} at ${size}`);
    }
    hub.exit();
  }
  for (const [name, [x, z]] of Object.entries(LIVING_SPOTS)) assert.ok(Math.hypot(x, z) < 23, `${name} stands on the grass`);
});

test('a miss opens a flower in the grass, rings on the sea, dust on the road and the sand: no pop, no sparkles', async () => {
  const hub = await island(), before = spritesAndPoints(hub);
  const flowersIn = () => hub.scene.children.filter((o) => o.userData.parts?.crown).length;
  hub.touchGround(new THREE.Vector3(-2.5, 0, 21));
  assert.equal(flowersIn(), 1);
  for (let i = 0; i < 30; i++) hub.touchGround(new THREE.Vector3(-8 + i * 0.5, 0, 19));
  assert.equal(flowersIn(), 7, 'a handful at most, however much she taps');
  hub.touchGround(new THREE.Vector3(0, 0, 25.5));
  assert.equal(flowersIn(), 7, 'no flower in the sand');
  assert.deepEqual(globalThis.__sounds, [], 'grass and sand are silent');
  hub.touchGround(new THREE.Vector3(0, 0, 33));
  assert.deepEqual(globalThis.__sounds, ['splash']);
  assert.equal(spritesAndPoints(hub), before, 'no sparkles');
  hub.exit();
});

const at = (kind, i) => { const p = (i === 'winter' ? WINTER_SHOWS[kind] : ISLAND_SHOWS[kind][i])(); return { ...p.userData, move: p.userData.move, root: p }; };
const inside = (o, box) => { o.updateWorldMatrix(true, true); return new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()).applyMatrix4(box.matrixWorld.clone().invert()); };

test('the later pictures show what Chase says', () => {
  const hex = (o) => o.color.getHexString(), warm = (o) => o.color.r - o.color.b;
  const bread = at('windmill', 2); // dough, into the oven, and a brown loaf comes out
  bread.move(1.7); const pale = hex(bread.crust);
  bread.move(5); assert.ok(Math.abs(bread.loaf.position.x - bread.oven) < 0.01, 'it bakes in the oven');
  bread.move(8); assert.ok(bread.loaf.position.x < 0 && hex(bread.crust) !== pale && bread.crust.color.getHSL({}).l < 0.35, 'brown, out of the oven');
  const power = at('windmill', 3); // no light before the wind has turned the blades
  power.move(0.5); const still = power.blades.rotation.z;
  assert.ok(warm(power.pane) < 0);
  power.move(6); assert.ok(power.blades.rotation.z < still - 5 && warm(power.pane) > 0.3, 'the wind turns it and the window is lit');
  const wings = at('butterfly', 2), counted = [0.5, 1.6, 2.6, 3.5, 4.5].map((t) => { wings.move(t); return wings.dots.filter((d) => d.visible).length; });
  assert.deepEqual(counted, [0, 1, 2, 3, 4]);
  const taste = at('butterfly', 3), tongue = () => taste.fly.userData.parts.tongue.scale.x > 0.5; // the feet first, then the tongue
  taste.move(3); assert.ok(taste.rings.some(({ r }) => r.visible) && !tongue());
  taste.move(5.5); assert.ok(taste.rings.every(({ r }) => !r.visible) && tongue());
  const feed = at('bird', 2);
  for (let i = 0; i < 3; i++) {
    feed.move((i + 0.4) * more.FEED.trip); assert.ok(feed.worm.visible, `it brings worm ${i}`);
    feed.move((i + 0.6) * more.FEED.trip); assert.ok(!feed.worm.visible, `and gives it away ${i}`);
  }
  assert.ok(feed.chicks.every((c) => c.userData.beak.scale.y < 0.5), 'all three have eaten');
  const south = at('bird', 3); south.move(1); const from = south.flock.position.x; south.move(7);
  assert.ok(from < -0.6 && south.flock.position.x > 0.5, 'from the yellow trees to the palm');
  const lens = at('cloud', 2); lens.move(0.2); assert.ok(lens.drops.every(({ d }) => !d.visible));
  lens.move(4); assert.ok(lens.drops.every(({ d, x, y }) => d.visible && Math.hypot(x, y) < lens.radius), 'the droplets are in the glass');
  const bow = at('cloud', 3), arc = () => Math.max(...bow.arcs.map((a) => a.material.opacity)); // rain alone makes none
  bow.move(1.9); assert.ok(arc() < 0.01 && !bow.sun.visible);
  bow.move(6); assert.ok(arc() > 0.7 && bow.sun.visible);
  assert.deepEqual(bow.arcs.map((a) => a.geometry.parameters.outerRadius).sort((a, b) => b - a), bow.arcs.map((a) => a.geometry.parameters.outerRadius), 'red on the outside');
  const fire = at('lighthouse', 3); fire.move(0.1); const small = fire.flames[0].scale.y; fire.move(5); assert.ok(fire.flames[0].scale.y > small * 1.8);
  const bees = at('tree', 2);
  bees.move(1.7); assert.ok(bees.buds.every((b) => b.bloom.visible && !b.apple.visible));
  bees.move(10); assert.ok(bees.buds.every((b) => !b.bloom.visible && b.apple.visible), 'apples where the bee has been');
  const trunk = at('tree', 3), years = [0.1, 1.2, 2.45, 3.7, 4.95, 6.2].map((t) => { trunk.move(t); return trunk.rings.filter((r) => r.visible).length; });
  assert.deepEqual(years, [0, 1, 2, 3, 4, 5], 'one ring a year');
  const cat = at('house', 2); cat.move(2.4); assert.ok(cat.feathers[0].visible && !cat.feathers[1].visible && cat.head.rotation.y > 0.3, 'it turns to what its whiskers felt');
  cat.move(5.8); assert.ok(cat.feathers[1].visible && cat.head.rotation.y < -0.3);
  const purr = at('house', 3); purr.move(0.2); assert.ok(purr.eyes.scale.y > 0.9); purr.move(3); assert.ok(purr.eyes.scale.y < 0.1 && purr.waves.some((w) => w.material.opacity > 0.3));
  const moored = at('boat', 2), stays = [], drifts = [];
  for (let t = 3; t < 8.4; t += 0.3) { moored.move(t); stays.push(moored.boat.position.x); drifts.push(moored.leaf.position.x); }
  assert.ok(Math.max(...stays) - Math.min(...stays) < 0.25 && Math.max(...drifts) - Math.min(...drifts) > 2, 'the leaf drifts away, the boat stays');
  const vest = at('boat', 3);
  for (let t = 0; t < 9; t += 0.1) { vest.move(t); assert.ok(vest.girl.position.y + 1.25 * vest.size > vest.water(vest.x, t) + 0.05, `her face is out of the water at ${t.toFixed(1)}`); }
});

test('no picture lets a thing out past its white rim', () => {
  const out = {}; // the worst of each picture, all in one message
  for (const [kind, i] of [...KINDS.flatMap((kind) => ISLAND_SHOWS[kind].map((_, i) => [kind, i])), ['cloud', 'winter']]) {
    const p = at(kind, i), v = new THREE.Vector3();
    for (let t = 0; t < 14; t += 0.35) {
      p.move(t);
      p.root.updateMatrixWorld(true);
      p.root.traverseVisible((o) => {
        if (!o.isMesh || o.material.opacity < 0.05 || o === p.box.children[0] || o === p.box.children[1] || !o.geometry.attributes.position) return;
        const pos = o.geometry.attributes.position, step = Math.max(1, Math.floor(pos.count / 60));
        for (let j = 0; j < pos.count; j += step) {
          v.fromBufferAttribute(pos, j).applyMatrix4(o.matrixWorld);
          if (v.z < -FRAME.depth) continue; // (behind the painted back)
          const far = 1 - 0.16 * v.z; // (what is deeper looks smaller; least so on a portrait iPad)
          const by = Math.max(Math.abs(v.x) / far - FRAME.width / 2, Math.abs(v.y) / far - FRAME.height / 2);
          if (by > Math.max(0.005, out[`${kind} ${i}`]?.by ?? 0)) out[`${kind} ${i}`] = { by, t, x: v.x, y: v.y, z: v.z };
        }
      });
    }
  }
  assert.deepEqual(out, {});
});

test('the wind turns the sails: none turns after it has gone', () => {
  const p = at('windmill', 0);
  p.move(1.2); const a = p.sails.rotation.z; p.move(2.2); const b = p.sails.rotation.z;
  p.move(5.6); const c = p.sails.rotation.z; p.move(5.95);
  assert.ok(Math.abs(b - a) > 1.5, 'in the wind');
  assert.ok(Math.abs(p.sails.rotation.z - c) < 0.02, 'without it');
});

test('the caterpillar, the chrysalis and the butterfly come one after another', () => {
  const p = at('butterfly', 1), L = 11, { walks, sleeps, out, flies } = CATERPILLAR, seen = (k) => { p.move(k * L); return [p.worm, p.pupa, p.fly].map((o) => o.visible); };
  assert.deepEqual(seen(walks / 2), [true, false, false]);
  assert.deepEqual(seen((sleeps + out) / 2 - 0.02), [false, true, false]);
  assert.equal(seen(flies)[2], true);
  assert.equal(seen(flies)[0], false);
  assert.ok(p.lasts >= L, 'the picture stays until the butterfly has flown');
});

test('the nest grows by one round with every twig the bird brings', () => {
  const p = at('bird', 0);
  for (let n = 0; n < 5; n++) { p.move(TRIP * (n + 0.65)); assert.equal(p.rounds.filter((r) => r.visible).length, n + 1); }
});

test('three eggs, and three chicks out of them', () => {
  const p = at('bird', 1);
  p.move(0.5);
  assert.deepEqual(p.eggs.map((e) => e.chick.visible), [false, false, false]);
  p.move(HATCH.first + HATCH.each + 0.8);
  assert.deepEqual(p.eggs.map((e) => e.chick.visible), [true, true, false]);
  p.move(HATCH.first + HATCH.each * 2 + 1);
  assert.deepEqual(p.eggs.map((e) => e.chick.visible), [true, true, true]);
  assert.ok(p.lasts > HATCH.first + HATCH.each * 2 + 1, 'all three are out before the picture goes');
});

test('the flower hangs until the water has climbed to it, then stands up and opens', () => {
  const p = at('cloud', 1), { head, crown } = p.flower.userData.parts;
  p.move(1);
  assert.ok(head.rotation.z < -1 && crown.scale.x < 0.4);
  p.move(DRINKS.opens[1] + 0.5);
  assert.ok(Math.abs(head.rotation.z) < 0.05 && crown.scale.x > 0.95);
  assert.ok(DRINKS.climbs[0] > DRINKS.sinks[0] && DRINKS.opens[0] > DRINKS.climbs[0], 'rain, roots, stem, flower');
});

test('the petals fall before the apple is ripe, and it ends red', () => {
  const p = at('tree', 0);
  p.move(1); assert.ok(p.petals.every((o) => o.visible) && !p.apple.visible);
  p.move(APPLE.grows[1] + 0.6);
  assert.ok(!p.petals.some((o) => o.visible) && p.apple.visible);
  assert.ok(p.skin.color.r > 0.6 && p.skin.color.g < 0.1);
  p.move(SEED.loop);
  const s = at('tree', 1);
  s.move(SEED.jumps[1] + 0.6); assert.ok(s.seed.position.y < s.soil, 'the seed is in the earth');
  assert.equal(s.tree.visible, false);
  s.move(SEED.tree[1] + 0.2); assert.ok(s.tree.visible);
});

test('the stick stays on top of the water and the stone lies on the bottom', () => {
  const p = at('boat', 1);
  for (let t = DROP.bottom + 0.4; t < 7.4; t += 0.3) {
    p.move(t);
    assert.ok(Math.abs(p.stick.position.y - p.level) < 0.07, 'the stick');
    assert.ok(p.stone.position.y - p.floor < 0.13, 'the stone');
  }
});

// ---------- the letter garden ----------
const flowerOf = (hub, l) => hub.tappables.find((o) => o.position.x === GARDEN_SPOTS[l][0] && o.position.z === GARDEN_SPOTS[l][1]);
const learn = (l, mastery = 0.7, attempts = 5) => { (getSkills().letterAudio ||= {})[l] = { mastery, attempts }; };

test('a letter she has come to know grows a flower, once, and it stays', async () => {
  getWorld().garden = []; getSkills().letterAudio = {};
  learn('K'); learn('M', 0.2); learn('S', 0.9, 1);
  const quiet = new Hub({ startMission() {}, map() {} }, { silent: true });
  quiet.enter();
  assert.deepEqual(getWorld().garden, [], 'nothing grows behind the start screen, where she would miss it');
  quiet.exit();
  let hub = await island();
  assert.deepEqual(getWorld().garden, ['K']);
  assert.deepEqual(hub.worldLines, ['Zobacz! W ogródku urósł nowy kwiatek!', 'Ka jak kot!']);
  assert.ok(flowerOf(hub, 'K') && !flowerOf(hub, 'M') && !flowerOf(hub, 'S'));
  hub.exit();
  learn('K', 0.1);
  hub = await island();
  assert.deepEqual(hub.worldLines, [], 'told once');
  assert.ok(flowerOf(hub, 'K'), 'a bad day takes no flower away');
  hub.exit();
});

/** The first tap on the garden: the camera leans in, and is where the engine would put it. */
async function comeNear(hub, l = 'A') {
  const obj = flowerOf(hub, l);
  obj.userData.onTap(obj);
  for (let i = 0; i < 4; i++) await flush();
  stand(hub);
}
function stand(hub) {
  camera.aspect = innerWidth / innerHeight;
  const { pos, look, minWidth } = hub.view, dir = pos.clone().sub(look), d = Math.max(dir.length(), minWidth / 2 / Math.tan(THREE.MathUtils.degToRad(21)) / camera.aspect);
  camera.position.copy(look).addScaledVector(dir.normalize(), d);
  camera.lookAt(look); camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
}
/** What a finger at this spot of the 3D scene reaches: as the engine picks it, a real thing before a zone. */
function reaches(hub, at) {
  const p = at.clone().project(camera), ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(p.x, p.y), camera);
  const hits = ray.intersectObjects(hub.tappables.filter((o) => o.visible), true).map((h) => { let o = h.object; while (o && !o.userData.onTap) o = o.parent; return o; }).filter(Boolean);
  return hits.find((o) => !o.userData.zone) ?? hits[0];
}

test('the first tap on the garden says no letter: it brings her near, tells what it is once, and a tap beside it takes her back', async () => {
  getWorld().garden = [...ALL_LETTERS]; getSkills().letterAudio = {};
  const hub = await island(), home = hub.view.pos.clone();
  await comeNear(hub, 'K');
  assert.equal(hub.near, true);
  assert.equal(hub.living.open, null, 'no letter: from so far she cannot have meant one');
  assert.deepEqual(globalThis.__lines, T.gardenNear());
  assert.ok(hub.view.pos.distanceTo(hub.view.look) < home.distanceTo(hub.home.look) * 0.6);
  hub.tapGround();
  for (let i = 0; i < 4; i++) await flush();
  assert.equal(hub.near, false);
  assert.ok(hub.view.pos.distanceTo(home) < 1e-6);
  globalThis.__lines = [];
  await comeNear(hub);
  assert.deepEqual(globalThis.__lines, [], 'told once a visit');
  for (const update of hub.updaters) update(0.016, 1);
  assert.equal(hub.near, true);
  clock += 10000;
  for (const update of hub.updaters) update(0.016, 1);
  for (let i = 0; i < 4; i++) await flush();
  assert.equal(hub.near, false, 'she looks elsewhere: back by itself');
  hub.exit();
});

test('from the garden she can drive off, and the tap zone of a place beside it starts no drive', async () => {
  getWorld().garden = [...ALL_LETTERS];
  const hub = await island(), went = [];
  hub.game.startMission = (kind) => went.push(kind);
  const zoneOf = (kind) => hub.tappables.filter((o) => o.userData.zone).find((o) => o.position.x === hub.placeGroups[kind].position.x && o.position.z === hub.placeGroups[kind].position.z);
  await comeNear(hub);
  zoneOf('letters').userData.onTap();
  for (let i = 0; i < 4; i++) await flush();
  assert.deepEqual([went, hub.near], [[], false]);
  await comeNear(hub);
  await hub.go('letters');
  assert.deepEqual(went, ['letters']);
  assert.equal(hub.gliding, null, 'nothing else holds the camera');
  hub.exit();
});

// (44 pt is Apple's least size of anything to tap; 1366 is her own iPad)
test('near the garden every flower is a finger wide, below the picture, and answers with its own letter', async () => {
  for (const known of [ALL_LETTERS, 'ABK', 'Z']) for (const size of [[1180, 820], [820, 1180], [1366, 1024], [1024, 1366], [1024, 768]]) {
    getWorld().garden = [...known];
    const hub = await island(size), [w, h] = size, at = [], name = `${known} at ${size}`;
    await comeNear(hub, known[0]);
    for (const l of known) {
      const [x, z] = GARDEN_SPOTS[l], head = new THREE.Vector3(x, 1, z), px = (v) => { const p = v.clone().project(camera); return [(p.x + 1) / 2 * w, (1 - p.y) / 2 * h]; };
      const [cx, cy] = px(head), top = px(head.clone().setY(1.5))[1];
      assert.ok(cx > 20 && cx < w - 20 && cy < h - 20 && top > hub.living.pictureHeight(), `${l} of ${name}`);
      for (const [dx, dy] of [[0, 0], [0.25, 0], [-0.25, 0], [0, 0.22], [0, -0.22]]) assert.equal(reaches(hub, head.clone().add(new THREE.Vector3(dx, dy, 0))), flowerOf(hub, l), `a tap on ${l} of ${name}`);
      for (const [m, q] of at) assert.ok(Math.hypot(q[0] - cx, q[1] - cy) > (Math.max(w, h) === 1366 ? 64 : 44), `${l} and ${m} of ${name}: ${Math.round(Math.hypot(q[0] - cx, q[1] - cy))} px apart`);
      at.push([l, [cx, cy]]);
    }
    hub.exit();
  }
  getWorld().garden = [];
});

test('a tap on a flower says its letter with a word and shows both; the next tap, its other word', async () => {
  getWorld().garden = [...ALL_LETTERS]; getSkills().letterAudio = {};
  const hub = await island(), segments = new Set(allSegments(LEVELS, ALL_LETTERS));
  await comeNear(hub);
  for (const l of ALL_LETTERS) {
    const words = wordChoices(l), said = [];
    globalThis.__lines = said;
    const obj = flowerOf(hub, l);
    obj.userData.onTap(obj);
    await flush();
    for (let i = 1; i < words.length; i++) { hub.living.panel.userData.onTap(hub.living.panel); await flush(); }
    assert.deepEqual([...said].sort(), words.flatMap(([w]) => T.letterLike(l, w)).sort(), l);
    for (const line of said) assert.ok(segments.has(line), line);
  }
  hub.exit();
});

test('all 22 flowers stand on the screen in both shapes, with no star in front, and no letter covers another', async () => {
  assert.deepEqual(Object.keys(GARDEN_SPOTS).join(''), ALL_LETTERS);
  getWorld().garden = [...ALL_LETTERS];
  for (const size of [[1180, 820], [1024, 1366]]) {
    const hub = await island(size), ray = new THREE.Raycaster(), at = [];
    const others = hub.tappables.filter((o) => !Object.keys(GARDEN_SPOTS).some((l) => flowerOf(hub, l) === o) && !o.userData.directOnly && !o.userData.zone);
    for (const l of ALL_LETTERS) {
      const [x, z] = GARDEN_SPOTS[l], p = new THREE.Vector3(x, 1, z).project(camera), px = [(p.x + 1) / 2 * size[0], (1 - p.y) / 2 * size[1]];
      assert.ok(Math.abs(p.x) < 0.95 && Math.abs(p.y) < 0.95, `${l} at ${size}`);
      ray.setFromCamera(new THREE.Vector2(p.x, p.y), camera);
      const own = ray.intersectObject(flowerOf(hub, l))[0], first = ray.intersectObjects(others, true)[0];
      assert.ok(own && (!first || own.distance < first.distance), `${l} at ${size}: something stands in front`);
      const wide = (new THREE.Vector3(x + 0.6, 1, z).project(camera).x - p.x) / 2 * size[0]; // (a letter is at most this wide, on a heart of 0.7)
      for (const [m, q] of at) assert.ok(Math.hypot(q[0] - px[0], q[1] - px[1]) > wide, `${l} and ${m} at ${size}`);
      at.push([l, px]);
    }
    hub.exit();
  }
  getWorld().garden = [];
});

test('the picture of a letter stays inside its frame', () => {
  const g = letterPicture('W', '🐍'), v = new THREE.Vector3();
  for (let t = 0; t < 5; t += 0.25) {
    g.userData.move(t);
    g.updateMatrixWorld(true);
    for (const o of [g.userData.sign, g.userData.thing]) for (let i = 0; i < 4; i++) {
      v.fromBufferAttribute(o.geometry.attributes.position, i).applyMatrix4(o.matrixWorld);
      assert.ok(Math.abs(v.x) < FRAME.open.x && Math.abs(v.y) < FRAME.open.y, `${t}`);
    }
  }
});

// ---------- the seasons ----------
test('the season is the one of the Polish school calendar', () => {
  const on = (m, d) => seasonOf(new Date(2027, m - 1, d));
  assert.deepEqual([on(3, 20), on(3, 21), on(6, 21), on(6, 22), on(9, 22), on(9, 23), on(12, 21), on(12, 22), on(12, 31), on(1, 1)],
    ['winter', 'spring', 'spring', 'summer', 'summer', 'autumn', 'autumn', 'winter', 'winter', 'winter']);
});

test('nothing moves with the season: every place, star, house and tree stands where it stood', () => {
  const plan = (season) => {
    dev.season = season;
    startSession();
    getWorld().garden = [];
    const hub = new Hub({ startMission() {}, map() {} }, { silent: true }), all = [];
    hub.enter();
    const note = (name, o) => all.push(`${name} ${[...o.position.toArray(), ...o.scale.toArray(), o.rotation.y].map((n) => n.toFixed(3)).join(' ')}`);
    for (const [kind, g] of Object.entries(hub.placeGroups)) if (g) note(kind, g);
    for (const o of hub.scene.children) if (['round', 'birch', 'pine', 'apple'].includes(o.name)) note(o.name, o);
    hub.exit();
    return all;
  };
  const summer = plan('summer');
  assert.ok(summer.length > 15);
  for (const season of SEASONS) assert.deepEqual(plan(season), summer, season);
});

test('no place keeps its summer lawn in winter: nothing wide on the island is green', () => {
  const lawns = (season) => {
    dev.season = season;
    startSession();
    const hub = new Hub({ startMission() {}, map() {} }, { silent: true }), box = new THREE.Box3(), d = new THREE.Vector3(), found = [];
    hub.enter(); hub.scene.updateMatrixWorld(true);
    hub.scene.traverse((o) => {
      if (!o.isMesh || !o.material.color || o.material.map) return;
      const { h, s } = o.material.color.getHSL({}, THREE.SRGBColorSpace);
      box.setFromObject(o).getSize(d);
      if (h > 0.22 && h < 0.45 && s > 0.2 && Math.min(d.x, d.z) > 4 && d.y < 1) found.push(`#${o.material.color.getHexString()} ${d.x.toFixed(1)}`);
    });
    hub.exit();
    return found;
  };
  assert.ok(lawns('summer').length >= 3, 'the three lawns are green in summer');
  assert.deepEqual(lawns('winter'), []);
});

test('Chase names the season when she arrives, not when she comes back from a game', async () => {
  const segments = new Set(allSegments(LEVELS, ALL_LETTERS));
  for (const season of SEASONS) {
    assert.equal(SEASON_LINES[season].length, 2);
    for (const line of SEASON_LINES[season]) assert.ok(segments.has(line), line);
    let hub = await island(undefined, { season, greet: true });
    assert.ok(SEASON_LINES[season].includes(hub.greeting[0]), `${season}: ${hub.greeting[0]}`);
    hub.exit();
    globalThis.__lines = [];
    hub = await island(undefined, { season, played: ['letters'] });
    assert.ok(!hub.greeting.some((line) => SEASON_LINES[season].includes(line)), season);
    hub.exit();
  }
});

test('in winter nothing says what is not so: no butterflies, flowers, ants or ducklings, and the cloud snows', async () => {
  const hub = await island(undefined, { season: 'winter' });
  assert.equal(hub.living.things.butterfly, undefined);
  assert.ok(!hub.living.onScreen().includes('butterfly'), 'so none is picked to stir after a game');
  const cloud = thing(hub, 'cloud');
  cloud.userData.onTap(cloud);
  await flush();
  assert.deepEqual(globalThis.__lines, [WINTER_FACTS.cloud]);
  assert.ok(allSegments(LEVELS, ALL_LETTERS).includes(WINTER_FACTS.cloud));
  assert.ok(!globalThis.__sounds.includes('rain'));
  let grown = 0;
  const before = hub.scene.children.length;
  hub.touchGround(new THREE.Vector3(4, 0, 9.4));
  hub.scene.traverse((o) => { if (o.userData.open) grown++; });
  assert.ok(hub.scene.children.length > before && grown === 0, 'a puff of snow, no flower');
  hub.exit();
  const { pickEvent } = await import('../src/adventure/events.js');
  assert.equal(pickEvent({ step: 'mission', suggested: 'picnic', season: 'winter' }).id, 'bird-guest');
  assert.equal(pickEvent({ step: 'mission', suggested: 'picnic', season: 'autumn' }).id, 'ants');
});
