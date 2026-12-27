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
    shadowMap = {}; domElement = { addEventListener(type, fn) { this[type] = fn; }, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1180, height: 820 }) };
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
  if (url.endsWith('/src/audio.js')) source = `export const atHand = () => true; export const say = async () => {}, hush = () => {}, unlockAudio = () => {}, preload = async () => {}, soundsStarted = () => 0, sfx = new Proxy({}, { get: () => () => {} });`;
  if (url.endsWith('/src/ui.js')) source = `const noop = () => {};
    export const badges = { get: () => ({}), add: () => ({}) }, MISSIONS = {};
    export const missionHud = noop, bubble = noop, hideBubble = noop, nudgeBubble = noop, setProgress = noop, setRounds = noop;
    export const celebrate = noop, confetti = noop, spaceHud = noop, boatHud = noop, launchHud = () => ({ number: noop, start: noop, remove: noop });`;
  return source ? { format: 'module', source, shortCircuit: true } : next(url, context);
} });

const THREE = await import('three');
const { Stage, setStage, getStage, camera, renderer } = await import('../src/engine.js');
const { glyphTexture } = await import('../src/textures.js');
const { Hub } = await import('../src/scenes/hub.js');
const { dev } = await import('../src/session/session.js');

const texturesOf = (stage) => {
  const found = new Set();
  stage.scene.traverse((o) => {
    for (const m of [o.material].flat()) for (const v of Object.values(m ?? {})) if (v?.isTexture) found.add(v);
  });
  return [...found];
};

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

test('coming back to the island paints only its two water colours and its picnic blanket anew', () => {
  const game = { hub() {}, startMission() {}, map() {} };
  dev.suggest = 'letters'; // (the same story both times: a story's own picture is painted once, when it is first told)
  setStage(new Hub(game));
  const freed = new Set(), before = new Set();
  for (const t of texturesOf(getStage())) {
    before.add(t.source);
    t.addEventListener('dispose', () => freed.add(t.source));
  }
  setStage(new Stage()); // (somewhere else)
  setStage(new Hub(game));
  const anew = texturesOf(getStage()).filter((t) => !before.has(t.source) || freed.has(t.source));
  assert.deepEqual(anew.map((t) => t.image.width).sort((a, b) => a - b), [64, 256, 256]);
  dev.suggest = null;
  setStage(new Stage());
});

test('a thumb that rested on a treat gives nothing when it lifts, if she tapped a thing that is only tapped meanwhile', (t) => {
  const place = new Stage(), tapped = [];
  const at = (x) => { const o = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()); o.position.x = x; place.scene.add(o); return o; };
  const treat = place.draggable(at(-2), { height: 0, onTap: () => tapped.push('treat') });
  const basket = place.tappable(at(2), () => tapped.push('basket'));
  setStage(place);
  camera.updateMatrixWorld();
  place.scene.updateMatrixWorld(true);
  const up = {};
  t.mock.method(window, 'addEventListener', (type, fn) => { up[type] = fn; });
  const finger = (o, pointerId, timeStamp) => { const p = o.position.clone().project(camera); return { pointerId, timeStamp, clientX: (p.x + 1) / 2 * 1180, clientY: (1 - p.y) / 2 * 820 }; };
  renderer.domElement.pointerdown(finger(treat, 1, 1000));
  renderer.domElement.pointerdown(finger(basket, 2, 1500));
  up.pointerup(finger(treat, 1, 2000));
  assert.deepEqual(tapped, ['basket']);
});
