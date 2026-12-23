import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../src/config.js';
import { clipKey } from '../src/voice-key.js';

const lines = (prefix) => Array.from({ length: 60 }, (_, i) => `${prefix} ${i}`);
const fetched = [];
let online = true, held = null; // held: the next request waits until the test lets it fail
const loads = (text) => fetched.filter((url) => url === `/voice/${clipKey(text, CONFIG)}.mp3`).length;
globalThis.fetch = async (url) => {
  if (url.endsWith('manifest.json')) return { ok: true, json: async () => ({ clips: [...lines('a'), ...lines('b'), ...lines('c'), ...lines('d')].map((t) => clipKey(t, CONFIG)) }) };
  fetched.push(url);
  if (held) { const wait = held; held = null; return wait; }
  if (!online) throw new TypeError('Failed to fetch');
  return { ok: true, arrayBuffer: async () => new ArrayBuffer(1) };
};
const playing = [];
class Speaker {
  state = 'running';
  decodeAudioData(bytes, done) { done({ duration: 0.1 }); }
  createGain() { return { gain: {}, connect() {} }; }
  createBufferSource() { return { connect() {}, stop() {}, start() { playing.push(this); } }; }
}
globalThis.window = { AudioContext: Speaker, addEventListener() {} };
globalThis.document = { hidden: false, addEventListener() {} };

const { say, preload, unlockAudio, atHand } = await import('../src/audio.js');
unlockAudio();

/** Waits for the next recording to start and returns how to end it. */
const next = async () => {
  for (const end = Date.now() + 3000; !playing.length;) {
    assert.ok(Date.now() < end, 'a recording starts');
    await new Promise((r) => setTimeout(r, 5));
  }
  const src = playing.shift();
  return () => src.onended();
};
const hear = async (text) => {
  const said = say(text);
  (await next())();
  await said;
};

test('the latest lines replay from memory, and an older one is loaded again from its file', async () => {
  const [first, ...rest] = lines('a');
  for (const text of [first, ...rest]) await hear(text);
  await hear(rest.at(-1));
  assert.equal(loads(rest.at(-1)), 1);
  await hear(rest.at(-40));
  assert.equal(loads(rest.at(-40)), 1, 'the 40th latest is still there');
  await hear(first);
  assert.equal(loads(first), 2);
});

test('the clips of the line being said stay, playing or still to play, however many others load', async () => {
  const [playingNow, queued, ...others] = lines('b');
  await preload([queued]);
  const said = say([playingNow, queued]);
  const endFirst = await next();
  await preload(others);
  endFirst();
  (await next())();
  await said;
  assert.equal(loads(queued), 1, 'the queued clip played without a second load');
  await hear(playingNow);
  assert.equal(loads(playingNow), 1, 'the clip that was playing was not dropped');
});

test('a load that fails late leaves the newer load of the same clip alone', async () => {
  const [text, ...others] = lines('d');
  let fail;
  held = new Promise((_, reject) => { fail = reject; });
  await preload([text]);
  await preload(others); // (more than are kept: the first load is dropped while still waiting)
  await preload([text]);
  fail(new TypeError('Failed to fetch'));
  await new Promise((r) => setTimeout(r, 5));
  await hear(text);
  assert.equal(loads(text), 2);
});

test('a clip the offline cache holds plays whatever the network does, also while no service worker serves the page', async () => {
  const [gone, stalled] = lines('c');
  globalThis.caches = { match: async (url, { ignoreSearch }) => (ignoreSearch ? { ok: true, arrayBuffer: async () => new ArrayBuffer(1) } : undefined) };
  online = false;
  await hear(gone);
  navigator.serviceWorker = { controller: null }; // (installed, and this page not served by it yet)
  held = new Promise(() => {});
  await hear(stalled);
  delete navigator.serviceWorker;
  assert.deepEqual([loads(gone), loads(stalled)], [0, 0], 'the network was not asked');
  held = null;
  online = true;
});

test('with a service worker serving the page no clip is looked up here: the worker answers from its cache', async () => {
  const [, , , , served] = lines('c');
  let lookUps = 0;
  globalThis.caches = { match: async () => { lookUps++; return { ok: true, arrayBuffer: async () => new ArrayBuffer(1) }; } };
  navigator.serviceWorker = { controller: {} };
  await hear(served);
  delete navigator.serviceWorker;
  assert.deepEqual([lookUps, loads(served)], [0, 1]);
});

test('a clip the offline cache does not hold, or cannot be asked for, comes from the network', async () => {
  const [, , missing, broken] = lines('c');
  for (const [text, match] of [[missing, async () => undefined], [broken, async () => { throw new Error('SecurityError'); }]]) {
    globalThis.caches = { match };
    await hear(text);
    assert.equal(loads(text), 1);
  }
});

test('a clip that never comes does not hold the game: the device voice says the line, and the line ends', async (t) => {
  const [, , , , , , never] = lines('c');
  const spoken = [];
  window.speechSynthesis = globalThis.speechSynthesis = { speak: (u) => { spoken.push(u.text); u.onend(); }, cancel() {} };
  globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  t.after(() => { delete window.speechSynthesis; delete globalThis.speechSynthesis; held = null; });
  held = new Promise(() => {});
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let ended = false;
  say(never).then(() => { ended = true; });
  const flush = async () => { for (let i = 0; i < 20; i++) await new Promise(setImmediate); };
  await flush();
  t.mock.timers.tick(3000);
  await flush();
  assert.equal(ended, false, 'a slow clip is still waited for');
  t.mock.timers.tick(2000);
  await flush();
  assert.equal(ended, true);
  assert.deepEqual(spoken, [never]);
});

test('a line is at hand once its recording has loaded, or when it has none', async () => {
  const [, , , , , , , slow, broken] = lines('c');
  assert.equal(atHand('no recording'), true);
  held = new Promise(() => {});
  await preload([slow]);
  assert.equal(atHand(slow), false, 'still loading');
  held = null;
  online = false;
  await preload([broken]);
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(atHand(broken), false, 'the load failed');
  online = true;
  await preload([broken]);
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(atHand([broken]), true);
  assert.equal(atHand([broken, slow]), false);
});
