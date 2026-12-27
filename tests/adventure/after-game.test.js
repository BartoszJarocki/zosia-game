import test from 'node:test';
import assert from 'node:assert/strict';
import { ASKS, STIRS, pickMoment, pickQuestion, momentDue } from '../../src/adventure/after-game.js';
import { ISLAND_FACTS, ISLAND_QUESTIONS } from '../../src/lang/pl.js';

test('everything that can stir has something to tell', () => {
  assert.deepEqual([...STIRS].sort(), Object.keys(ISLAND_FACTS).sort());
});

test('what she has not asked about yet stirs first, the nearest first', () => {
  assert.equal(pickMoment(), 'cloud');
  assert.equal(pickMoment({ told: { cloud: 1 } }), 'butterfly');
  assert.equal(pickMoment({ told: { cloud: 2, butterfly: 1, bird: 1, windmill: 1, tree: 1, house: 1, lighthouse: 1 } }), 'boat');
});

test('eight games in one sitting show eight different things', () => {
  const seen = [];
  for (let i = 0; i < 8; i++) seen.push(pickMoment({ seen }));
  assert.deepEqual([...seen].sort(), [...STIRS].sort());
  for (let i = 0; i < 20; i++) { const next = pickMoment({ seen }); assert.notEqual(next, seen.at(-1)); seen.push(next); }
});

test('only what she can see', () => {
  assert.equal(pickMoment({ onScreen: ['tree', 'boat'] }), 'tree');
  assert.equal(pickMoment({ onScreen: [] }), null);
});

test('a rescued kitten comes over once a session, not first', () => {
  assert.notEqual(pickMoment({ kittens: 0, seen: ['cloud'] }), 'kitten');
  assert.notEqual(pickMoment({ kittens: 2 }), 'kitten');
  const seen = [];
  for (let i = 0; i < 9; i++) seen.push(pickMoment({ kittens: 2, seen }));
  assert.equal(seen[1], 'kitten');
  assert.equal(seen.filter((k) => k === 'kitten').length, 1);
});

test('due after each newly finished game, not after the finale', () => {
  assert.equal(momentDue({ completed: 1, shownUpTo: 0 }), true);
  assert.equal(momentDue({ completed: 1, shownUpTo: 1 }), false, 'once per game');
  assert.equal(momentDue({ completed: 0, shownUpTo: 0 }), false, 'start of the session: the greeting');
  assert.equal(momentDue({ completed: 3, shownUpTo: 2, finaleJustDone: true }), false);
});

const HEARD = Object.fromEntries(STIRS.map((kind) => [kind, 4]));

test('a riddle has a line, and a fact that answers it', () => {
  assert.deepEqual(Object.keys(ISLAND_QUESTIONS).sort(), Object.keys(ASKS).sort());
  const answers = { windmill: /miele ziarno/, butterfly: /był kiedyś gąsienicą/, bird: /buduje gniazdo/, cloud: /pada deszcz/, lighthouse: /świeci w nocy/, tree: /rośnie jabłko/ };
  for (const [kind, i] of Object.entries(ASKS)) { assert.match(ISLAND_FACTS[kind][i], answers[kind]); assert.match(ISLAND_QUESTIONS[kind], /^[A-ZŚ].*\?$/); }
});

test('Chase asks only about what she has heard and can see', () => {
  assert.equal(pickQuestion({ told: {} }), null);
  assert.equal(pickQuestion({ told: { windmill: 1 } }), null, 'she has heard about the wind, not about the flour');
  assert.equal(pickQuestion({ told: { windmill: 2 } }), 'windmill');
  assert.equal(pickQuestion({ told: { bird: 1 } }), 'bird');
  assert.equal(pickQuestion({ told: { bird: 1 }, onScreen: ['cloud', 'tree'] }), null);
  assert.equal(pickQuestion({ told: { bird: 1 }, onScreen: ['bird'] }), null, 'nothing to choose from');
  assert.equal(pickQuestion({ told: { house: 4, boat: 4 } }), null);
  for (const [season, asks] of [['spring', null], ['summer', 'tree'], ['autumn', 'tree'], ['winter', null]]) assert.equal(pickQuestion({ told: { tree: 3 }, season }), asks, `${season}: only while apples hang on it`);
  assert.equal(pickQuestion({ told: HEARD, answered: { cloud: { solved: 2 }, butterfly: { solved: 1 } } }), 'bird', 'the one she has answered least');
});

test('a riddle is never the first thing of a session, never two running, and never the same one twice', () => {
  for (const kittens of [0, 2]) {
    const seen = [];
    for (let i = 0; i < 16; i++) seen.push(pickMoment({ told: HEARD, seen, kittens }));
    const asks = seen.filter((s) => s?.startsWith('ask:'));
    assert.ok(!seen[0].startsWith('ask:'));
    assert.ok(seen.every((s, i) => !s.startsWith('ask:') || !seen[i + 1]?.startsWith('ask:')));
    assert.equal(asks.length, 6);
    assert.equal(new Set(asks).size, 6);
    assert.equal(seen.filter((s) => s === 'kitten').length, kittens ? 1 : 0);
    asks.forEach((a) => assert.notEqual(seen[seen.indexOf(a) + 1], a.slice(4), 'what was just asked about does not stir next'));
  }
});
