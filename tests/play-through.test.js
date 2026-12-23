import test from 'node:test';
import assert from 'node:assert/strict';
import { voice, flush, until, heard, said, started, forget } from './voice-harness.js';

// The long parts go on while she plays: the next thing comes while she is praised, and the two long endings answer
// her taps without cutting what is said (docs/cosmos-plan/PLAN.md, `pace`).

const { CONFIG } = await import('../src/config.js');
const { T } = await import('../src/lang/pl.js');
const { startSession, getSession } = await import('../src/session/session.js');
const { dev, recordMission, resetProgress } = await import('../src/progress.js');
const { scoreRun } = await import('../src/progress/levelup.js');
const { learning } = await import('../src/learning/events.js');
const { optimizeScene } = await import('../src/fx/optimize.js');
const { SaturnMission } = await import('../src/scenes/saturn.js');
const { CometMission } = await import('../src/scenes/comet.js');
const { LookoutMission } = await import('../src/scenes/lookout.js');
const { NameMission } = await import('../src/scenes/name.js');
const { JupiterMission } = await import('../src/scenes/jupiter.js');

function open(t, Scene, level, setup = () => {}) {
  startSession();
  CONFIG.level = level;
  forget();
  const s = typeof Scene.prototype?.build === 'function' ? new Scene({ home() {}, startMission() {} }) : Scene({ home() {}, startMission() {} });
  setup(s);
  t.after(() => { s.alive = false; s.exit(); voice.stop(); });
  return s;
}
/** Hear lines out until the predicate holds. */
const hearUntil = (predicate, what) => until(() => { if (predicate()) return true; if (voice.now) voice.finish(); return false; }, what);

test('Saturn: the next piece comes while she is praised, and is asked about once the praise is over', async (t) => {
  const s = open(t, SaturnMission, 1, (x) => { x.plan = [{ kind: 'ice', size: 'same' }, { kind: 'rock', size: 'same' }]; x.rounds = 2; });
  s.enter();
  s.landed = Promise.resolve();
  await hearUntil(() => s.learn.current?.item === 'ice', 'the first piece');
  await heard();
  s.tappables.find((o) => o.userData.choice === 'ice').userData.onTap();
  await until(() => s.learn.current?.item === 'rock', 'the next piece');
  const praise = voice.now;
  assert.deepEqual([praise.text, praise.cut], [said(T.saturnRight('ice')), false], 'the praise is still being said');
  await heard();
  assert.equal(voice.now.text, said(s.prompt), 'then she is asked');
});

/** Fly the comets until one with this letter can be tapped, and tap it. */
async function catchOne(s, letter) {
  for (let i = 0; i < 1200; i++) {
    const c = s.comets.find((x) => x.userData.letter === letter && !x.userData.popped && x.userData.onTap);
    if (c) return c.userData.onTap();
    s.update(0.1, i * 0.1);
  }
  assert.fail(`no comet with ${letter} came`);
}

test('Comet: her count is not cut by a clue, and the next letter comes while she is praised', async (t) => {
  const real = performance.now.bind(performance);
  let skipped = 0;
  t.mock.method(performance, 'now', () => real() + skipped);
  const s = open(t, CometMission, 1, (x) => { x.pick = (skill, pool) => pool[0]; });
  s.enter();
  await hearUntil(() => s.last && voice.now?.text === said(T.cometAsk(s.last)), 'the question');
  await heard();
  const letter = s.last;
  catchOne(s, letter);
  const count = voice.now;
  assert.match(count.text, /Jeden!/);
  skipped += 60000; // (long enough for every clue)
  s.update(0.05, 1);
  s.update(0.05, 1.05); // (the first of the help is wordless: the next would be said)
  await flush();
  assert.deepEqual([voice.now === count, count.cut], [true, false], 'the count plays on');
  await heard();

  catchOne(s, letter);
  await until(() => s.roundIndex === 1 && s.learn.current, 'the next letter');
  const praise = voice.now;
  assert.ok(praise.text.endsWith(said(T.cometRoundDone())) && !praise.cut, 'the praise is still being said');
  assert.equal(s.comets.length, s.L.total, 'and the next comets are up');
  await heard();
  await until(() => voice.now, 'the question');
  assert.equal(voice.now.text, said(T.cometAsk(s.last)));
});

/** Fly the comets until one that is (or is not) the asked letter can be tapped. */
function inReach(s, right) {
  for (let i = 0; i < 1200; i++) {
    const c = s.comets.find((x) => (x.userData.letter === s.last) === right && !x.userData.popped && x.userData.onTap);
    if (c) return c;
    s.update(0.1, i * 0.1);
  }
  assert.fail(`no ${right ? 'right' : 'wrong'} comet came`);
}
const pickFirst = (x) => { x.pick = (skill, pool) => pool[0]; };
/** Catch the whole first letter: the next round's comets are up and the praise is still being said. */
async function toSecondLetter(t, level) {
  const s = open(t, CometMission, level, pickFirst);
  s.enter();
  await hearUntil(() => s.last && voice.now?.text === said(T.cometAsk(s.last)), 'the question');
  await heard();
  for (let i = 0; i < s.L.targets; i++) { inReach(s, true).userData.onTap(); await flush(); }
  await until(() => s.roundIndex === 1 && s.learn.current, 'the next letter');
  assert.ok(voice.now.text.endsWith(said(T.cometRoundDone())), 'the praise is being said');
  return s;
}
function judged(t) {
  const events = [];
  t.after(learning.subscribe((e) => events.push(e.errorType ?? 'right')));
  return events;
}

for (const level of [2, 4]) {
  test(`Comet level ${level}: until she has heard the letter a tap only bounces the comet, whichever it is`, async (t) => {
    const s = await toSecondLetter(t, level);
    const events = judged(t);
    const taps = async (when) => {
      const line = voice.now, lines = voice.lines.length, up = s.comets.length;
      for (const right of [false, true, false, false, false]) {
        const c = inReach(s, right), from = globalThis.__moves.length, sounds = globalThis.__sfx.length;
        c.userData.onTap();
        await flush();
        assert.ok(globalThis.__sfx.length > sounds, `${when}: a small sound`);
        globalThis.__moves[from](0.5);
        assert.ok(c.scale.x > 1, `${when}: the comet bounces`);
        globalThis.__moves[from](1);
      }
      assert.deepEqual([events, s.answers.length, s.comets.length], [[], s.L.targets, up], `${when}: nothing counted, nothing caught`);
      assert.deepEqual([voice.now === line, line.cut, voice.lines.length], [true, false, lines], `${when}: nothing said, "${line.text}" whole`);
    };
    await taps('during the praise');
    await heard();
    await until(() => voice.now, 'the question');
    assert.equal(voice.now.text, said(T.cometAsk(s.last)));
    await taps('during the question');
    await heard();
    inReach(s, false).userData.onTap();
    assert.deepEqual(events, ['wrongChoice'], 'now that she has heard it, a wrong one counts');
    assert.match(voice.now.text, /^Nie/);
  });
}

test('Comet: a question cut before its letter was heard leaves the taps unjudged', async (t) => {
  const s = await toSecondLetter(t, 2);
  const events = judged(t);
  await heard();
  await until(() => voice.now, 'the question');
  voice.stop(); // (the iPad locked)
  await flush();
  inReach(s, false).userData.onTap();
  assert.deepEqual(events, []);
  s.replay(); // (a tap on the bubble says it again)
  await heard();
  inReach(s, false).userData.onTap();
  assert.deepEqual(events, ['wrongChoice']);
});

test('Comet level 1 shows the letter: taps during the praise are judged, and what she is told waits for its end', async (t) => {
  const s = await toSecondLetter(t, 1);
  const events = judged(t), praise = voice.now;
  inReach(s, false).userData.onTap();
  await flush();
  assert.deepEqual(events, ['wrongChoice']);
  assert.deepEqual([voice.now === praise, praise.cut], [true, false], 'a "no" waits');
  await heard();
  assert.match(voice.now.text, /^Nie/);

  await heard();
  for (let i = 0; i < s.L.targets; i++) { inReach(s, true).userData.onTap(); await flush(); }
  await until(() => s.roundIndex === 2 && s.learn.current, 'the third letter');
  const next = voice.now;
  inReach(s, true).userData.onTap();
  await flush();
  assert.equal(events.at(-1), 'right');
  assert.deepEqual([voice.now === next, next.cut], [true, false], 'her count waits');
  await heard();
  assert.match(voice.now.text, /Jeden!/);
  await heard();
  await until(() => voice.now, 'the question');
  assert.equal(voice.now.text, said(T.cometAsk(s.last)), 'and then the letter is still said');
});

/** Frames for this many seconds, with nothing said to its end. */
async function fly(s, seconds) {
  for (let i = 0; i < seconds * 20; i++) s.update(0.05, i * 0.05);
  await flush();
}
/** The round's praises sent to the voice so far. */
const praises = () => voice.lines.filter((l) => l.text.endsWith(said(T.cometRoundDone())));
/** A rough run behind her: the next one is the gentler run of this level. */
function rough(t, level) {
  dev.setLevel('comet', level);
  recordMission('comet', { scored: 3, clean: 0 });
  t.after(resetProgress);
}

for (const [name, prepare, level] of [['level 1', () => {}, 1], ['a gentler run of level 2', (t) => rough(t, 2), 0]]) {
  test(`Comet, ${name}: a letter caught whole during the praise before it still gets its own praise`, async (t) => {
    prepare(t);
    const s = await toSecondLetter(t, level);
    const first = voice.now;
    for (let i = 0; i < s.L.targets; i++) { inReach(s, true).userData.onTap(); await flush(); }
    for (let i = 0; i < 20; i++) await flush();
    assert.deepEqual([voice.now === first, first.cut, s.comets.length], [true, false, 0], 'the third comets wait while the second praise does');
    await heard();
    await until(() => s.roundIndex === 2 && s.learn.current, 'the third letter');
    assert.equal(praises().length, 2, 'the second praise comes after the first');
    const second = voice.now;
    assert.equal(second, praises()[1]);
    assert.equal(s.comets.length, s.L.total, 'and the third comets come while it is said');
    inReach(s, true).userData.onTap();
    await flush();
    assert.deepEqual([voice.now === second, second.cut], [true, false], 'her count waits for it');
    await heard();
    assert.match(voice.now.text, /Jeden!/);
  });
}

test('a praise kept whole stays kept when the one before it ends', async (t) => {
  const s = open(t, CometMission, 1);
  let end;
  s.keepWhole(new Promise((resolve) => { end = resolve; }));
  s.keepWhole(new Promise(() => {}));
  end();
  await flush();
  s.say(T.oneMore());
  assert.equal(voice.lines.length, 0);
});

for (const [how, lose] of [['its clip hangs', () => {}], ['it ends unheard', () => voice.stop()]]) {
  test(`Comet: a letter that never comes (${how}) leaves her playing after ten seconds, and nothing counts against her`, async (t) => {
    const s = open(t, CometMission, 2, pickFirst);
    s.enter();
    await hearUntil(() => s.last && voice.now?.text === said(T.cometAsk(s.last)), 'the question');
    lose();
    await flush();
    const events = [];
    t.after(learning.subscribe((e) => events.push(e)));
    const up = s.comets.length;
    await fly(s, 8);
    inReach(s, true).userData.onTap();
    await flush();
    assert.deepEqual([events, s.comets.length], [[], up], 'not yet: a tap only bounces');
    await fly(s, 3);
    inReach(s, false).userData.onTap();
    await flush();
    assert.match(voice.now.text, /^Nie/, 'now a tap is answered');
    for (let i = 0; i < s.L.targets; i++) { inReach(s, true).userData.onTap(); await flush(); }
    await until(() => s.roundIndex === 1, 'the next letter');
    assert.deepEqual(events.map((e) => e.scored), [false, false, false]);
    assert.equal(scoreRun(s.answers).scored, 0, 'her level is not judged by it');
  });
}

test('Comet: a praise whose clip hangs gives way, and the next letter is asked and judged', async (t) => {
  const s = await toSecondLetter(t, 2);
  const events = judged(t), praise = voice.now;
  await fly(s, 8);
  assert.equal(voice.now, praise, 'a praise that is merely long is waited for');
  await fly(s, 3);
  assert.equal(voice.now.text, said(T.cometAsk(s.last)));
  await heard();
  inReach(s, false).userData.onTap();
  assert.deepEqual(events, ['wrongChoice']);
});

test('Comet: the ending comes though the last praise never ends', async (t) => {
  const s = open(t, CometMission, 1, (x) => { pickFirst(x); x.rounds = 1; });
  s.enter();
  await hearUntil(() => s.last && voice.now?.text === said(T.cometAsk(s.last)), 'the question');
  await heard();
  for (let i = 0; i < s.L.targets; i++) { inReach(s, true).userData.onTap(); await flush(); }
  await fly(s, 11);
  await until(() => voice.now?.text.startsWith(said(T.cometDone())), 'the ending');
});

test('Comet: put away while the letter is said, it is said again as soon as she is back', async (t) => {
  const s = await toSecondLetter(t, 2);
  await heard();
  await until(() => voice.now, 'the question');
  const lines = voice.lines.length;
  voice.stop(); // (the iPad locked)
  await flush();
  s.resumed(4000);
  assert.deepEqual([voice.lines.length, voice.now?.text], [lines + 1, said(T.cometAsk(s.last))]);
  s.resumed(4000);
  assert.equal(voice.lines.length, lines + 1, 'not over itself');
  await heard();
  const events = judged(t);
  inReach(s, false).userData.onTap();
  assert.deepEqual(events, ['wrongChoice']);
});

test('Comet: the clue that names the letter\'s word tells her the letter too', async (t) => {
  const real = performance.now.bind(performance);
  let skipped = 0;
  t.mock.method(performance, 'now', () => real() + skipped);
  const s = open(t, CometMission, 2, pickFirst);
  s.enter();
  await hearUntil(() => s.last && voice.now?.text === said(T.cometAsk(s.last)), 'the question');
  voice.stop(); // (cut: she has not heard the letter)
  await flush();
  skipped += 60000; // (long enough for every clue: the bubble bounces, then the question again, then the clue)
  await fly(s, 0.1);
  voice.stop(); // (cut too)
  await flush();
  await fly(s, 0.05);
  assert.equal(voice.now.text, said(T.letterLike(s.last)));
  await heard();
  const events = judged(t);
  inReach(s, false).userData.onTap();
  assert.deepEqual(events, ['wrongChoice']);
});

/** Jupiter with stripe rows only, asked and ready for the right pot. */
async function stripes(t, rounds, setup = () => {}) {
  const s = open(t, JupiterMission, 1, (x) => { x.plan = Array(rounds).fill('stripes'); x.rounds = rounds; setup(); });
  s.enter();
  await hearUntil(() => s.phase === 'stripes' && s.learn.current && !voice.now && !s.speaking, 'the row, asked and heard');
  s.tappables.find((o) => o.userData.choice === s.last).userData.onTap();
  await flush();
  const praise = voice.now;
  for (let i = 0; i < 6; i++) await flush();
  assert.deepEqual([voice.now === praise, praise.cut], [true, false], `"${praise.text}" plays on`);
  await heard();
  return s;
}

test('the praise for the last answer is heard whole before the ending speaks', async (t) => {
  await stripes(t, 1);
  await until(() => voice.now, 'the ending');
  assert.equal(voice.now.text, said(T.jupiterSpot()));
});

test('when the session winds down, "one more" comes after the praise', async (t) => {
  const tired = { mission: 'jupiter', latencyMs: 1000, assist: 3, overTap: 1, timeout: 1, replays: 1 };
  await stripes(t, 3, () => { getSession().recentQuestions = Array(5).fill(tired); });
  await until(() => voice.now, 'what comes next');
  assert.equal(voice.now.text, said(T.oneMore()));
});

/** Tap it: something must be heard and something must move, and the line being said plays on. */
function tapped(s, thing) {
  const line = voice.now, before = [globalThis.__sfx.length, globalThis.__hops.length, globalThis.__moves.length, s.scene.children.length];
  thing.userData.onTap(thing);
  assert.ok(globalThis.__sfx.length > before[0], 'a sound');
  assert.ok(globalThis.__hops.length > before[1] || globalThis.__moves.length > before[2] || s.scene.children.length > before[3], 'a movement');
  assert.deepEqual([voice.now === line, line.cut], [true, false], `"${line.text}" plays on`);
}

test('the Lookout ending: every floor sign and the slide answer her, and each story line is said whole', async (t) => {
  const s = open(t, LookoutMission, 1);
  s.build(); s.collect(); optimizeScene(s.scene); s.scene.updateMatrixWorld(true);
  s.outro();
  await until(() => voice.now, 'the first story line');
  const slide = s.tappables.filter((o) => o.userData.slide);
  assert.ok(slide.length >= 5, 'spots all along the slide');
  for (const thing of [...s.signs, slide[0], slide.at(-1)]) tapped(s, thing);
  const sign = s.signs[0], rest = sign.scale.x, from = globalThis.__moves.length;
  tapped(s, sign);
  globalThis.__moves[from](0.5);
  assert.ok(sign.scale.x > rest, 'the sign itself swells');
  await heard();
  await until(() => voice.now, 'the slide line');
  assert.equal(voice.now.text, said(T.slide()));
  for (const thing of [slide[0], s.signs.at(-1)]) tapped(s, thing);
});

test('the Name Train ending: a tap on the engine or a wagon answers her, and the word is said whole', async (t) => {
  const s = open(t, NameMission, 1);
  s.enter();
  await hearUntil(() => {
    const block = s.learn.current && s.blocks.find((b) => b.userData.letter === s.last);
    if (block) block.userData.onTap(block);
    return s.along;
  }, 'the ending');
  const [engine, wagon] = s.train.children;
  const load = s.placed.find((p) => p.idx === 0).block;
  await until(() => voice.now, 'the first syllable');
  const from = voice.lines.length - 1, hops = globalThis.__hops.length;
  tapped(s, wagon);
  assert.ok([wagon, load].every((o) => globalThis.__hops.slice(hops).includes(o)), 'the wagon hops with its letter');
  tapped(s, load);
  tapped(s, engine);
  await hearUntil(() => started(from).some((l) => l.startsWith(said(T.spellWord(s.word)))), 'the word');
  tapped(s, wagon);
  assert.ok(voice.lines.slice(from).every((l) => !l.cut), 'nothing she heard was cut');
});

test('the Name Train answers from the last letter on, while that letter is still being said', async (t) => {
  const s = open(t, NameMission, 1);
  s.enter();
  for (let n = 0; n < s.rounds; n++) {
    await until(() => { if (s.learn.current && s.roundIndex === n) return true; if (voice.now) voice.finish(); return false; }, `letter ${n + 1}`);
    const block = s.blocks.find((b) => b.userData.letter === s.last);
    block.userData.onTap(block);
  }
  await flush();
  const [engine] = s.train.children, last = s.train.children[s.rounds], block = s.placed.at(-1).block;
  const hops = globalThis.__hops.length;
  tapped(s, last);
  assert.ok([last, block].every((o) => globalThis.__hops.slice(hops).includes(o)), 'the last wagon hops with the last letter');
  tapped(s, engine);
});

test('the syllable train answers from the last syllable on, while it is still being said', async (t) => {
  const s = open(t, NameMission, 10);
  s.enter();
  const total = s.order.reduce((n, word) => n + s.L.syllables[word].length, 0);
  const right = () => s.learn.current && s.blocks.find((b) => b.userData.choice === s.last);
  for (let n = 0; n < total; n++) {
    await until(() => { if (right()) return true; if (voice.now) voice.finish(); return false; }, `syllable ${n + 1}`);
    right().userData.onTap(right());
  }
  await flush();
  const [engine, wagon] = s.train.children;
  tapped(s, wagon);
  tapped(s, engine);
});
