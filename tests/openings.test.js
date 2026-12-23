import test from 'node:test';
import assert from 'node:assert/strict';
import { voice, flush, until, heard, said, started, forget } from './voice-harness.js';

// A place opens once a sitting. A repeat visit goes to the question (docs/cosmos-plan/PLAN.md, `pace`).

const { CONFIG } = await import('../src/config.js');
const { T } = await import('../src/lang/pl.js');
// (the save she comes back to when the app is opened again: she has heard one reef fact)
localStorage.setItem('pup-patrol-progress', JSON.stringify({ v: 1, missions: {}, facts: { reef: 1 } }));
const { startSession } = await import('../src/session/session.js');
const { MercuryMission } = await import('../src/scenes/mercury.js');
const { MoonMission } = await import('../src/scenes/moon.js');
const { MarsMission } = await import('../src/scenes/mars.js');
const { SaturnMission } = await import('../src/scenes/saturn.js');
const { JupiterMission } = await import('../src/scenes/jupiter.js');
const { PlutoMission } = await import('../src/scenes/pluto.js');
const { ReefMission } = await import('../src/scenes/reef.js');
const { ConesMission } = await import('../src/scenes/cones.js');
const { StonesMission } = await import('../src/scenes/stones.js');
const { NameMission } = await import('../src/scenes/name.js');

/** Go to a place. A rocket stays in the air until land() is called. */
async function visit(t, Scene, level) {
  CONFIG.level = level;
  forget();
  const game = { home() {}, startMission() {} };
  const s = Scene.prototype?.build ? new Scene(game) : Scene(game);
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

for (const [name, Scene] of [['Mercury', MercuryMission], ['the Moon', MoonMission], ['Mars', MarsMission], ['Saturn', SaturnMission], ['Jupiter', JupiterMission], ['Pluto', PlutoMission]]) {
  test(`${name}: on a repeat visit she is asked while the rocket is still landing`, async (t) => {
    startSession();
    const first = await visit(t, Scene, 1);
    first.land();
    await playUntil(first.s, 'the question', () => first.s.learn.current);
    first.s.leaveTo(() => {});

    const again = await visit(t, Scene, 1); // (this rocket never lands)
    await playUntil(again.s, 'the question', () => again.s.learn.current);
  });
}

test('Jupiter: Chase is at his window when he asks, also while the rocket is still landing', async (t) => {
  startSession();
  const first = await visit(t, JupiterMission, 1);
  first.land();
  await playUntil(first.s, 'the question', () => first.s.learn.current);
  first.s.leaveTo(() => {});

  CONFIG.level = 1;
  const s = new JupiterMission({ home() {}, startMission() {} });
  t.after(() => { s.alive = false; s.exit(); voice.stop(); });
  s.enter();
  s.landed = new Promise(() => {});
  await null;
  s.chase.visible = false; // (as it is until the rocket is down)
  await until(() => voice.now, 'the question');
  assert.equal(s.chase.visible, true);
});

test('the reef facts take turns, also after the app is opened again, and a fact cut off is told again', async (t) => {
  const told = async (hear = true) => {
    const { s } = await visit(t, ReefMission, 1);
    await until(() => voice.now, 'the hello');
    const line = voice.now.text;
    if (hear) await heard();
    s.leaveTo(() => {});
    await flush();
    return line;
  };
  const fact = (i) => said(T.reefStart(i));
  startSession();
  assert.equal(await told(false), fact(1), 'the second: she heard the first before the app was closed');
  assert.equal(await told(), fact(1), 'it was cut off, so it comes again');
  startSession();
  assert.equal(await told(), fact(2));
  startSession();
  assert.equal(await told(), fact(3), 'and round again');
  assert.equal(fact(3), fact(0));
  const reopened = await import('../src/progress.js?reopened'); // (a new start of the app reads the save)
  assert.equal(reopened.factsHeard('reef'), 4, 'the last fact she heard is saved');
});

test('each new kind of river is explained, also after another kind has been', async (t) => {
  startSession();
  const asked = async (level) => {
    const { s } = await visit(t, StonesMission, level);
    await until(() => voice.now, 'the question');
    const line = voice.now.text;
    await heard();
    s.leaveTo(() => {});
    return line;
  };
  assert.equal(await asked(1), said(T.riverFirst()));
  assert.equal(await asked(5), said(T.riverFirstNext()), 'what comes next');
  assert.equal(await asked(4), said(T.riverMissing()), 'one is missing');
  assert.equal(await asked(5), said(T.riverAgain()), 'told once');
});

/** Where the story and the first question are one line: a right tap during the question cuts the line. */
for (const [name, Scene, level, story, right] of [
  ['Cone Road', ConesMission, 1, T.conesGoal(), (s) => s.tappables.find((o) => o.userData.num === s.last)],
  ["Name Train's \"whose\"", NameMission, 3, T.trainsCame(), (s) => s.trains.find((o) => o.userData.word === s.last)],
]) {
  test(`${name}: the story counts as heard once its words are said, though she answers during the question`, async (t) => {
    startSession();
    const tells = async (words) => {
      const { s } = await visit(t, Scene, level);
      await until(() => voice.now, 'the question');
      const line = voice.now, told = line.text.startsWith(said(story));
      line.heard = words; // (so many of the line's parts have been said)
      right(s).userData.onTap(right(s));
      await flush();
      assert.equal(line.cut, true, 'her tap cuts the line');
      s.leaveTo(() => {});
      return told;
    };
    assert.equal(await tells(0), true);
    assert.equal(await tells(story.length), true, 'cut before the story was said: told again');
    assert.equal(await tells(0), false, 'the story was said: not again');
  });
}
