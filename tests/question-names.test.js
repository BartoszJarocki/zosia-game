import { test } from 'node:test';
import assert from 'node:assert/strict';
import { numberQuestions } from '../tools/playtest/question-names.mjs';
import { QuestionTracker } from '../src/learning/question.js';

const ask = (tracker) => tracker.open({ mission: 'telescope', skill: 'space', item: 'mars', level: 3, round: 1 });
function player() {
  let t = 1000;
  const page = {}, tracker = new QuestionTracker({ emit: (e) => e }, { now: () => t });
  numberQuestions(page);
  return { page, tracker, wait: (ms) => (t += ms) };
}

test('the player keeps one name for a question whose clock starts again after a fact', () => {
  const { page, tracker, wait } = player();
  ask(tracker);
  const before = page.__qid(tracker.current);
  wait(5000);
  tracker.promptStarted();
  assert.equal(page.__qid(tracker.current), before);
});

test('the player gives the next question another name, and can still read the closed one', () => {
  const { page, tracker, wait } = player();
  ask(tracker);
  const first = page.__qid(tracker.current);
  wait(5000);
  tracker.promptStarted();
  tracker.correct();
  ask(tracker); // (the same item, at the same moment on the clock)
  assert.notEqual(page.__qid(tracker.current), first);
  assert.equal(page.__asked[first].openedAt, 6000);
});
