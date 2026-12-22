import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Post } from '../../src/fx/post.js';

globalThis.window = { innerWidth: 800, innerHeight: 600, devicePixelRatio: 2 };
const saved = new Map();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: { getItem: key => saved.get(key), setItem: (key, value) => saved.set(key, value) },
});
process.env.TZ = 'Pacific/Auckland'; // (far from UTC: only the local date says these days apart)

/** Noon, or another local time, n days after the first. */
const at = (n, hour = 12, minute = 0) => new Date(2026, 11, 22 + n, hour, minute).getTime();

test.beforeEach((t) => {
  t.mock.timers.enable({ apis: ['Date'], now: at(0) });
  saved.clear();
  Object.assign(window, { innerWidth: 800, innerHeight: 600, devicePixelRatio: 2 });
});

/** A renderer that draws nothing and remembers what was drawn where. */
function createPost(preferred) {
  let target = null;
  const renderer = {
    draws: [],
    setSize() { this.draws.push({ cleared: true }); }, // (a resized canvas is blank until it is drawn on again)
    setPixelRatio(dpr) { this.dpr = dpr; },
    getPixelRatio() { return this.dpr; },
    getRenderTarget() { return target; },
    setRenderTarget(t) { target = t; },
    render(scene) { this.draws.push({ scene, target }); },
    clear() {},
    getClearColor() {},
    getClearAlpha() { return 1; },
    setClearColor() {},
    outputColorSpace: 'srgb',
    toneMapping: 0,
  };
  return new Post(renderer, {}, preferred);
}

function play(post, seconds, fps) {
  for (let frame = 0; frame < seconds * fps; frame++) post.watch(1 / fps, true);
}

const SLOW = 25, FAST = 60;

/** Frames at this rate until the tier changes, or for half a minute if it holds. */
function until(post, fps) {
  const from = post.tier;
  for (let frame = 0; frame < 30 * fps && post.tier === from; frame++) post.watch(1 / fps, true);
  return post.tier;
}

/** What the device draws after each spell, each in a new visit: the tier is what was stored. */
const visits = (...rates) => rates.map((fps) => until(createPost(), fps));

/** What she sees on day n: the tier the game opens with, then the tier after each spell. */
function onDay(t, n, ...rates) {
  t.mock.timers.setTime(at(n));
  return [createPost().tier, ...visits(...rates)];
}

function frameOf(post) {
  post.renderer.draws.length = 0;
  post.render(0.016, true);
  return { draws: post.renderer.draws, smoothed: post.renderer.draws.filter((d) => d.target?.samples > 0) };
}

function observeBloom(post, onBloom) {
  for (const pass of post.composer.passes) pass.render = () => {};
  post.bloom.render = onBloom;
}

test('bloom follows the active scene every frame and defaults back to on at the next scene', () => {
  const post = createPost();
  let active = false, glows = 0;
  post.setScene({}, { bloom: () => active });
  observeBloom(post, () => glows++);
  post.render(0.016, true);
  assert.equal(glows, 0);
  active = true;
  post.render(0.016, true);
  assert.equal(glows, 1);
  active = false;
  post.render(0.016, true);
  assert.equal(glows, 1);
  post.setScene({});
  post.render(0.016, true);
  assert.equal(glows, 2);
});

test('only the scene is drawn with samples, at the size of the screen, also after a rotation', () => {
  for (const [tier, ratio] of [['high', 2], ['medium', 1.5]]) {
    const post = createPost(tier), scene = {};
    post.setScene(scene);
    for (const [width, height] of [[800, 600], [600, 800]]) {
      Object.assign(window, { innerWidth: width, innerHeight: height });
      post.resize();
      const { smoothed } = frameOf(post);
      assert.deepEqual(smoothed.map((d) => d.scene), [scene]);
      assert.deepEqual([smoothed[0].target.width, smoothed[0].target.height], [width * ratio, height * ratio]);
    }
  }
});

test('a tier change frees the samples of the scene', () => {
  const post = createPost();
  post.setScene({});
  const [{ target }] = frameOf(post).smoothed;
  let freed = false;
  target.addEventListener('dispose', () => { freed = true; });
  until(post, SLOW);
  assert.ok(freed);
});

test('the frame in which the tier changes still ends with the scene on the screen', () => {
  const post = createPost(), scene = {};
  post.setScene(scene);
  for (const [fps, tier] of [[SLOW, 'sharp'], [FAST, 'medium']]) {
    const from = post.tier;
    for (let frame = 0; frame < 30 * fps && post.tier === from; frame++) {
      post.renderer.draws.length = 0;
      post.render(1 / fps, true);
    }
    assert.equal(post.tier, tier);
    const { draws } = post.renderer, after = draws.slice(draws.findLastIndex((d) => d.cleared) + 1);
    assert.notEqual(after.length, draws.length, 'the canvas was resized in this frame');
    assert.ok(after.some((d) => d.scene === scene), `${tier}: the scene`);
    assert.ok(after.some((d) => d.target === null), `${tier}: the screen`);
  }
});

test('sharp draws the scene straight to the screen, at up to pixel ratio 2', () => {
  for (const [device, ratio] of [[1, 1], [2, 2], [3, 2]]) {
    window.devicePixelRatio = device;
    const post = createPost('sharp'), scene = {};
    post.setScene(scene);
    assert.deepEqual(frameOf(post).draws, [{ scene, target: null }]);
    assert.equal(post.renderer.getPixelRatio(), ratio);
  }
});

test('slow frames take a device from medium to sharp to low; fast frames bring it back to sharp, once', () => {
  assert.deepEqual(visits(SLOW, SLOW, FAST, FAST, SLOW, FAST), ['sharp', 'low', 'sharp', 'sharp', 'low', 'low']);
});

test('a drop from medium can be undone once', () => {
  assert.deepEqual(visits(SLOW, FAST, SLOW, FAST), ['sharp', 'medium', 'sharp', 'sharp']);
});

test('a drop from sharp can be undone once, also on a device that tried medium again', () => {
  assert.deepEqual(visits(SLOW, FAST, SLOW, SLOW, FAST, SLOW, FAST), ['sharp', 'medium', 'sharp', 'low', 'sharp', 'low', 'low']);
});

test('a device that struggled at high never climbs back to it', () => {
  assert.deepEqual(visits(FAST, SLOW, FAST, SLOW, FAST), ['high', 'medium', 'medium', 'sharp', 'sharp']);
});

for (const stored of ['low', 'low-locked']) {
  test(`a device stored as ${stored} by an earlier version climbs to sharp once, and never to medium`, () => {
    saved.set('pup-patrol-quality-v2', stored);
    assert.equal(createPost().tier, 'low');
    assert.deepEqual(visits(FAST, FAST, SLOW, FAST), ['sharp', 'sharp', 'low', 'low']);
  });
}

test('after an evening that looked slow, the picture comes back one step a day, up to medium', (t) => {
  assert.deepEqual(onDay(t, 0, SLOW, SLOW, FAST, SLOW, FAST), ['medium', 'sharp', 'low', 'sharp', 'low', 'low']);
  assert.deepEqual(onDay(t, 1, FAST, FAST), ['low', 'sharp', 'sharp']);
  assert.deepEqual(onDay(t, 2, FAST, FAST), ['sharp', 'medium', 'medium']);
  assert.deepEqual(onDay(t, 3, FAST), ['medium', 'medium']);
});

test('a device too slow for sharp tries it once a day and goes back', (t) => {
  onDay(t, 0, SLOW, SLOW, FAST, SLOW);
  for (const n of [1, 2, 9]) assert.deepEqual(onDay(t, n, FAST, SLOW, FAST), ['low', 'sharp', 'low', 'low']);
});

test('a device too slow for medium tries it once a day and goes back to sharp', (t) => {
  assert.deepEqual(onDay(t, 0, SLOW, FAST, SLOW, FAST), ['medium', 'sharp', 'medium', 'sharp', 'sharp']);
  for (const n of [1, 2, 9]) assert.deepEqual(onDay(t, n, FAST, SLOW, FAST), ['sharp', 'medium', 'sharp', 'sharp']);
});

test('a device that struggled at high is never offered it again, on any day', (t) => {
  onDay(t, 0, FAST, SLOW, SLOW, SLOW, FAST, SLOW);
  const seen = [1, 2, 3, 4].flatMap((n) => onDay(t, n, FAST, FAST, FAST));
  assert.deepEqual(seen.slice(-4), ['medium', 'medium', 'medium', 'medium']);
  assert.ok(!seen.includes('high'));
});

test('the new try waits for the local date to change, and for fast frames', (t) => {
  t.mock.timers.setTime(at(0, 0, 30));
  visits(SLOW, SLOW, FAST, SLOW);
  t.mock.timers.setTime(at(0, 23, 30));
  assert.deepEqual(visits(FAST), ['low']);
  t.mock.timers.setTime(at(1, 0, 30));
  assert.equal(createPost().tier, 'low'); // (opened and put away again: the try is still there)
  assert.deepEqual(visits(FAST), ['sharp']);
});

test('a drop after midnight gets no second try on the date it happened', (t) => {
  visits(SLOW, SLOW, FAST);
  const post = createPost();
  t.mock.timers.setTime(at(1, 0, 10));
  assert.equal(until(post, SLOW), 'low');
  assert.deepEqual(visits(FAST), ['low']);
});

test('a stored tier with no day beside it gets no new try until the date changes', (t) => {
  saved.set('pup-patrol-quality-v2', 'low-final');
  assert.deepEqual(visits(FAST), ['low']);
  assert.deepEqual(onDay(t, 1, FAST), ['low', 'sharp']);
});

for (const [name, broken] of [['read', 'getItem'], ['written', 'setItem']]) {
  test(`when the day cannot be ${name} there is no new try`, (t) => {
    onDay(t, 0, SLOW, SLOW, FAST, SLOW);
    const real = localStorage[broken];
    t.mock.method(localStorage, broken, (key, ...rest) => {
      if (key === 'pup-patrol-quality-day') throw new Error('storage');
      return real(key, ...rest);
    });
    assert.deepEqual(onDay(t, 1, FAST), ['low', 'low']);
  });
}

test('scene options survive a drop to sharp and the climb back', () => {
  const post = createPost();
  post.setScene({}, { bloom: () => false });
  assert.equal(until(post, SLOW), 'sharp');
  assert.equal(until(post, FAST), 'medium');
  observeBloom(post, () => assert.fail('bloom ran on a quiet map'));
  post.render(0.016, true);
});

test('forced quality ignores the saved tier and leaves it alone', () => {
  play(createPost(), 4, 25);
  for (const tier of ['high', 'medium', 'sharp', 'low']) {
    const post = createPost(tier);
    play(post, 8, 25);
    assert.equal(post.tier, tier);
    play(post, 14, 60);
    assert.equal(post.tier, tier);
  }
  assert.equal(createPost().tier, 'sharp');
});

test('a tier change releases the old bloom targets and materials', () => {
  const post = createPost();
  const pending = new Set([post.bloom.renderTargetBright, post.bloom.materialHighPassFilter, post.tiltH.material]);
  for (const resource of pending) resource.addEventListener('dispose', () => pending.delete(resource));
  play(post, 4, 25);
  assert.equal(pending.size, 0);
});
