import test from 'node:test';
import assert from 'node:assert/strict';
import { voice, flush, until, heard, said, started, forget } from './voice-harness.js';

// A place opens once a sitting. A repeat visit goes to the question (docs/cosmos-plan/PLAN.md, `pace`).

const { CONFIG } = await import('../src/config.js');
const { T } = await import('../src/lang/pl.js');
const { startSession } = await import('../src/session/session.js');
const { MercuryMission } = await import('../src/scenes/mercury.js');
const { ConesMission } = await import('../src/scenes/cones.js');

/** Go to a place. A rocket stays in the air until land() is called. */
async function visit(t, Scene, level) {
  CONFIG.level = level;
  forget();
  const s = new Scene({ home() {}, startMission() {} });
  s.enter();
  let land = () => {};
  if (s.landed) s.landed = new Promise((resolve) => { land = resolve; });
  t.after(() => { s.alive = false; s.exit(); voice.stop(); });
  await flush();
  return { s, land };
}
/** Hear everything out until a number tile or a cone can be tapped. */
async function playUntil(s, what, predicate) {
  await until(() => { if (predicate()) return true; if (voice.now) voice.finish(); return false; }, what);
}
const tiles = (s) => s.phase === 'choosing';
const hello = said(T.mercuryStart());

test('a first visit hears the whole opening once the rocket has landed; a repeat goes to the question while it is still in the air', async (t) => {
  startSession();
  const first = await visit(t, MercuryMission, 1);
  assert.deepEqual(started(), [], 'nothing is said while the rocket is in the air');
  first.land();
  await flush();
  assert.deepEqual(started(), [hello]);
  await playUntil(first.s, 'the tiles', () => tiles(first.s));
  first.s.leaveTo(() => {});

  const again = await visit(t, MercuryMission, 1);
  await until(() => tiles(again.s), 'the tiles, with the rocket still in the air');
  assert.ok(!started().includes(hello), 'the opening is not told twice');
  assert.ok(started().includes(said(T.mercuryStayAsk())), 'she is asked');
});

test('a new sitting, after fifteen minutes away, hears the opening again', async (t) => {
  startSession();
  const first = await visit(t, MercuryMission, 1);
  first.land();
  await playUntil(first.s, 'the tiles', () => tiles(first.s));
  first.s.leaveTo(() => {});

  const now = Date.now;
  t.mock.method(Date, 'now', () => now() + 16 * 60 * 1000);
  const later = await visit(t, MercuryMission, 1);
  later.land();
  await flush();
  assert.deepEqual(started(), [hello]);
});

test('an opening she left in the middle of is told again', async (t) => {
  startSession();
  const first = await visit(t, MercuryMission, 1);
  first.land();
  await flush();
  assert.deepEqual(started(), [hello]);
  first.s.leaveTo(() => {}); // (home, while it is being said)
  await flush();

  const again = await visit(t, MercuryMission, 1);
  again.land();
  await flush();
  assert.deepEqual(started(), [hello]);
});

test('an opening cut off under her (the iPad locked, the app put away) is told again', async (t) => {
  startSession();
  const first = await visit(t, MercuryMission, 1);
  first.land();
  await flush();
  assert.deepEqual(started(), [hello]);
  voice.stop(); // (what audio.js does when the page is hidden)
  await playUntil(first.s, 'the tiles', () => tiles(first.s));
  first.s.leaveTo(() => {});

  const again = await visit(t, MercuryMission, 1);
  again.land();
  await flush();
  assert.deepEqual(started(), [hello]);
});

test('an opening that is part of the first question counts once heard, and a new kind of question is still explained', async (t) => {
  startSession();
  const asked = async (level) => {
    const { s } = await visit(t, ConesMission, level);
    await until(() => voice.now, 'the question');
    const line = voice.now.text;
    await heard();
    s.leaveTo(() => {});
    return { line, target: s.last };
  };
  const goal = said(T.conesGoal());
  const first = await asked(1);
  assert.equal(first.line, said([...T.conesGoal(), ...T.conesFirst(first.target)]));
  const second = await asked(1);
  assert.equal(second.line, said(T.conesMore(second.target)), 'a repeat: just the question');
  const dots = await asked(5); // (count the dots and find the number: she has not been told how)
  assert.equal(dots.line, said([...T.conesGoal(), ...T.conesDots(true)]));
  assert.ok((await asked(5)).line.indexOf(goal) < 0, 'told once');
});
