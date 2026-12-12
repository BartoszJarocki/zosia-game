import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { Box3, Matrix4 } from 'three';

const noop = () => {};
const gradient = () => ({ addColorStop: noop });
globalThis.window = { addEventListener: noop };
globalThis.location = { search: '' };
globalThis.document = {
  getElementById: () => ({ querySelector: () => null }),
  createElement: () => ({ getContext: () => new Proxy({ createRadialGradient: gradient, createLinearGradient: gradient }, { get: (o, k) => o[k] ?? noop }) }),
};
const engine = readFileSync(new URL('../src/engine.js', import.meta.url), 'utf8');
registerHooks({ load(url, context, next) {
  let source;
  if (url.endsWith('?raw')) source = `export default ${JSON.stringify(readFileSync(new URL(url), 'utf8'))};`;
  if (url.endsWith('/src/engine.js')) source = `import * as THREE from 'three';
    ${engine.slice(engine.indexOf('export class Stage'), engine.indexOf('export const getStage'))}
    ${engine.slice(engine.indexOf('export function frameCamera'), engine.indexOf('function resize()'))}
    export const camera = new THREE.PerspectiveCamera(42);
    export const frame = s => { current = s; frameCamera(); camera.updateMatrixWorld(); };
    export const post = {}, ease = {}, hop = () => {}, shakeNo = () => {}, addSkyAndLights = () => {};
    export const wait = async () => {};
    export const animate = async (ms, fn) => { fn(0.5); await new Promise(setImmediate); fn(1); };`;
  if (url.endsWith('/src/audio.js')) source = `export const say = async () => {}, hush = () => {}, soundsStarted = () => 0, sfx = new Proxy({}, { get: () => () => {} });`;
  return source ? { format: 'module', source, shortCircuit: true } : next(url, context);
} });

const { camera, frame } = await import('../src/engine.js');
const { CONFIG } = await import('../src/config.js');
const { LEVELS } = await import('../src/levels/data.js');
const { NameMission } = await import('../src/scenes/name.js');
const tall = 820 / 1180, wide = 1 / tall;
const tick = () => new Promise(setImmediate);

function bounds(s, aspect) {
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  s.update(0, 0);
  frame(s);
  const projection = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  const bubbleBottom = aspect > 1 ? 237 / 820 : 258 / 1180;
  const objects = [...s.blocks];
  for (const p of s.placed ?? []) if (!p.mine) objects.push(p.block);
  if (s.card) objects.push(s.card);
  return objects.map((block) => {
    const b = new Box3().setFromObject(block).applyMatrix4(projection);
    assert.ok(b.min.x >= -1 && b.max.x <= 1 && b.min.y >= -1 && b.max.y < 1 - 2 * bubbleBottom, `${s.word} at ${aspect}: ${JSON.stringify(b)}`);
    return b;
  });
}

for (const [level, word] of [[4, 'ZOSIA'], [5, 'MAMA'], [6, 'BERNADKA'], [8, 'BERNADKA']]) {
  for (const start of [tall, wide]) test(`${word} L${level} keeps blocks and wagons on a turn from ${start < 1 ? 'portrait' : 'landscape'}`, async () => {
    camera.aspect = start;
    CONFIG.level = level;
    LEVELS.name[level - 1].words = [word];
    const s = NameMission({});
    s.meadow = noop;
    s.build();
    await tick();
    await tick();
    for (let r = 0; r < s.rounds; r++) {
      const round = s.round(r);
      const original = bounds(s, start);
      const placed = s.placed.map((p) => p.idx);
      bounds(s, 1 / start);
      assert.deepEqual(s.placed.map((p) => p.idx), placed);
      assert.deepEqual(bounds(s, start), original);
      const block = s.blocks.find((b) => b.userData.letter === s.last);
      block.userData.onTap(block);
      await tick();
      bounds(s, 1 / start);
      await tick();
      bounds(s, 1 / start);
      await round;
    }
    const loaded = s.placed.toSorted((a, b) => a.idx - b.idx).map((p) => [p.idx, p.letter]);
    assert.deepEqual(loaded, [...word].map((c, i) => [i, c]));
  });
}

test('the syllable example card clears the expanded word bubble after a turn', async () => {
  camera.aspect = tall;
  CONFIG.level = 12;
  const s = NameMission({});
  s.meadow = noop;
  s.build();
  s.round(0);
  await tick();
  await tick();
  s.card.userData.onTap(s.card);
  bounds(s, wide);
  bounds(s, tall);
});
