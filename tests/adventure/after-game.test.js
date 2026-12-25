import test from 'node:test';
import assert from 'node:assert/strict';
import { STIRS, pickMoment, momentDue } from '../../src/adventure/after-game.js';
import { ISLAND_FACTS } from '../../src/lang/pl.js';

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
