import test from 'node:test';
import assert from 'node:assert/strict';
import { voice, flush, until, heard, said, started, forget } from './voice-harness.js';

// The long parts go on while she plays: the next thing comes while she is praised, and the two long endings answer
// her taps without cutting what is said (docs/cosmos-plan/PLAN.md, `pace`).

const { CONFIG } = await import('../src/config.js');
const { T } = await import('../src/lang/pl.js');
const { startSession } = await import('../src/session/session.js');
const { optimizeScene } = await import('../src/fx/optimize.js');
const { SaturnMission } = await import('../src/scenes/saturn.js');
const { CometMission } = await import('../src/scenes/comet.js');
const { LookoutMission } = await import('../src/scenes/lookout.js');
const { NameMission } = await import('../src/scenes/name.js');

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
