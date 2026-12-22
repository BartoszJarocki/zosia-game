import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../src/config.js';
import { clipKey } from '../src/voice-key.js';

// Decoded clips are large: the game keeps the last 40 and decodes an older one again when it is said.

const lines = (prefix) => Array.from({ length: 60 }, (_, i) => `${prefix} ${i}`);
const fetched = [];
let online = true;
const loads = (text) => fetched.filter((url) => url === `/voice/${clipKey(text, CONFIG)}.mp3`).length;
globalThis.fetch = async (url) => {
  if (url.endsWith('manifest.json')) return { ok: true, json: async () => ({ clips: [...lines('a'), ...lines('b'), ...lines('c')].map((t) => clipKey(t, CONFIG)) }) };
  fetched.push(url);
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

const { say, preload, unlockAudio } = await import('../src/audio.js');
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

test('with no network a clip comes from the offline cache, also while no service worker serves the page', async () => {
  const asked = [];
  globalThis.caches = { match: async (url, { ignoreSearch }) => { asked.push(url); return ignoreSearch ? { ok: true, arrayBuffer: async () => new ArrayBuffer(1) } : undefined; } };
  online = false;
  await hear(lines('c')[0]);
  assert.deepEqual(asked, [`/voice/${clipKey(lines('c')[0], CONFIG)}.mp3`]);
});
