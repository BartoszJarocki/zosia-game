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

const { TelescopeMission } = await import('../src/scenes/telescope.js');
const { Space, checkLayout, ROAD_ORDER } = await import('../src/scenes/space.js');
const { itemsFor } = await import('../src/levels/telescope.js');
const { CONFIG } = await import('../src/config.js');
const { LEVELS } = await import('../src/levels/data.js');
const { SPACE_FACTS, T } = await import('../src/lang/pl.js');
const { PLACES } = await import('../src/places.js');
const { learning } = await import('../src/learning/events.js');
const { startSession, getSession } = await import('../src/session/session.js');
const { noteEvent } = await import('../src/session/director.js');
const { suggestNext } = await import('../src/session/director.js');
const { optimizeScene } = await import('../src/fx/optimize.js');
const flush = () => new Promise(setImmediate);
/** Past the end of the fact about her last answer and the breath after it: the next question is being asked. */
const toQuestion = async () => { await flush(); await flush(); };
const stop = (s) => { s.alive = false; s.exit(); };
const realNow = performance.now.bind(performance);
let skew = 0;
performance.now = () => realNow() + skew;
/** Time passes on the game's clock: a moment is enough for her to have heard the start of a question. */
const later = (ms = 400) => { skew += ms; };
const scene = (level) => {
  CONFIG.level = level;
  Object.assign(getSession(), { told: [], begun: [] }); // (each test hears the facts from the first)
  globalThis.__lines = [];
  globalThis.__hops = [];
  globalThis.__held = false;
  const s = new TelescopeMission({});
  s.build(); s.collect(); optimizeScene(s.scene);
  return s;
};

test('matching shows a painted copy and records recognition with the actual choices', async () => {
  const s = scene(1);
  s.pick = (skill, pool) => { assert.equal(skill, 'space'); assert.deepEqual(pool, ['sun', 'earth', 'moon', 'saturn']); return 'saturn'; };
  const round = s.round(0);
  assert.equal(s.last, 'saturn');
  assert.deepEqual(globalThis.__lines, ['Patrzymy przez teleskop!', 'Znajdź taki sam!']);
  assert.equal(s.scene.children.filter((o) => o.userData.place === 'saturn').length, 2);
  assert.equal(s.tappables.filter((o) => o.userData.place === 'saturn').length, 1);
  await s.choices.find((o) => o.userData.place === 'saturn').userData.onTap();
  await round;
  assert.deepEqual(globalThis.__hops, ['saturn']);
  assert.equal(globalThis.__lines.at(-1), 'Tak! To jest Saturn.');
  assert.deepEqual(s.answers.map((e) => [e.skill, e.item, e.options, e.firstTry]), [['space', 'saturn', 2, true]]);
  assert.equal(s.tappables.length, 0);
  assert.equal(s.choices.length, 0);
  stop(s);
});

test('a wrong choice uses the base help ladder, removes a foil and reveals the answer', async () => {
  const s = scene(3);
  s.pick = () => 'earth';
  const round = s.round(1);
  const wrong = s.choices.filter((o) => o.userData.place !== 'earth');
  await wrong[0].userData.onTap();
  assert.equal(s.learn.current.wrong, 1);
  assert.deepEqual(globalThis.__lines.slice(-2), [SPACE_FACTS[wrong[0].userData.place][0], 'Gdzie jest Ziemia?'], 'what she tapped is named, then the question');
  await wrong[1].userData.onTap();
  await flush();
  assert.equal(s.learn.current.assist, 2);
  assert.equal(wrong[1].parent, null);
  s.runAssist('reveal');
  const right = s.choices.find((o) => o.userData.place === 'earth');
  assert.equal(right.userData.hinting, true);
  await right.userData.onTap();
  await round;
  assert.equal(s.answers[0].firstTry, false);
  assert.equal(s.answers[0].assistLevel, 3);
  stop(s);
});

test('order picks namespaced sequence items and records the predecessor, exposing the answer for the walker', async () => {
  const s = scene(6);
  s.pick = (skill, pool) => { assert.equal(skill, 'sequence'); assert.deepEqual(pool, ['space:mercury', 'space:venus', 'space:earth', 'space:mars', 'space:jupiter', 'space:saturn', 'space:uranus']); return 'space:mars'; };
  const round = s.round(1);
  assert.equal(s.last, 'jupiter');
  assert.deepEqual(globalThis.__lines, ['Co jest po Marsie?']);
  await s.choices.find((o) => o.userData.place === s.last).userData.onTap();
  await round;
  assert.deepEqual(s.answers.map((e) => [e.skill, e.item, e.chosen]), [['sequence', 'space:mars', 'jupiter']]);
  stop(s);
});

const roadThings = (s) => s.scene.children.filter((o) => o.userData.road);
const roadOrder = (s) => roadThings(s).sort((a, b) => a.position.x - b.position.x).map((o) => o.userData.road);

test('an order round shows the road from the Sun with the asked place empty, and the choices below it', async () => {
  const s = scene(6);
  s.pick = () => 'space:venus';
  const round = s.round(1);
  assert.equal(s.last, 'earth');
  assert.deepEqual(roadOrder(s), ['sun', 'mercury', 'venus', 'gap', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune']);
  assert.ok(!roadOrder(s).includes('earth'), 'the answer is not on the road');
  const road = roadThings(s);
  assert.ok(road.every((o) => o.userData.place === undefined), 'a road place is never a choice');
  assert.equal(s.tappables.filter((o) => o.userData.place).length, 3, 'three choices');
  const top = Math.min(...s.choices.map((o) => o.position.y)), roadY = road[0].position.y;
  assert.ok(roadY - 1 > Math.max(...s.choices.map((o) => o.position.y)), 'the road is above the choices');
  assert.ok(road.every((o) => Math.hypot(o.position.x, o.position.y) < 7.5), 'inside the eyepiece');
  assert.ok(top < 0);
  assert.deepEqual(globalThis.__lines, ['Co jest po Wenus?']);
  await s.choices.find((o) => o.userData.place === 'earth').userData.onTap();
  await round;
  assert.equal(roadThings(s).length, 0, 'the road goes with the round');
  assert.equal(s.scene.children.filter((o) => o.userData.place).length, 0);
  assert.equal(globalThis.__lines.at(-1), 'Tak! To jest Ziemia.');
  stop(s);
});

test('the road follows the level\'s planets and puts the empty place at the asked one, wherever it is', async () => {
  const s = scene(6);
  for (const after of ['mercury', 'earth', 'uranus']) {
    s.pick = () => `space:${after}`;
    const round = s.round(1);
    const target = s.last;
    const order = roadOrder(s);
    assert.equal(order.length, 9);
    assert.equal(order[0], 'sun');
    assert.equal(order[order.indexOf('gap') - 1], after, 'the place before the gap is the one asked about');
    assert.equal(order.filter((k) => k === 'gap').length, 1);
    assert.ok(!order.includes(target));
    await s.choices.find((o) => o.userData.place === target).userData.onTap();
    await round;
  }
  stop(s);
});

test('the road is only there for order rounds', async () => {
  for (const level of [1, 2, 3, 4, 5]) {
    const s = scene(level);
    s.round(1);
    assert.equal(roadThings(s).length, 0, `level ${level}`);
    stop(s);
  }
});

test('a place on the road says its name when tapped, and is not an answer', async () => {
  const s = scene(6);
  s.pick = () => 'space:venus';
  const round = s.round(1);
  const venus = roadThings(s).find((o) => o.userData.road === 'venus');
  assert.ok(s.tappables.includes(venus));
  await toQuestion(); // (the question has been said)
  await venus.userData.onTap();
  assert.equal(globalThis.__lines.at(-1), 'To jest Wenus.');
  assert.equal(s.learn.current.wrong, 0);
  assert.equal(s.answers.length, 0);
  await roadThings(s).find((o) => o.userData.road === 'sun').userData.onTap();
  assert.equal(globalThis.__lines.at(-1), 'To jest Słońce.');
  await roadThings(s).find((o) => o.userData.road === 'gap').userData.onTap();
  assert.deepEqual(globalThis.__lines.slice(-1), ['Co jest po Wenus?'], 'the empty place asks the question again');
  await s.choices.find((o) => o.userData.place === 'earth').userData.onTap();
  await round;
  stop(s);
});

test('the clue for an order round walks the road from the Sun to the empty place, and never shows the answer', async () => {
  const s = scene(6);
  s.pick = () => 'space:venus';
  const round = s.round(1);
  const lit = [];
  const gap = roadThings(s).find((o) => o.userData.road === 'gap');
  const before = new Map(roadThings(s).map((o) => [o.userData.road, o.scale.x]));
  s.runAssist('hint');
  assert.deepEqual(globalThis.__lines.slice(-1), ['Co jest po Wenus?']);
  for (let i = 0; i < 80; i++) {
    for (const o of roadThings(s)) if (o.scale.x > before.get(o.userData.road) * 1.3) lit.push(o.userData.road);
    await flush();
  }
  const seen = [...new Set(lit)].filter((k) => k !== 'gap');
  assert.ok(seen.includes('sun') && seen.includes('venus'), `the walk lit ${seen.join(', ')}`);
  assert.ok(!seen.includes('earth') && !seen.includes('mars'));
  assert.equal(s.choices.filter((o) => o.userData.hinting).length, 0, 'no choice is shown');
  assert.ok(gap);
  await s.choices.find((o) => o.userData.place === 'earth').userData.onTap();
  await round;
  stop(s);
});

test('the road leaves room: the choices stay 120 px wide and apart, below the road, at both iPad sizes', async () => {
  for (const [width, height] of [[1180, 820], [1366, 1024]]) {
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 500);
    const s = scene(6);
    camera.position.copy(s.view.pos); camera.lookAt(s.view.look); camera.updateMatrixWorld(true);
    for (const after of ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus']) {
      s.pick = () => `space:${after}`;
      const round = s.round(1);
      const roadBottom = Math.max(...roadThings(s).map((o) => bounds(o, camera, width, height).bottom));
      const placesWide = roadThings(s).map((o) => bounds(o, camera, width, height)).map((b) => b.right - b.left);
      assert.ok(Math.min(...placesWide) >= 44, `${width}: a road place is ${Math.min(...placesWide).toFixed(0)} px`);
      for (const obj of s.choices) {
        const b = bounds(obj, camera, width, height);
        assert.ok(b.right - b.left >= 120);
        assert.ok(b.top > roadBottom, `${width} ${after}: a choice reaches up to ${b.top.toFixed(0)} px, the road ends at ${roadBottom.toFixed(0)}`);
        for (const other of s.choices.filter((o) => o !== obj)) {
          const c = bounds(other, camera, width, height);
          assert.ok(b.right < c.left || b.left > c.right || b.bottom < c.top || b.top > c.bottom, 'choices overlap');
        }
      }
      await s.choices.find((o) => o.userData.place === s.last).userData.onTap();
      await round;
    }
    stop(s);
  }
});

const answer = async (s, round) => {
  await toQuestion();
  await s.choices.find((o) => o.userData.place === s.last).userData.onTap();
  await round;
};

/** Her first round answered, the next one up, and the fact about that answer still being told. */
async function whileTelling(level, first, next) {
  const s = scene(level);
  s.pick = () => first;
  await answer(s, s.round(0));
  s.pick = () => next;
  globalThis.__lines = [];
  globalThis.__held = true;
  return { s, round: s.round(1) };
}

const NAMED_ROUNDS = [[2, 'mars', 'saturn', T.telescopeName('saturn')], [4, 'saturn', 'mars', T.telescopeFeature('mars')]];

test('a tap while the fact is told is no answer: the question comes at once, once, and the next tap counts', async () => {
  for (const [level, first, next, question] of NAMED_ROUNDS) for (const right of [false, true]) {
    const { s, round } = await whileTelling(level, first, next);
    const events = [];
    const off = learning.subscribe((e) => events.push(e));
    await s.choices.find((o) => (o.userData.place === next) === right).userData.onTap();
    assert.deepEqual(globalThis.__lines, [...T.telescopeFact(first), ...question], 'the question is asked at once');
    await toQuestion();
    assert.deepEqual(globalThis.__lines, [...T.telescopeFact(first), ...question], 'and only once, with no name and no "no"');
    assert.deepEqual(events, []);
    assert.equal(s.answers.length, 1, 'only the round before');
    assert.equal(s.choices.length, level === 2 ? 2 : 3);
    globalThis.__held = false;
    later();
    await answer(s, round);
    assert.deepEqual(s.answers.slice(1).map((e) => [e.item, e.chosen, e.firstTry]), [[next, next, true]]);
    off(); stop(s);
  }
});

test('a second finger on the heels of the tap that brought the question is no answer; a moment later taps count', async () => {
  for (const [level, first, next, question] of NAMED_ROUNDS) for (const bring of ['a place', 'the bubble']) {
    const { s, round } = await whileTelling(level, first, next);
    const [wrong, right] = [false, true].map((is) => s.choices.find((o) => (o.userData.place === next) === is));
    if (bring === 'the bubble') globalThis.__bubble.onTap(); else await wrong.userData.onTap();
    later(2);
    await right.userData.onTap();
    await wrong.userData.onTap();
    await toQuestion();
    assert.deepEqual(globalThis.__lines, [...T.telescopeFact(first), ...question], `after ${bring}: nothing judged, the question once`);
    assert.equal(s.answers.length, 1);
    assert.equal(s.learn.current.wrong, 0);
    globalThis.__held = false;
    later(300);
    await right.userData.onTap();
    await round;
    assert.deepEqual(s.answers.slice(1).map((e) => e.firstTry), [true]);
    stop(s);
  }
});

test('where a picture or the road shows the question, a tap during the fact is judged at once', async () => {
  for (const [level, first, next, question] of [[1, 'earth', 'saturn', 'Znajdź taki sam!'], [6, 'space:venus', 'space:mars', 'Co jest po Marsie?']]) {
    const wrongly = await whileTelling(level, first, next);
    const wrong = wrongly.s.choices.find((o) => o.userData.place !== wrongly.s.last);
    const fact = globalThis.__lines[0];
    await wrong.userData.onTap();
    assert.equal(wrongly.s.learn.current.wrong, 1);
    globalThis.__held = false;
    await toQuestion();
    assert.deepEqual(globalThis.__lines, [fact, SPACE_FACTS[wrong.userData.place][0], question], 'the question is not said over the answer');
    stop(wrongly.s);

    const { s, round } = await whileTelling(level, first, next);
    globalThis.__held = false;
    await s.choices.find((o) => o.userData.place === s.last).userData.onTap();
    await round;
    assert.deepEqual(s.answers.slice(1).map((e) => e.firstTry), [true]);
    stop(s);
  }
});

test('the bubble during the fact brings the question, and a second quick tap does not start it again', async () => {
  const { s, round } = await whileTelling(2, 'mars', 'saturn');
  globalThis.__bubble.onTap();
  globalThis.__bubble.onTap();
  await toQuestion();
  assert.deepEqual(globalThis.__lines, [...T.telescopeFact('mars'), 'Gdzie jest Saturn?']);
  assert.equal(s.learn.current.assist, 0, 'she had not heard it: this is not help');
  globalThis.__held = false;
  later();
  await answer(s, round);
  stop(s);
});

test('put away while the fact is told: her first tap back brings the question, the next one counts', async () => {
  const { s, round } = await whileTelling(2, 'mars', 'saturn');
  const wrong = s.choices.find((o) => o.userData.place !== 'saturn');
  document.hidden = true;
  globalThis.__cut(); // (audio.js ends the line when the page is hidden)
  await toQuestion();
  document.hidden = false;
  assert.deepEqual(globalThis.__lines, T.telescopeFact('mars'), 'nothing is said into the hidden page');
  await wrong.userData.onTap();
  assert.deepEqual(globalThis.__lines, [...T.telescopeFact('mars'), 'Gdzie jest Saturn?']);
  assert.equal(s.learn.current.wrong, 0);
  globalThis.__held = false;
  later();
  await answer(s, round);
  assert.deepEqual(s.answers.slice(1).map((e) => e.firstTry), [true]);
  stop(s);
});

test('where a picture or the road shows the question, a tap right after the bubble brought it counts', async () => {
  for (const [level, first, next] of [[1, 'earth', 'saturn'], [6, 'space:venus', 'space:mars']]) {
    const { s, round } = await whileTelling(level, first, next);
    globalThis.__bubble.onTap();
    globalThis.__held = false;
    later(2);
    await s.choices.find((o) => o.userData.place === s.last).userData.onTap();
    assert.equal(s.answers.length, 2, `level ${level}`);
    await round;
    stop(s);
  }
});

/** Level 2, Saturn answered each time: the fact ahead of each later question, cut by her tap or heard to its end. */
async function saturnFacts(cuts, { ending = false } = {}) {
  startSession();
  const s = scene(2);
  s.pick = () => 'saturn';
  await answer(s, s.round(0));
  if (ending) s.ending({ gained: 0, badgeNew: false });
  const facts = [];
  for (const cut of cuts) {
    globalThis.__lines = [];
    globalThis.__held = cut;
    const round = s.round(1);
    facts.push(SPACE_FACTS.saturn.indexOf(globalThis.__lines[0]));
    if (cut) {
      await s.choices[0].userData.onTap(); // (only brings the question)
      globalThis.__held = false;
      later();
    }
    await answer(s, round);
  }
  stop(s);
  return facts;
}

test('a fact cut by her tap is not told: it comes again, and the line that leans on it waits', async () => {
  assert.deepEqual(await saturnFacts([true, false, false, false]), [2, 1, 2, 3]);
});

test('tapping through every time, she still hears different facts begin', async () => {
  assert.deepEqual(await saturnFacts([true, true, true, true]), [2, 1, 2, 1]);
});

test('the fact that opens the ending does not count as told', async () => {
  assert.deepEqual(await saturnFacts([false, false], { ending: true }), [1, 2]);
});

test('said again after help or a wrong tap, the question keeps the clock it has', async () => {
  const timed = async (s, round) => {
    const events = [];
    const off = learning.subscribe((e) => events.push(e));
    globalThis.__bubble.onTap();
    await toQuestion();
    later(800);
    await answer(s, round);
    off(); stop(s);
    return events.at(-1).latencyMs;
  };

  const idle = await whileTelling(2, 'mars', 'saturn'); // (put away mid-fact: the idle help says the question)
  document.hidden = true;
  globalThis.__cut();
  await toQuestion();
  document.hidden = false;
  globalThis.__held = false;
  for (let i = 0; i < 3; i++) { later(10000); idle.s.tickAssist(); await flush(); }
  assert.ok(globalThis.__lines.includes('Gdzie jest Saturn?'), 'the help has said it');
  assert.ok(await timed(idle.s, idle.round) > 30000);

  const wrong = await whileTelling(6, 'space:venus', 'space:mars'); // (a wrong tap cuts the fact)
  await wrong.s.choices.find((o) => o.userData.place !== wrong.s.last).userData.onTap();
  globalThis.__held = false;
  globalThis.__cut();
  await toQuestion();
  later(5000);
  assert.ok(await timed(wrong.s, wrong.round) > 5000);
});

test('leaving while the fact is told leaves the question unsaid', async () => {
  const { s } = await whileTelling(2, 'mars', 'saturn');
  s.leaveTo(() => {});
  await toQuestion();
  assert.deepEqual(globalThis.__lines, T.telescopeFact('mars'));
  stop(s);
});

test('after a visit the last question is about that place, and the fact about her last answer comes before it', async () => {
  startSession();
  getSession().visited = { uranus: 1 };
  const s = scene(2);
  s.pick = () => 'mars';
  await answer(s, s.round(2));
  assert.equal(globalThis.__lines.at(-1), 'Tak! To jest Mars.', 'the fact waits for the next places');
  s.pick = () => 'jupiter';
  globalThis.__lines = [];
  const round = s.round(3); // (level 2 has four rounds)
  assert.equal(s.last, 'uranus');
  await toQuestion();
  assert.deepEqual(globalThis.__lines, [...T.telescopeFact('mars'), 'Która planeta leży na boku?']);
  assert.equal(s.choices.length, 2);
  const other = s.choices.find((o) => o.userData.place !== 'uranus');
  globalThis.__lines = [];
  await other.userData.onTap();
  assert.deepEqual(globalThis.__lines, [SPACE_FACTS[other.userData.place][0], 'Która planeta leży na boku?'], 'the fact is not said again');
  globalThis.__lines = [];
  s.replay();
  assert.deepEqual(globalThis.__lines, ['Która planeta leży na boku?']);
  await answer(s, round);
  assert.deepEqual(s.answers.map((e) => [e.skill, e.item]), [['space', 'mars'], ['space', 'uranus']]);
  assert.deepEqual(s.ending({ gained: 0, badgeNew: false }), [...T.telescopeFact('uranus'), 'Brawo! Znasz już kosmos!'], 'the last fact leads the ending');
  stop(s);
});

test('on the planet road too the last question is about a visited place, with no road', async () => {
  startSession();
  getSession().visited = { moon: 1 };
  const s = scene(6);
  const round = s.round(4);
  assert.equal(s.last, 'moon');
  assert.deepEqual(globalThis.__lines, ['Co krąży wokół Ziemi?']);
  assert.equal(roadThings(s).length, 0);
  await answer(s, round);
  assert.deepEqual(s.answers.map((e) => [e.skill, e.item]), [['space', 'moon']]);
  stop(s);
});

test('a place she visited but was already asked about gives way to one she was not', async () => {
  startSession();
  getSession().visited = { mars: 1, saturn: 1 };
  const s = scene(2);
  s.pick = () => 'saturn';
  await answer(s, s.round(1));
  const round = s.round(3);
  assert.equal(s.last, 'mars');
  await answer(s, round);
  stop(s);
});

test('a fact that would answer the next question gives way to another one about that place', async () => {
  for (const [level, first, next, fact] of [
    [4, 'earth', 'sun', 'Wokół Ziemi krąży Księżyc.'], // (not "Dzięki światłu Słońca ..." before "Co świeci i grzeje?")
    [4, 'mars', 'mars', 'Mars ma dwa małe księżyce.'], // (not the red one before "Która planeta jest czerwona?")
    [4, 'jupiter', 'mars', 'Jowisz jest największą planetą w Układzie Słonecznym.'], // (not the Red Spot)
    [4, 'mars', 'saturn', 'To rdza w pyle barwi Marsa na czerwono.'],
    [2, 'mars', 'mars', 'To rdza w pyle barwi Marsa na czerwono.'], // (asked by name, which says it anyway)
    [6, 'space:uranus', 'space:venus', 'Neptun ma pierścienie, ale trudno je zobaczyć.'], // (not "... niż na Ziemi!" before "Co jest po Wenus?")
  ]) {
    const { s } = await whileTelling(level, first, next);
    assert.deepEqual(globalThis.__lines, [fact], `${first}, then ${next} at level ${level}`);
    stop(s);
  }
});

test('where every line about the place gives the next answer away, she hears none and can tap at once', async () => {
  const { s } = await whileTelling(4, 'saturn', 'saturn');
  assert.deepEqual(globalThis.__lines, T.telescopeFeature('saturn'));
  await s.choices.find((o) => o.userData.place !== 'saturn').userData.onTap();
  assert.equal(s.learn.current.wrong, 1);
  stop(s);
});

test('her answer is timed from the start of the question, not from the fact before it', async () => {
  for (const [level, first, next, during] of [[2, 'mars', 'saturn', 'nothing'], [4, 'saturn', 'mars', 'a tap'], [6, 'space:venus', 'space:mars', 'a wrong tap']]) {
    const { s, round } = await whileTelling(level, first, next);
    const wrong = s.choices.find((o) => o.userData.place !== s.last);
    later(4000); // (the fact)
    if (during === 'nothing') { globalThis.__cut(); await toQuestion(); }
    else await wrong.userData.onTap();
    later(900); // (the question is still being said)
    globalThis.__held = false;
    await s.choices.find((o) => o.userData.place === s.last).userData.onTap();
    await round;
    const ms = s.answers.at(-1).latencyMs;
    assert.ok(ms >= 900 && ms < 1900, `${during} during the fact: ${ms} ms`);
    stop(s);
  }
});

test('the place she has just answered is not asked about again as her visit', async () => {
  startSession();
  getSession().visited = { mars: 1 };
  const s = scene(5);
  s.pick = () => 'mars';
  await answer(s, s.round(3));
  s.pick = () => 'jupiter';
  const round = s.round(4);
  assert.equal(s.last, 'jupiter', 'picked as without a visit');
  await answer(s, round);
  stop(s);
});

test('a road place tapped while the question is being said does not leave it cut', async () => {
  const s = scene(6);
  s.pick = () => 'space:venus';
  globalThis.__held = true;
  const round = s.round(1);
  const venus = roadThings(s).find((o) => o.userData.road === 'venus');
  venus.userData.onTap(); // (a name alone is not awaited here: it is still being said)
  globalThis.__cut(); // (the name is over)
  await toQuestion();
  assert.deepEqual(globalThis.__lines, ['Co jest po Wenus?', 'To jest Wenus.', 'Co jest po Wenus?']);
  globalThis.__cut(); // (heard to the end)
  await toQuestion();
  venus.userData.onTap();
  globalThis.__cut();
  await toQuestion();
  assert.equal(globalThis.__lines.at(-1), 'To jest Wenus.', 'a question she has heard is not said again');
  s.choices.find((o) => o.userData.place === 'earth').userData.onTap(); // (not awaited: "Tak!" is still being said)
  venus.userData.onTap(); // (the road is still up)
  await toQuestion();
  assert.equal(globalThis.__lines.at(-1), 'To jest Wenus.', 'no question once it is answered');
  globalThis.__cut?.();
  await round;
  stop(s);
});

test('the facts of a place take turns: one not heard in this sitting first, then the one begun longest ago', async () => {
  const heard = async () => {
    await playRun(2, (s) => { s.pick = () => 'mars'; });
    return globalThis.__lines.filter((line) => SPACE_FACTS.mars.indexOf(line) > 0);
  };
  const lines = (order) => order.map((i) => SPACE_FACTS.mars[i]);
  startSession();
  assert.deepEqual(await heard(), lines([1, 2, 3, 1])); // (three before the next questions, one before the ending)
  assert.deepEqual(await heard(), lines([2, 3, 1, 2]), 'a later run goes on from there');
  startSession();
  assert.deepEqual(await heard(), lines([1, 2, 3, 1]), 'a new sitting starts over');
});

test('the question comes a breath after the fact', async (t) => {
  t.after(() => { delete globalThis.__wait; });
  const waits = [];
  const { s } = await whileTelling(2, 'mars', 'saturn');
  globalThis.__wait = (ms) => new Promise((end) => { waits.push({ ms, end }); });
  globalThis.__cut(); // (the fact is over)
  await toQuestion();
  assert.deepEqual(globalThis.__lines, T.telescopeFact('mars'), 'not on the heels of the fact');
  assert.deepEqual(waits.map((w) => w.ms), [CONFIG.voicePause]);
  assert.ok(CONFIG.voicePause > 0);
  delete globalThis.__wait;
  waits[0].end();
  await toQuestion();
  assert.deepEqual(globalThis.__lines, [...T.telescopeFact('mars'), 'Gdzie jest Saturn?']);
  stop(s);
});

test('a road place tapped while the fact is told says its name, and the question follows it', async () => {
  const { s, round } = await whileTelling(6, 'space:venus', 'space:mars');
  const [venus, sun] = ['venus', 'sun'].map((kind) => roadThings(s).find((o) => o.userData.road === kind));
  const fact = globalThis.__lines[0];
  await venus.userData.onTap();
  await sun.userData.onTap();
  await toQuestion();
  assert.deepEqual(globalThis.__lines, [fact, 'To jest Wenus.', 'To jest Słońce.'], 'nothing over the name she is hearing');
  globalThis.__cut();
  await toQuestion();
  assert.deepEqual(globalThis.__lines, [fact, 'To jest Wenus.', 'To jest Słońce.', 'Co jest po Marsie?']);
  globalThis.__held = false;
  await answer(s, round);
  assert.deepEqual(s.answers.slice(1).map((e) => e.firstTry), [true]);
  stop(s);
});

/** A whole run with every right answer tapped. Returns what was asked about, question by question. */
async function playRun(level, before = () => {}) {
  CONFIG.level = level;
  globalThis.__lines = [];
  globalThis.__held = false;
  const s = new TelescopeMission({ home() {}, startMission() {} });
  before(s);
  s.enter(); s.collect();
  const asked = [], rounds = new Set();
  for (let step = 0; step < 250 && !globalThis.__celebration; step++) {
    const right = s.choices.find((o) => o.userData.place === s.last && o.userData.onTap);
    if (right) {
      if (!rounds.has(s.roundIndex)) { rounds.add(s.roundIndex); asked.push(s.last); }
      await right.userData.onTap();
      later(); // (where the tap only brought the question, she taps again once she has heard some of it)
    }
    s.update(0.05, step * 0.05);
    await flush();
  }
  assert.ok(globalThis.__celebration, 'the run ends');
  stop(s);
  return asked;
}

const QUICK = { correct: true, mission: 'telescope', latencyMs: 1500, assistLevel: 0 };
const LOST = [{ correct: false, errorType: 'timeout' }, { correct: false, errorType: 'overTap' }, { correct: false, errorType: 'overTap' }, { ...QUICK, latencyMs: 90000, assistLevel: 3 }];
/** A sitting in which she has slowed right down: the game is about to say "Jeszcze tylko jedno!". */
const worn = () => {
  for (let i = 0; i < 4; i++) noteEvent(getSession(), QUICK);
  for (let i = 0; i < 5; i++) for (const ev of LOST) noteEvent(getSession(), ev);
};

test('once she seems tired the last question is one the table gives, not one about a visit', async () => {
  for (const [state, tire, rounds] of [['very tired', worn, 2], ['wound down earlier', () => { getSession().endedEarly = true; }, 5]]) {
    startSession();
    getSession().visited = { neptune: 1 };
    tire();
    const asked = await playRun(4); // (Neptune is not in level 4's pool: only a visit could ask about it)
    assert.equal(asked.length, rounds, state);
    assert.ok(!asked.includes('neptune'), `${state}: ${asked}`);
    assert.ok(!globalThis.__lines.includes('Która planeta jest najdalej od Słońca?'), state);
    assert.equal(globalThis.__lines.includes(T.oneMore()[0]), state === 'very tired');
  }
  startSession();
  getSession().visited = { neptune: 1 };
  assert.equal((await playRun(4)).at(-1), 'neptune', 'rested, she is asked about it');
});

test('a later run in the same sitting asks about the visited place it has not asked about yet', async (t) => {
  t.mock.method(Math, 'random', () => 0); // (left to chance, the same place would come both times)
  startSession();
  getSession().visited = { mars: 1, saturn: 1 };
  const last = () => playRun(2, (s) => { s.pick = () => 'earth'; }).then((asked) => asked.at(-1));
  assert.deepEqual([await last(), await last()], ['mars', 'saturn']);
});

test('every telescope level completes with the real picker, progress, session and base celebration', async () => {
  for (let level = 1; level <= 6; level++) {
    CONFIG.level = level;
    globalThis.__hops = [];
    startSession();
    let homes = 0;
    const again = [], events = [];
    const s = new TelescopeMission({ home() { homes++; }, startMission(kind) { again.push(kind); } });
    const off = learning.subscribe((e) => events.push(e));
    s.enter(); s.collect(); optimizeScene(s.scene);
    for (let step = 0; step < 250 && !globalThis.__celebration; step++) {
      const right = s.choices.find((o) => o.userData.place === s.last && o.userData.onTap);
      if (right) await right.userData.onTap();
      later();
      s.update(0.05, step * 0.05);
      await flush();
    }
    assert.equal(globalThis.__celebration?.kind, 'telescope');
    assert.deepEqual(globalThis.__progress, level < 3 ? [1, 2, 3, 4] : [1, 2, 3, 4, 5]);
    assert.equal(events.filter((e) => e.correct).length, LEVELS.telescope[level - 1].rounds);
    assert.ok(events.every((e) => e.skill === (level === 6 ? 'sequence' : 'space')));
    assert.equal(getSession().missionsCompleted, 1);
    const end = globalThis.__lines.lastIndexOf('Brawo! Znasz już kosmos!'); // (the lines of earlier levels are still in the list)
    assert.ok(SPACE_FACTS[s.last].indexOf(globalThis.__lines[end - 1]) > 0, 'the last answer has its fact too');
    globalThis.__celebration.onAgain();
    assert.deepEqual(again, ['telescope']);
    globalThis.__celebration.onHome();
    globalThis.__hud.onHome();
    assert.equal(homes, 2);
    stop(s); off(); await flush();
  }
});

function bounds(obj, camera, width, height) {
  const points = [];
  obj.updateWorldMatrix(true, true);
  obj.traverseVisible((part) => {
    if (part.userData.decorative || part.material?.visible === false) return;
    if (part.isSprite) {
      const center = part.getWorldPosition(new THREE.Vector3());
      const scale = part.getWorldScale(new THREE.Vector3());
      for (const x of [-0.5, 0.5]) for (const y of [-0.5, 0.5]) points.push(center.clone().add(new THREE.Vector3(x * scale.x, y * scale.y, 0)).project(camera));
      return;
    }
    if (!part.geometry) return;
    const pos = part.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) points.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(part.matrixWorld).project(camera));
  });
  const xs = points.map((p) => (p.x + 1) * width / 2), ys = points.map((p) => (1 - p.y) * height / 2);
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
}

test('choices are separate, at least 120 px, and Jupiter is clearly larger for its feature question', async () => {
  for (const [width, height] of [[1180, 820], [1366, 1024]]) {
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 500);
    for (let level = 1; level <= 6; level++) {
      const s = scene(level);
      camera.position.copy(s.view.pos); camera.lookAt(s.view.look); camera.updateMatrixWorld(true);
      for (const kind of s.L.pool) {
        if (s.L.ask === 'order' && kind === 'neptune') continue;
        s.pick = () => s.L.ask === 'order' ? `space:${kind}` : kind;
        const round = s.round(1);
        await toQuestion();
        for (const obj of s.choices) {
          const b = bounds(obj, camera, width, height);
          assert.ok(b.right - b.left >= 120, `${width} ${kind} ${obj.userData.place}: ${b.right - b.left}`);
          for (const other of s.choices.filter((o) => o !== obj)) {
            const c = bounds(other, camera, width, height);
            assert.ok(b.right < c.left || b.left > c.right || b.bottom < c.top || b.top > c.bottom, `${kind}: choices overlap`);
          }
        }
        if (level === 4 && kind === 'jupiter') {
          const widths = s.choices.map((obj) => { const b = bounds(obj, camera, width, height); return [obj.userData.place, b.right - b.left]; });
          const jupiter = widths.find(([k]) => k === 'jupiter')[1];
          assert.ok(widths.filter(([k]) => k !== 'jupiter').every(([, w]) => jupiter >= w * 1.4));
        }
        await s.choices.find((o) => o.userData.place === s.last).userData.onTap();
        await round;
      }
      stop(s);
    }
  }
});

test('the telescope has no shadows or point lights and stays below the medium draw budget', () => {
  const s = scene(3);
  s.L = { ...s.L, pool: ['saturn', 'uranus', 'blackhole', 'comet'], choices: 4 };
  s.pick = () => 'saturn';
  s.round(1);
  const choice = s.choices.find((o) => o.userData.place === 'saturn');
  s.success(choice.position, { big: true });
  let draws = 0;
  s.scene.traverseVisible((o) => {
    assert.equal(o.castShadow, false);
    assert.equal(o.receiveShadow, false);
    assert.ok(!o.isPointLight);
    if (!o.isMesh && !o.isSprite && !o.isPoints && !o.isLine) return;
    for (const m of [o.material].flat()) if (m.visible) draws += m.transparent && m.side === THREE.DoubleSide && !m.forceSinglePass ? 2 : 1;
  });
  assert.ok(draws + 20 < 100, `${draws} plus 20 medium post passes`);
  stop(s);
});

test('an order round with its whole road stays below the medium draw budget', () => {
  const s = scene(6);
  s.pick = () => 'space:saturn';
  s.round(1);
  let draws = 0;
  s.scene.traverseVisible((o) => {
    assert.equal(o.castShadow, false);
    assert.ok(!o.isPointLight);
    if (!o.isMesh && !o.isSprite && !o.isPoints && !o.isLine) return;
    for (const m of [o.material].flat()) if (m.visible) draws += m.transparent && m.side === THREE.DoubleSide && !m.forceSinglePass ? 2 : 1;
  });
  assert.ok(draws + 20 < 100, `${draws} plus 20 medium post passes`);
  stop(s);
});

test('telescope is suggested as a space game, but is never a road stop', () => {
  assert.equal(PLACES.telescope.domain, 'space');
  assert.doesNotThrow(() => checkLayout(['telescope']));
  assert.equal(ROAD_ORDER.includes('telescope'), false);
  startSession();
  assert.equal(suggestNext(getSession(), ['telescope']), 'telescope');
  const starts = [];
  const map = new Space({ startMission(kind) { starts.push(kind); } }, { at: 'saturn' });
  const index = map.routeIndex;
  map.openScope('telescope');
  assert.deepEqual(starts, ['telescope']);
  assert.equal(map.routeIndex, index);
  assert.equal(map.at, 'saturn');
  map.state = 'flying';
  map.openScope('telescope');
  assert.deepEqual(starts, ['telescope']);
});

test('every painted choice can be hit at its centre, including four-choice matching', async () => {
  const camera = new THREE.PerspectiveCamera(42, 1180 / 820, 0.1, 500);
  for (const ask of ['name', 'match']) {
    const s = scene(5);
    camera.position.copy(s.view.pos); camera.lookAt(s.view.look); camera.updateMatrixWorld(true);
    s.L = { ...s.L, ask, choices: 4 };
    for (const kind of itemsFor(s.L)) {
      s.pick = () => kind;
      const round = s.round(1);
      await toQuestion();
      s.scene.updateMatrixWorld(true);
      for (const obj of s.choices) {
        const point = obj.getWorldPosition(new THREE.Vector3()).project(camera);
        const ray = new THREE.Raycaster();
        ray.setFromCamera(new THREE.Vector2(point.x, point.y), camera);
        const hits = ray.intersectObjects(s.tappables, true);
        assert.ok(hits.length);
        let hit = hits[0].object;
        while (hit && !hit.userData.onTap) hit = hit.parent;
        assert.equal(hit, obj);
        const b = bounds(obj, camera, 1180, 820);
        assert.ok(b.right - b.left >= 120);
        for (const other of s.choices.filter((o) => o !== obj)) {
          const c = bounds(other, camera, 1180, 820);
          assert.ok(b.right < c.left || b.left > c.right || b.bottom < c.top || b.top > c.bottom);
        }
      }
      await s.choices.find((o) => o.userData.place === s.last).userData.onTap();
      await round;
    }
    stop(s);
  }
});
