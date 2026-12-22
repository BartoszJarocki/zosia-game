// The grown-ups' page says how this device draws the game, from the frames the game judged while she played.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';

const element = () => {
  const found = new Map();
  return {
    innerHTML: '', textContent: '', events: {}, classList: { add() {}, remove() {}, toggle() {} }, style: { setProperty() {} },
    append() {}, appendChild() {}, remove() {}, querySelectorAll: () => [],
    querySelector(s) { if (!found.has(s)) found.set(s, element()); return found.get(s); },
    addEventListener(event, fn) { this.events[event] = fn; },
  };
};
globalThis.window = { innerWidth: 1366, innerHeight: 1024, devicePixelRatio: 2, addEventListener() {} };
globalThis.document = {
  body: element(), getElementById: () => element(), addEventListener() {}, querySelector: () => null,
  createElement: (tag) => (tag === 'template' ? { content: {} } : element()),
};
const stored = new Map();
globalThis.localStorage = { getItem: (k) => stored.get(k) ?? null, setItem: (k, v) => stored.set(k, String(v)), removeItem: (k) => stored.delete(k) };
let copied = null;
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { clipboard: { writeText: async (text) => { copied = text; } } } });
// the real engine loop, on a renderer that draws nothing: the test is its clock
globalThis.location = { search: '' };
const THREE_STUB = `export * from '${import.meta.resolve('three')}';
  export class WebGLRenderer {
    shadowMap = {}; domElement = { addEventListener() {} };
    setSize() {} setPixelRatio() {} getPixelRatio() { return 1; } render() {}
    setAnimationLoop(loop) { globalThis.__loop = loop; }
  }
  export class PMREMGenerator { fromScene() { return {}; } }`;
registerHooks({ resolve(specifier, context, next) {
  if (specifier === 'three' && context.parentURL?.endsWith('/src/engine.js')) return { url: 'stub:three', shortCircuit: true };
  return next(specifier, context);
}, load(url, context, next) {
  let source;
  if (url === 'stub:three') source = THREE_STUB;
  if (url.endsWith('/src/audio.js')) source = `export const soundsStarted = () => 0, sfx = {};`;
  if (url.endsWith('?raw')) source = `export default ${JSON.stringify(readFileSync(new URL(url), 'utf8'))};`;
  if (url.endsWith('/src/ui.js')) source = `export const MISSIONS = {}; export const badges = { get: () => ({}) }; export const buildLabel = () => 'test build';`;
  return source ? { format: 'module', source, shortCircuit: true } : next(url, context);
} });

const { Post } = await import('../src/fx/post.js');
const { showParentView } = await import('../src/parent/view.js');
stored.set('pup-patrol-quality-v2', 'low'); // (no effect passes to fake)
const { Stage, setStage } = await import('../src/engine.js');
const stage = new Stage();
stage.smooth = true; // every frame at full rate
setStage(stage);
let clock = performance.now();
const frame = (seconds) => globalThis.__loop((clock += seconds * 1000));
const run = (seconds, fps) => { for (let i = 0; i < seconds * fps; i++) frame(1 / fps); };

const renderer = { setSize() {}, setPixelRatio(dpr) { this.dpr = dpr; }, getPixelRatio() { return this.dpr; }, getRenderTarget() {}, setRenderTarget() {} };
const play = (post, seconds, fps) => { for (let i = 0; i < seconds * fps; i++) post.watch(1 / fps, true); };
const open = () => showParentView({ onClose() {} });
const line = (page) => page.innerHTML.match(/<p class="pv-note pv-device">(.*?)<\/p>/)[1].replace(/<\/?b>/g, '');

test('before any frame is judged the page names the starting tier and the screen', () => {
  stored.clear();
  assert.equal(line(open()), 'This device: medium graphics · frame rate not measured yet · screen 1366 × 1024 at pixel ratio 2');
});

test('the page shows the frame rate of the last busy 3 seconds, even when it changed no tier', () => {
  stored.clear();
  const post = new Post(renderer, {});
  play(post, 4, 50);
  assert.match(line(open()), /medium graphics · 50 frames a second in the last busy 3 seconds · screen/);
});

test('after a slow spell the page shows the lower tier and the tier the frame rate was measured at', () => {
  stored.clear();
  const post = new Post(renderer, {});
  play(post, 4, 25);
  assert.match(line(open()), /low graphics · 25 frames a second in the last busy 3 seconds \(at medium graphics\)/);
});

test('"Copy progress" copies the tier, the frame rate and the screen next to the build', async () => {
  stored.clear();
  play(new Post(renderer, {}), 4, 50);
  const page = open();
  const button = { textContent: '', closest: () => ({ after() {} }) };
  page.querySelector('.pv-copy').events.click({ currentTarget: button });
  await new Promise(setImmediate);
  const out = JSON.parse(copied);
  assert.equal(out.build, 'test build');
  assert.deepEqual(out.device, { tier: 'medium', last: { fps: 50, tier: 'medium' }, screen: { width: 1366, height: 1024, pixelRatio: 2 } });
});

test('a device drawing 8 frames a second is shown as 8, though the game steps at most 0.05 s a frame', () => {
  stored.clear();
  run(10, 8);
  assert.match(line(open()), /· 8 frames a second/);
});

test('time the page was hidden and one long hitch are not part of the frame rate', () => {
  run(4, 50);
  stored.clear();
  run(1, 50);
  frame(90); // the iPad was locked
  run(1, 50);
  frame(1.5); // a scene being built
  run(2, 50);
  assert.match(line(open()), /· 50 frames a second/);
});
