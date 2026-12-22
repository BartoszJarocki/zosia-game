import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';

// What moving from place to place keeps on the GPU, with the real engine on a renderer that draws nothing.

const noop = () => {};
const element = () => ({ classList: { add: noop, remove: noop, toggle: noop }, appendChild: noop, append: noop });
globalThis.window = { addEventListener: noop, removeEventListener: noop, innerWidth: 1180, innerHeight: 820 };
globalThis.innerWidth = 1180;
globalThis.innerHeight = 820;
globalThis.location = { search: '' };
globalThis.document = {
  addEventListener: noop, removeEventListener: noop, hidden: false, getElementById: element,
  createElement() {
    const canvas = { width: 0, height: 0 };
    const ctx = new Proxy({ canvas, createRadialGradient: () => ({ addColorStop: noop }), createLinearGradient: () => ({ addColorStop: noop }), measureText: () => ({ width: 30 }) },
      { get: (o, k) => k in o ? o[k] : noop });
    canvas.getContext = () => ctx;
    return canvas;
  },
};
const stored = new Map([['pup-patrol-quality-v2', 'low']]); // (no effect passes to fake)
globalThis.localStorage = { getItem: (k) => stored.get(k) ?? null, setItem: (k, v) => stored.set(k, String(v)) };

const THREE_STUB = `export * from '${import.meta.resolve('three')}';
  export class WebGLRenderer {
    shadowMap = {}; domElement = { addEventListener() {} };
    setSize() {} setPixelRatio() {} getPixelRatio() { return 1; } render() {} setAnimationLoop() {}
  }
  export class PMREMGenerator { fromScene() { return {}; } }`;
registerHooks({ resolve(specifier, context, next) {
  if (specifier === 'three' && context.parentURL?.endsWith('/src/engine.js')) return { url: 'stub:three', shortCircuit: true };
  return next(specifier, context);
}, load(url, context, next) {
  let source;
  if (url === 'stub:three') source = THREE_STUB;
  if (url.endsWith('?raw')) source = `export default ${JSON.stringify(readFileSync(new URL(url), 'utf8'))};`;
  if (url.endsWith('/src/audio.js')) source = `export const say = async () => {}, hush = () => {}, unlockAudio = () => {}, preload = async () => {}, soundsStarted = () => 0, sfx = new Proxy({}, { get: () => () => {} });`;
  if (url.endsWith('/src/ui.js')) source = `const noop = () => {};
    export const badges = { get: () => ({}), add: () => ({}) }, MISSIONS = {};
    export const missionHud = noop, bubble = noop, hideBubble = noop, nudgeBubble = noop, setProgress = noop, setRounds = noop;
    export const celebrate = noop, confetti = noop, spaceHud = noop, boatHud = noop, launchHud = () => ({ number: noop, start: noop, remove: noop });`;
  return source ? { format: 'module', source, shortCircuit: true } : next(url, context);
} });

const THREE = await import('three');
const { Stage, setStage } = await import('../src/engine.js');
const { glyphTexture } = await import('../src/textures.js');

test('a face that left its place during play is freed when she moves on', () => {
  const place = new Stage();
  const face = glyphTexture('K', { solid: true });
  const block = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({ map: face }));
  place.scene.add(block);
  setStage(place);
  block.removeFromParent();
  let freed = 0;
  face.addEventListener('dispose', () => freed++);
  setStage(new Stage());
  assert.equal(freed, 1);
});
