import test from 'node:test';
import assert from 'node:assert/strict';
import { glyphTexture, releaseTextures, labelTexture, discTexture, furTexture, keep } from '../src/textures.js';

function canvas() {
  const image = { corner: null };
  const ctx = new Proxy({
    fillRect(x, y, w, h) {
      if (!x && !y && w === image.width && h === image.height) image.corner = this.fillStyle;
    },
    createLinearGradient: () => ({ addColorStop() {} }),
  }, { get: (obj, key) => obj[key] ?? (() => {}) });
  image.getContext = () => ctx;
  return image;
}

globalThis.document = { createElement: canvas };

for (const first of [true, false]) {
  const text = first ? 'Z' : '5';
  test('solid toys and round labels keep separate corners for ' + text, () => {
    const face = solid => glyphTexture(text, { solid, border: '#fff2db' });
    face(first);
    const block = face(true);
    const label = face(false);
    assert.equal(block.image.corner, '#fff2db');
    assert.equal(label.image.corner, null);
    assert.equal(face(true), block);
    assert.equal(glyphTexture(text, { border: '#fff2db' }), label);
  });
}

test('dropping a scene frees every face not kept, also one no longer on a mesh, and paints it anew next time', () => {
  const block = keep(glyphTexture('A', { solid: true })), fur = furTexture('#cf8a45');
  const faces = [glyphTexture('B', { solid: true }), labelTexture('A'), discTexture('1', '#ef4444')];
  const released = [];
  for (const tex of [block, fur, ...faces]) tex.addEventListener('dispose', () => released.push(tex));
  releaseTextures();
  assert.deepEqual(new Set(released), new Set(faces));
  assert.equal(glyphTexture('A', { solid: true }), block);
  assert.equal(furTexture('#cf8a45'), fur);
  assert.notEqual(glyphTexture('B', { solid: true }), faces[0], 'painted anew');
});
