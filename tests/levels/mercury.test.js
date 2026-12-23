import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { craterCells, craterMax, craterChoices, nearFromLevel } from '../../src/levels/mercury.js';
import { parseGame } from '../../src/levels/parse.js';

const md = readFileSync(new URL('../../GAME.md', import.meta.url), 'utf8');

test('Mercury level rows parse to the specified literal settings', () => {
  const { levels, errors } = parseGame(md, { childName: 'Zosia' });
  assert.deepEqual(errors, []);
  assert.deepEqual(levels.mercury, [
    { craters: [1, 3], show: 'stay', labels: 'both', choices: 3, rounds: 3 },
    { craters: [1, 4], show: 'stay', labels: 'both', choices: 3, rounds: 3 },
    { craters: [1, 4], show: 'flash', labels: 'both', choices: 3, rounds: 3 },
    { craters: [2, 5], show: 'flash', labels: 'numeral', choices: 3, rounds: 3 },
    { craters: [3, 6], show: 'flash', labels: 'numeral', choices: 4, rounds: 3 },
    { craters: [4, 6], show: 'flash', labels: 'numeral', choices: 4, rounds: 4 },
  ]);
});

test('craters are laid out like the dots on a die', () => {
  assert.deepEqual(craterCells(1), [4]);
  assert.deepEqual(craterCells(2), [0, 8]);
  assert.deepEqual(craterCells(3), [0, 4, 8]);
  assert.deepEqual(craterCells(4), [0, 2, 6, 8]);
  assert.deepEqual(craterCells(5), [0, 2, 4, 6, 8]);
  assert.deepEqual(craterCells(6), [0, 2, 3, 5, 6, 8]);
});

test('crater choices stay within six and use the neighbours from level 2', () => {
  assert.equal(craterMax([1, 3], 1), 3);
  assert.equal(craterMax([1, 3], 3), 4);
  assert.equal(craterMax([1, 4], 4), 5);
  assert.equal(craterMax([2, 5], 5), 6);
  assert.equal(craterMax([3, 6], 6), 6);
  assert.deepEqual([...craterChoices(3, [1, 4], 3, true)].sort((a, b) => a - b), [2, 3, 4]);
  assert.equal(nearFromLevel(1), false);
  assert.equal(nearFromLevel(2), true);
  assert.equal(nearFromLevel(5), true);
});

test('crater choices always include the answer and the requested number of tiles', () => {
  const choices = craterChoices(1, [1, 3], 3, false);
  assert.equal(choices.length, 3);
  assert.ok(choices.includes(1));
  assert.ok(choices.every((n) => n >= 1 && n <= 6));
});
