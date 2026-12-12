import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Post } from '../../src/fx/post.js';

globalThis.window = { innerWidth: 800, innerHeight: 600, devicePixelRatio: 2 };
const saved = new Map();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: { getItem: key => saved.get(key), setItem: (key, value) => saved.set(key, value) },
});
test.beforeEach(() => saved.clear());

function createPost(preferred) {
  const renderer = {
    setSize() {},
    setPixelRatio(dpr) { this.dpr = dpr; },
    getPixelRatio() { return this.dpr; },
    getRenderTarget() {},
    setRenderTarget() {},
  };
  return new Post(renderer, {}, preferred);
}

function play(post, seconds, fps) {
  for (let frame = 0; frame < seconds * fps; frame++) post.watch(1 / fps, true);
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

test('after high struggles, auto can still drop to low and recover up to medium across reloads', () => {
  let post = createPost();
  play(post, 7, 60);
  assert.equal(post.tier, 'high');
  play(post, 4, 25);
  assert.equal(post.tier, 'medium');
  post = createPost();
  play(post, 4, 25);
  assert.equal(post.tier, 'low');
  post = createPost();
  assert.equal(post.tier, 'low');
  play(post, 14, 60);
  assert.equal(post.tier, 'medium');
});

test('a saved medium ceiling allows a downgrade and preserves scene options through recovery', () => {
  saved.set('pup-patrol-quality-v2', 'medium-locked');
  const post = createPost();
  post.setScene({}, { bloom: () => false });
  play(post, 7, 60);
  assert.equal(post.tier, 'medium');
  play(post, 4, 25);
  assert.equal(post.tier, 'low');
  play(post, 10, 60);
  assert.equal(post.tier, 'medium');
  observeBloom(post, () => assert.fail('bloom ran on a quiet map'));
  post.render(0.016, true);
});

test('forced quality ignores the saved tier and leaves it alone', () => {
  play(createPost(), 4, 25);
  for (const tier of ['high', 'medium', 'low']) {
    const post = createPost(tier);
    play(post, 8, 25);
    assert.equal(post.tier, tier);
    play(post, 14, 60);
    assert.equal(post.tier, tier);
  }
  assert.equal(createPost().tier, 'low');
});

test('a tier change releases the old bloom targets and materials', () => {
  const post = createPost();
  const pending = new Set([post.bloom.renderTargetBright, post.bloom.materialHighPassFilter, post.tiltH.material]);
  for (const resource of pending) resource.addEventListener('dispose', () => pending.delete(resource));
  play(post, 4, 25);
  assert.equal(pending.size, 0);
});
