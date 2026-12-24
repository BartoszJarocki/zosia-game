import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { CONFIG } from '../src/config.js';
import { clipKey } from '../src/voice-key.js';
import { PLANETS } from '../src/levels/telescope.js';
import { PLANET_CHANT, PLANET_CHANT_AT } from '../src/lang/pl.js';

// The real HUD and the real voice code, on a page with just enough DOM: the dots keep their own list of lights.
let now = 0, waiting = [];
globalThis.setTimeout = (fn, ms = 0) => { const job = { fn, at: now + ms }; waiting.push(job); return job; };
globalThis.clearTimeout = (job) => { waiting = waiting.filter((x) => x !== job); };
const settle = async () => { for (let i = 0; i < 20; i++) await new Promise(setImmediate); };
async function pass(seconds) {
  for (const end = now + seconds * 1000; now < end;) {
    now = Math.min(end, now + 50);
    for (const job of waiting.filter((x) => x.at <= now)) { clearTimeout(job); job.fn(); }
    await settle();
  }
}
function element(html = '') {
  const found = new Map(), node = {
    html, children: [], listeners: {}, lights: [], textContent: '', innerHTML: '', style: { setProperty() {} },
    classList: { add() {}, remove() {}, toggle() {} },
    append(child) { node.children.push(child); }, remove() {}, setAttribute() {},
    querySelector(q) { if (!found.has(q)) found.set(q, element()); return found.get(q); },
    querySelectorAll(q) {
      if (!q.startsWith('.planet-order')) return [];
      if (!found.has(q)) found.set(q, [...html.matchAll(/<i class="(\w+)"><\/i>\s*<\/button>/g)].map(([, kind]) => Object.assign(element(), { kind })));
      return found.get(q);
    },
    addEventListener(event, fn) { (node.listeners[event] ??= []).push(fn); },
    tap() { for (const fn of node.listeners.pointerdown ?? []) fn({ preventDefault() {} }); },
    animate(frames, options) {
      let done, fail;
      const light = { from: now + (options.delay ?? 0), stays: options.fill === 'forwards', cancelled: false,
        finished: new Promise((resolve, reject) => { done = resolve; fail = reject; }),
        cancel() { light.cancelled = true; fail(new Error('AbortError')); } };
      light.finished.catch(() => {});
      setTimeout(() => done(), (options.delay ?? 0) + options.duration);
      node.lights.push(light);
      return light;
    },
  };
  return node;
}
const hud = element();
globalThis.window = { addEventListener() {}, removeEventListener() {} };
globalThis.document = {
  hidden: false, addEventListener() {}, body: element(), getElementById: () => hud,
  createElement: () => {
    const template = { content: {} };
    Object.defineProperty(template, 'innerHTML', { set(html) { template.content.firstElementChild = element(html); } });
    return template;
  },
};
globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.fetch = async (url) => (url.endsWith('manifest.json')
  ? { ok: true, json: async () => ({ clips: [clipKey(PLANET_CHANT, CONFIG)] }) }
  : { ok: true, arrayBuffer: async () => new ArrayBuffer(1) });
registerHooks({ load(url, context, next) {
  if (url.endsWith('/src/textures.js')) return { format: 'module', source: 'export const DICE = {};', shortCircuit: true };
  return next(url, context);
} });
const { spaceHud } = await import('../src/ui.js');
const { say, unlockAudio } = await import('../src/audio.js');

/** One visit to Mars: its row of planets, and which of them are lit now. */
function visit() {
  const { fact } = spaceHud({ visiting: true, stop: 'mars', orbit: ['sun', ...PLANETS], next: { label: 'Lecimy na Jowisza!', icon: 'rocket' }, onHome() {}, onBack() {}, onReplay() { say('replay'); }, onNext() {} });
  const page = hud.children.at(-1).children.at(-1), row = page.querySelectorAll('.planet-order button');
  return { fact, replay: page.querySelector('.space-replay'), dot: (kind) => row.find((b) => b.kind === kind),
    lit: () => row.filter((b) => b.querySelector('i').lights.some((l) => l.stays && !l.cancelled && l.from <= now)).map((b) => b.kind) };
}
/** What is lit at the start of each name, and half a second before the next one. */
async function chantOf(mars) {
  mars.dot('sun').tap();
  await settle();
  for (let i = 0; i < 8; i++) {
    await pass(0.05);
    assert.deepEqual(mars.lit(), PLANETS.slice(0, i + 1), `name ${i + 1}`);
    if (i < 7) await pass(PLANET_CHANT_AT[i + 1] - PLANET_CHANT_AT[i] - 0.05);
  }
}

test('every planet has its own moment, one after another', () => {
  assert.equal(PLANET_CHANT_AT.length, PLANETS.length);
  PLANET_CHANT_AT.forEach((at, i) => assert.ok(i ? at > PLANET_CHANT_AT[i - 1] : at >= 0, `${PLANETS[i]}`));
});

test('with no voice at all the eight planets still light in order, then go dark', async () => {
  const mars = visit();
  await chantOf(mars);
  await pass(2);
  assert.deepEqual(mars.lit(), []);
});

test('with no voice anything else she taps puts them out at once', cutShort);

test('with the voice of the device they light in order and go dark when it stops', async () => {
  let speaking = null, said;
  const length = PLANET_CHANT_AT.at(-1) + 0.9;
  globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  globalThis.speechSynthesis = globalThis.window.speechSynthesis = {
    speak(u) { said = u.text; speaking = setTimeout(() => u.onend(), length * 1000); }, cancel() { clearTimeout(speaking); },
  };
  const mars = visit();
  await chantOf(mars);
  assert.equal(said, 'Merkury, Wenus, Ziemia, Mars, Jowisz, Saturn, Uran, Neptun!', 'the names in the order of the lights');
  await pass(0.5);
  assert.equal(mars.lit().length, 8, 'they stay lit while she hears the last name');
  await pass(0.6);
  assert.deepEqual(mars.lit(), []);
  delete globalThis.speechSynthesis; delete globalThis.window.speechSynthesis;
});

let sources = [], ready = [];
const part = () => new Proxy(() => {}, { get: (o, k) => (k === Symbol.toPrimitive ? () => 0 : part()), set: () => true, apply: part }); // (the pop of a tap: any node, any setting)
class Speaker {
  state = 'running';
  currentTime = 0;
  decodeAudioData(bytes, done) { ready.push(() => done({ duration: 8 })); }
  createGain() { return part(); }
  createOscillator() { return part(); }
  createBufferSource() { const src = { connect() {}, stop() {}, start() { sources.push(src); setTimeout(() => src.onended(), 8000); } }; return src; }
}

test('with the recording nothing lights before its sound starts', async () => {
  globalThis.window.AudioContext = Speaker;
  unlockAudio();
  const mars = visit();
  mars.dot('sun').tap();
  await pass(3);
  assert.deepEqual(mars.lit(), [], 'the recording is still loading');
  ready.shift()();
  await settle();
  assert.equal(sources.length, 1);
  assert.deepEqual(mars.lit(), ['mercury']);
  await pass(PLANET_CHANT_AT[2] + 0.05);
  assert.deepEqual(mars.lit(), ['mercury', 'venus', 'earth']);
  await pass(8);
  assert.deepEqual(mars.lit(), []);
});

/** She taps something else after two and a half seconds. */
async function cutShort() {
  for (const [what, tap] of Object.entries({
    'another planet': (m) => m.dot('venus').tap(), 'the speaker': (m) => m.replay.tap(), 'the next fact': (m) => { m.fact(2); say('fact'); },
  })) {
    const mars = visit();
    mars.dot('sun').tap();
    await pass(2.5);
    assert.equal(mars.lit().length, 3, what);
    tap(mars);
    await settle();
    assert.deepEqual(mars.lit(), [], what);
    await pass(8);
    assert.deepEqual(mars.lit(), [], `${what}: later`);
  }
}
test('anything else she taps puts them out at once, and none lights later', cutShort);

test('tapping the Sun again starts the row again', async () => {
  const mars = visit();
  mars.dot('sun').tap();
  await pass(4);
  await chantOf(mars);
  await pass(8);
  assert.deepEqual(mars.lit(), []);
});
