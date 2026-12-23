import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { moments } from './moments.js';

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
    export const wait = () => (globalThis.__held ? new Promise((end) => globalThis.__waits.push(end)) : new Promise(setImmediate));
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
const { StonesMission } = await import('../src/scenes/stones.js');
const { MoonMission } = await import('../src/scenes/moon.js');
const { MercuryMission } = await import('../src/scenes/mercury.js');
const { CountingMission } = await import('../src/scenes/counting.js');
const { PortMission } = await import('../src/scenes/port.js');
const { LighthouseMission } = await import('../src/scenes/lighthouse.js');
const { BalloonsMission } = await import('../src/scenes/balloons.js');
const { ReefMission } = await import('../src/scenes/reef.js');
const { VenusMission } = await import('../src/scenes/venus.js');
const { LettersMission } = await import('../src/scenes/letters.js');
const { MarsMission } = await import('../src/scenes/mars.js');
const { NameMission } = await import('../src/scenes/name.js');
const { markDemoSeen } = await import('../src/progress.js');

const flush = async () => { for (let i = 0; i < 5; i++) await new Promise(setImmediate); };
const until = async (predicate, what) => {
  for (let i = 0; i < 200; i++) { if (predicate()) return; await flush(); }
  assert.fail(`never reached: ${what}`);
};
const heard = async () => { voice.finish(); await flush(); };
const said = (line) => [line].flat().join(' ');
const started = (from) => voice.lines.slice(from).map((l) => l.text);
const tapBubble = async () => { globalThis.__bubble.onTap(); await flush(); };

async function mission(t, Scene, level) {
  Object.assign(globalThis, { __held: false, __waits: [], __bounces: 0 });
  Object.assign(voice, { lines: [], now: null });
  CONFIG.level = level;
  startSession();
  const s = new Scene({ home() {}, startMission() {} });
  s.build(); s.collect();
  await s.landed;
  t.after(() => { s.alive = false; s.exit(); voice.stop(); });
  return s;
}
const lookout = (t, level) => mission(t, LookoutMission, level);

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

/** The second wrong floor a moment after the first, while its "no" is still being said. */
async function twoQuickWrongs(s) {
  await wrongFloor(s);
  const no = voice.now, lines = voice.lines.length;
  await wrongFloor(s);
  return { no, lines };
}
const lit = (s) => s.signs[s.last - 1].userData.halo.material.opacity;

test('a clue brought by a quick wrong tap shows at once and is said when the "no" has been said', async (t) => {
  const s = await firstRide(t);
  assert.equal(lit(s), 0);
  const { no, lines } = await twoQuickWrongs(s);
  assert.deepEqual([lit(s), started(lines), no.cut], [1, [], false]);
  await heard();
  assert.deepEqual(started(lines), [said(T.kittenLook())]);
});

test('a right answer while the clue waits wins: the clue is never said', async (t) => {
  const s = await firstRide(t);
  const { lines } = await twoQuickWrongs(s);
  s.onPress(s.last);
  await flush();
  voice.stop();
  await flush();
  assert.ok(!started(lines).includes(said(T.kittenLook())));
});

test('leaving while the clue waits drops it', async (t) => {
  const s = await firstRide(t);
  const { lines } = await twoQuickWrongs(s);
  s.leaveTo(() => {});
  await flush();
  assert.deepEqual(started(lines), []);
});

test('a new "no" 1.5 s later still interrupts, and the clue it overtakes is not said', async (t) => {
  let skipped = 0;
  const real = performance.now.bind(performance);
  t.mock.method(performance, 'now', () => real() + skipped);
  const s = await firstRide(t);
  const { no, lines } = await twoQuickWrongs(s);
  skipped = 1600;
  await wrongFloor(s);
  assert.equal(no.cut, true);
  await heard();
  assert.deepEqual(started(lines).map((l) => /^Nie/.test(l)), [true]);
});

test('a clue that counts aloud by itself waits for the "no" too', async (t) => {
  const s = await mission(t, StonesMission, 5);
  s.round(0);
  const stone = (n) => s.tappables.find((o) => o.userData.num === n && o.parent && !o.userData.gone);
  await until(() => stone(1), 'the first stones');
  await stone(1).userData.onTap(stone(1));
  await until(() => s.last === 2 && s.learn.current?.skill === 'sequence', 'the second row');
  await until(() => voice.now, 'its question');
  while (voice.now) await heard();
  const wrong = () => s.tappables.find((o) => o.userData.num !== undefined && o.userData.num !== s.last && o.parent && !o.userData.gone);
  await wrong().userData.onTap(wrong());
  await flush();
  const no = voice.now, lines = voice.lines.length;
  await wrong().userData.onTap(wrong());
  await flush();
  assert.deepEqual([started(lines), no.cut], [[], false]);
  await heard();
  assert.deepEqual(started(lines), [said(T.number(1))]);
});

test('a number she counts herself is said at once, also while a "no" is being said', async (t) => {
  const s = await mission(t, MoonMission, 1);
  s.howManyRound();
  await until(() => s.phase === 'choosing', 'the tiles');
  await heard();
  const wrong = () => s.blocks.find((b) => b.userData.num !== s.last && b.parent);
  await wrong().userData.onTap(wrong());
  await wrong().userData.onTap(wrong());
  await flush();
  const lines = voice.lines.length;
  s.prints[0].userData.onTap(s.prints[0]);
  await flush();
  assert.deepEqual(started(lines), [said(T.number(1))]);
});

/** A tap on the bubble that finds nothing to say: no line, not even an empty one, and the bounce. */
async function onlyBounces() {
  const lines = voice.lines.length, bounces = globalThis.__bounces;
  await tapBubble();
  assert.deepEqual([started(lines), globalThis.__bounces - bounces], [[], 1]);
}

test('on Mercury, a tap on the speaker while she looks, before the question was ever said, only bounces', async (t) => {
  const s = await mission(t, MercuryMission, 3);
  s.craterRound();
  await until(() => voice.now, '"Szybkie oko!"');
  globalThis.__held = true; // the two-second look never ends
  await heard();
  assert.equal(s.learn.current?.skill, 'quantity');
  await onlyBounces();
});

test('in the pause before a first question, a tap on the bubble does not ask it early', async (t) => {
  const s = await lookout(t, 3);
  globalThis.__held = true; // the pause after the story never ends
  s.round(0);
  await flush();
  await heard();
  await onlyBounces();
});

test('a treat she counts is heard to the end, with no held clue coming over it', async (t) => {
  const s = await mission(t, CountingMission, 3);
  s.howManyRound();
  const blocks = () => s.tappables.filter((o) => o.userData.num !== undefined && o.parent);
  const bones = () => s.tappables.filter((o) => o.userData.num === undefined && o.userData.tapHeight === 0 && o.userData.still);
  await until(() => blocks().length && bones().length === s.last, 'the bones and the numerals');
  await heard();
  const wrong = () => blocks().find((o) => o.userData.num !== s.last);
  await wrong().userData.onTap(wrong());
  await wrong().userData.onTap(wrong());
  await flush();
  const lines = voice.lines.length;
  bones()[0].userData.onTap(bones()[0]);
  await flush();
  assert.deepEqual([started(lines), voice.now.cut], [[said(T.number(1))], false]);
});

test('at the Port, after she tooted along with the clap, the bubble still says how to toot', async (t) => {
  const s = await mission(t, PortMission, 1);
  s.pick = () => 'FOKA';
  s.round(0);
  await flush();
  await heard(); // the story
  await until(() => s.phase === 'asking' && voice.now, 'the clap');
  s.toot();
  for (let i = 0; i < 40 && voice.now; i++) await heard();
  const lines = voice.lines.length;
  await tapBubble();
  assert.deepEqual(started(lines), [said(T.portToot())]);
});

/** What has been said since line `from`, and what was cut. */
const spoken = (from) => voice.lines.slice(from).map((l) => (l.cut ? `${l.text} (cut)` : l.text));
const hearAll = async () => { for (let i = 0; i < 40 && voice.now; i++) await heard(); };
const NO = /^Nie, (to )?nie ten\./;

test('a wrong tap while she is praised: her "no" is heard whole, and the question that waited comes after it', async (t) => {
  const s = await firstRide(t);
  s.talk = null;
  const riding = s.onPress(s.last);
  await until(() => { if (voice.now && !s.talk) voice.finish(); return s.talk; }, 'the praise');
  s.round(1);
  await flush();
  const lines = voice.lines.length;
  await wrongFloor(s);
  assert.match(voice.now.text, NO);
  await flush();
  assert.equal(voice.now, voice.lines[lines], 'nothing talks over it');
  await hearAll();
  await riding;
  assert.match(spoken(lines).join(' '), wholeThenOnce(T.kittenWhere()));
});

/** A "no" said to its end, then the question once, with nothing after it. */
const wholeThenOnce = (question, no = NO.source.slice(1)) => new RegExp(`^${no} ${said(question).replace(/[?.!]/g, '\\$&')}$`);
const thing = (key) => (s) => s.tappables.find((o) => o.parent && ![undefined, null, s.last].includes(o.userData[key]));
const boat = (s) => ['asking', 'making'].includes(s.phase) && (s.boats?.[0] ?? s.boat);

// The question is open and waits for the praise. She has not heard it, so the "no" is followed by all of it and not by the short one.
for (const [place, Scene, level, wrong, question, no] of [
  ["Venus's Clouds, while the clouds slide apart", VenusMission, 1, thing('choice'), T.venusAsk],
  ['Mercury', MercuryMission, 1, thing('num'), T.mercuryStayAsk, said(T.mercuryWrong())],
  ['Kitty Park', LettersMission, 2, thing('letter'), (s) => T.findLetter(s.last)],
  ['Mars', MarsMission, 1, thing('num'), (s) => T.marsAsk(s.last)],
  ['Mars, by its dots', MarsMission, 4, thing('num'), T.marsDots],
  ['a new river', StonesMission, 1, thing('num'), T.riverAgain],
  ['the Name Train', NameMission, 4, thing('letter'), (s) => T.spellNext(s.last)],
  ['the Port', PortMission, 2, boat, (s) => [...T.portName(s.word), ...T.portToot()], said(T.portTooFew())],
  ['the Lighthouse', LighthouseMission, 3, boat, (s) => [...T.lighthouseMake(s.target), ...T.lighthouseDoneTap()], said(T.lighthouseTooFew())],
]) {
  test(`at ${place}, a wrong tap while she is praised gets a whole "no" and then the whole question, once`, async (t) => {
    if (Scene === PortMission) markDemoSeen('port.together');
    const s = await mission(t, Scene, level);
    s.talk = s.say(['Brawo!']);
    s.round(1);
    for (let i = 0; !(s.learn.current && wrong(s)); i++) { // (her tap comes the moment there is something to tap)
      assert.ok(i < 5000, 'something to tap');
      await (i % 50 ? undefined : new Promise(setImmediate));
    }
    const lines = voice.lines.length, tapped = wrong(s), asked = question(s);
    tapped.userData.onTap(tapped);
    await flush();
    await hearAll();
    assert.match(spoken(lines).join(' '), wholeThenOnce(asked, no));
  });
}

test('at the Lighthouse, three quick wrong taps while she is praised get the question once, and then the clue', async (t) => {
  const s = await mission(t, LighthouseMission, 3);
  s.pick = () => 2;
  s.talk = s.say(['Brawo!']);
  s.round(1);
  await until(() => boat(s) && s.learn.current && s.tappables.includes(boat(s)), 'the boat');
  const lines = voice.lines.length;
  for (let i = 0; i < 3; i++) { s.tapBoat(); await flush(); }
  await flush(); // (the lamp has shown her the count while the question still plays)
  await hearAll();
  const all = spoken(lines).join(' ');
  assert.equal(all, said([...T.lighthouseTooFew(), ...T.lighthouseMake(2), ...T.lighthouseDoneTap(), ...T.lighthouseCountHelp()]));
});

/** The River's third row: the clue counts two stones aloud. */
async function thirdRow(t, { asked = true } = {}) {
  const s = await mission(t, StonesMission, 5);
  s.round(0);
  const stone = (n) => s.tappables.find((o) => o.userData.num === n && o.parent && !o.userData.gone);
  for (const n of [1, 2]) {
    await until(() => s.last === n && stone(n), `stone ${n}`);
    await stone(n).userData.onTap(stone(n));
  }
  await until(() => s.last === 3 && s.learn.current?.item === '3', 'the third row');
  await flush();
  if (asked) await hearAll();
  const wrong = () => s.tappables.find((o) => o.userData.num !== undefined && o.userData.num !== s.last && o.parent && !o.userData.gone);
  return { s, tapWrong: async () => { const w = wrong(); await w.userData.onTap(w); await flush(); } };
}

test('in the River, a "no" that cuts off "Tak! Dwa!" ends with "Dwa… i co dalej?" and not with "A teraz?" alone', async (t) => {
  const { tapWrong } = await thirdRow(t, { asked: false });
  const lines = voice.lines.length;
  await tapWrong();
  await hearAll();
  assert.match(spoken(lines).join(' '), wholeThenOnce(T.riverAfter(2)));
});

for (const during of ['its first number', 'the "no" before it']) {
  test(`in the River, the count that is a clue stops at a newer "no" during ${during}, and never talks over it`, async (t) => {
    const pass = moments(t);
    const { tapWrong } = await thirdRow(t);
    await tapWrong();
    await hearAll();
    pass();
    await tapWrong();
    assert.match(voice.now.text, NO);
    if (during === 'its first number') {
      await heard();
      assert.equal(voice.now.text, said(T.number(1)));
    }
    pass();
    const lines = voice.lines.length;
    await tapWrong();
    assert.match(voice.now.text, NO);
    await hearAll();
    assert.deepEqual([spoken(lines).length, voice.lines[lines].cut], [1, false], spoken(lines).join(' | '));
  });
}

for (const [place, Scene, level, open, key] of [
  ['the Reef', ReefMission, 2, (s) => s.phase === 'asking', 'choice'],
  ['the Reef, where it goes', ReefMission, 4, (s) => s.phase === 'asking', 'choice'],
  ['the Lighthouse', LighthouseMission, 1, (s) => s.phase === 'choosing', 'num'],
]) {
  test(`at ${place}, the clue that shows her where to look does not end by asking over a "no"`, async (t) => {
    const s = await mission(t, Scene, level);
    if (Scene === LighthouseMission) s.pick = () => 3; // (one dot is lit before her tap, two after it)
    s.round(0);
    await until(() => { if (voice.now) voice.finish(); return open(s) && s.aid?.queued === false && !s.speaking; }, 'the question, heard');
    for (const seconds of [6, 10, 17]) {
      s.aid.quietFrom = performance.now() - seconds * 1000 - 1;
      s.tickAssist();
      if (seconds < 17) await hearAll();
    }
    voice.now?.end(); // ("Popatrz uważnie!" is over: she looks from one to the next)
    voice.now = null;
    await new Promise(setImmediate);
    const wrong = s.tappables.find((o) => o.parent && ![undefined, null, s.last].includes(o.userData[key]));
    const lines = voice.lines.length;
    wrong.userData.onTap(wrong);
    await flush();
    await flush();
    assert.match(voice.lines[lines].text, NO);
    assert.deepEqual([spoken(lines).length, voice.lines[lines].cut], [1, false], spoken(lines).join(' | '));
  });
}

for (const seen of [false, true]) {
  test(`at the Port, "Za mało!" during ${seen ? 'a clap she knows' : 'the first clap'} is heard whole and ends the clap`, async (t) => {
    if (seen) markDemoSeen('port.together');
    const s = await mission(t, PortMission, 1);
    s.pick = () => 'FOKA';
    s.round(0);
    await flush();
    await heard(); // the story
    await until(() => s.phase === 'asking' && voice.now, 'the clap');
    const lines = voice.lines.length;
    s.boats[0].userData.onTap(s.boats[0]);
    await flush();
    assert.ok(voice.now.text.startsWith(said(T.portTooFew())));
    await hearAll();
    assert.equal(spoken(lines).length, 1, spoken(lines).join(' | '));
  });
}

test('a "no" that something cut off is said again at her next wrong tap, however soon', async (t) => {
  const { wrong, count } = await howMany(t);
  await wrong();
  const no = voice.now;
  assert.match(no.text, NO);
  await count();
  assert.equal(no.cut, true, 'her own count cut it');
  await wrong();
  assert.match(voice.now.text, NO);
});

test('another mistake is answered at once: "Za dużo!" does not wait because "Za mało!" is still being said', async (t) => {
  const s = await mission(t, LighthouseMission, 3);
  s.pick = () => 2;
  s.round(0);
  await until(() => { if (voice.now) voice.finish(); return s.phase === 'making' && !voice.now && !s.speaking; }, 'the lamp');
  const flashes = async (n) => { for (let i = 0; i < n; i++) await s.tapLamp(); };
  await flashes(1);
  await s.tapBoat();
  const few = voice.now;
  assert.ok(few.text.startsWith(said(T.lighthouseTooFew())), few.text);
  await s.tapBoat();
  await flush();
  assert.deepEqual([voice.now === few, few.cut], [true, false], 'the same mistake: the same line plays on');
  await flashes(3);
  await s.tapBoat();
  await flush();
  assert.ok(voice.now.text.startsWith(said(T.lighthouseTooMany())), voice.now.text);
});

test('a third quick wrong tap shows the answer, and "Tutaj!" follows the "no"', async (t) => {
  const s = await firstRide(t);
  const { no, lines } = await twoQuickWrongs(s);
  await wrongFloor(s);
  assert.deepEqual([started(lines), no.cut], [[], false]);
  await hearAll();
  assert.deepEqual(started(lines), [said(T.here())]);
});

/** Treat House, "how many": the bones lie still, the question has been heard. */
async function howMany(t) {
  const s = await mission(t, CountingMission, 3);
  s.howManyRound();
  const blocks = () => s.tappables.filter((o) => o.userData.num !== undefined && o.parent);
  const bones = () => s.tappables.filter((o) => o.userData.num === undefined && o.userData.tapHeight === 0 && o.userData.still);
  await until(() => blocks().length && bones().length === s.last, 'the bones and the numerals');
  await hearAll();
  const tap = async (o) => { o.userData.onTap(o); await flush(); };
  return { s, wrong: () => tap(blocks().find((o) => o.userData.num !== s.last)), count: () => tap(bones().find((o) => !o.userData.counted)) };
}

test('at the Treat House, "Za mało!" is not started over by more taps on Chase, brings no clue, and is said again once she has given one more', async (t) => {
  const s = await mission(t, CountingMission, 4);
  s.pick = () => 4;
  s.giveRound();
  await until(() => voice.now, 'the question');
  await hearAll();
  const give = async () => { const b = s.tappables.find((o) => o.userData.drag); b.userData.drag.onTap(b); await flush(); };
  const done = async () => { s.pup.userData.onTap(s.pup); await flush(); };
  await give();
  await hearAll();
  const lines = voice.lines.length;
  for (let i = 0; i < 3; i++) await done();
  await hearAll();
  assert.deepEqual(spoken(lines), [said(T.tooFew())]);
  await give();
  await done();
  assert.equal(voice.now.text, said(T.tooFew()));
});

test('on Balloon Hill, a tap on the bubble lets "Tak! Jeden!" finish', async (t) => {
  globalThis.document.querySelector = () => null;
  const s = await mission(t, BalloonsMission, 1);
  s.round(0);
  await until(() => voice.now, 'the question');
  await hearAll();
  const balloon = s.balloons.find((b) => b.userData.letter === s.last);
  balloon.userData.onTap(balloon);
  await flush();
  const count = voice.now, lines = voice.lines.length;
  assert.ok(count.text.endsWith(said(T.number(1))));
  await tapBubble();
  assert.deepEqual([started(lines), count.cut], [[], false]);
});

test('at the Reef, three quick wrong taps while she is praised get the question once, and then the answer', async (t) => {
  const s = await mission(t, ReefMission, 1);
  let looked;
  s.pointAlong = () => new Promise((end) => { looked = end; }); // (in the game the two hops end after "Tutaj!" has)
  s.talk = s.say(['Brawo!']);
  s.round(1);
  await until(() => s.learn.current && thing('choice')(s), 'something to tap');
  const lines = voice.lines.length, asked = s.prompt;
  for (let i = 0; i < 3; i++) { const o = thing('choice')(s); o.userData.onTap(o); await flush(); }
  await hearAll();
  looked?.();
  await flush();
  await hearAll();
  assert.match(spoken(lines).join(' '), wholeThenOnce([...asked, ...T.here()]));
});

const tapWrong = (key) => async (s) => { const o = thing(key)(s); o.userData.onTap(o); await flush(); };
for (const [place, Scene, level, shows, newer] of [
  ['the Reef', ReefMission, 1, 'pointAlong', tapWrong('choice')],
  ['the Reef, where it goes', ReefMission, 4, 'pointAlong', tapWrong('choice')],
  ['the Lighthouse, by its dots', LighthouseMission, 1, 'pointAlong', tapWrong('num')],
  ['the Lighthouse, one more', LighthouseMission, 4, 'showFlashes', tapBubble],
]) {
  test(`at ${place}, a line said to its end while she is still being shown is not followed by the clue's question`, async (t) => {
    const s = await mission(t, Scene, level);
    s.round(0);
    await until(() => { if (voice.now) voice.finish(); return s.aid?.queued === false && !s.speaking; }, 'the question, heard');
    let shown;
    s[shows] = () => new Promise((end) => { shown = end; });
    for (const seconds of [6, 10, 17]) {
      s.aid.quietFrom = performance.now() - seconds * 1000 - 1;
      s.tickAssist();
      await flush();
      await hearAll();
    }
    const before = voice.lines.length;
    await newer(s);
    await hearAll();
    assert.ok(voice.lines.length > before, 'something newer was said');
    const after = voice.lines.length;
    shown();
    await flush();
    assert.deepEqual(started(after), []);
  });
}

test('on the syllable train, a wrong tap before the first question is asked gets the "no" and the whole question, once', async (t) => {
  const s = await mission(t, NameMission, 10);
  globalThis.__held = true; // the pause before the first question, ended below
  s.round(0);
  await flush();
  const lines = voice.lines.length;
  await tapWrong('choice')(s);
  globalThis.__held = false;
  globalThis.__waits.splice(0).forEach((end) => end());
  await flush();
  await hearAll();
  assert.deepEqual([spoken(lines).length, voice.lines[lines].cut], [1, false], spoken(lines).join(' | '));
  assert.ok(voice.lines[lines].text.endsWith(said(s.prompt)), voice.lines[lines].text);
});
