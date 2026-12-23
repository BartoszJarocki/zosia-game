import test from 'node:test';
import assert from 'node:assert/strict';

// What counts as heard, with the real voice (src/audio.js) and a fake speaker: a story said to its end is not told
// again this sitting, one cut off anywhere before that is.

globalThis.__realAudio = true;
const { flush, until } = await import('./voice-harness.js');
const { CONFIG } = await import('../src/config.js');
const { clipKey } = await import('../src/voice-key.js');
const { T, REEF_FACTS } = await import('../src/lang/pl.js');

const story = ['Jesteśmy na rafie!', ...REEF_FACTS, ...T.conesGoal()];
const texts = new Map([...story, ...[1, 2, 3].flatMap((n) => T.conesFirst(n)), ...[1, 2, 3].flatMap((n) => T.conesMore(n))].map((t) => [`/voice/${clipKey(t, CONFIG)}.mp3`, t]));
globalThis.fetch = async (url) => (url.endsWith('manifest.json')
  ? { ok: true, json: async () => ({ clips: [...texts.values()].map((t) => clipKey(t, CONFIG)) }) }
  : { ok: true, arrayBuffer: async () => Object.assign(new ArrayBuffer(1), { url }) });
const playing = [];
const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} });
const node = () => ({ gain: param(), frequency: param(), connect: (to) => to, start() {}, stop() {} });
class Speaker {
  state = 'running';
  currentTime = 0;
  sampleRate = 100;
  decodeAudioData(bytes, done) { done({ duration: 0.1, text: texts.get(bytes.url) ?? 'another line' }); }
  createGain = node;
  createOscillator = node;
  createBiquadFilter = node;
  createBuffer(channels, length) { return { getChannelData: () => new Float32Array(length) }; }
  createBufferSource() { return { ...node(), start() { if (this.buffer.text) playing.push(this); } }; }
}
window.AudioContext = Speaker;
Object.assign(document, { hidden: false, addEventListener() {} });

const { unlockAudio } = await import('../src/audio.js');
const { startSession } = await import('../src/session/session.js');
const { ReefMission } = await import('../src/scenes/reef.js');
const { ConesMission } = await import('../src/scenes/cones.js');
unlockAudio();

/** Waits for the next recording to start: its words, and how to let it end. */
async function clip() {
  for (const end = Date.now() + 5000; !playing.length;) {
    assert.ok(Date.now() < end, 'a recording starts');
    await new Promise((r) => setTimeout(r, 5));
  }
  const source = playing.shift();
  return { text: source.buffer.text, end: async () => { source.onended(); await flush(); } };
}
/** Visit a place, run `listen` there, go home. */
async function visit(t, Scene, listen) {
  CONFIG.level = 1;
  playing.length = 0;
  const s = new Scene({ home() {}, startMission() {} });
  s.enter();
  t.after(() => { s.alive = false; s.exit(); });
  await listen(s);
  s.leaveTo(() => { s.alive = false; });
  await new Promise((r) => setTimeout(r, CONFIG.voicePause + 50)); // (a pause between two parts runs out)
  await flush();
}
/** Visit: does it begin with the story? If so she listens to it as far as `listen` goes, then goes home. */
async function told(t, Scene, story, listen = async () => {}) {
  const said = (globalThis.__sayLog = []);
  let again;
  await visit(t, Scene, async () => {
    await until(() => said.length, 'a line');
    again = said[0].startsWith(story);
    if (again) await listen(await clip());
  });
  return again;
}

test('a story in two parts is heard only when both were said to their end', async (t) => {
  startSession();
  const reef = (listen) => told(t, ReefMission, 'Jesteśmy na rafie!', listen);
  assert.equal(await reef(), true); // (home during the first part)
  assert.equal(await reef(async (first) => { await first.end(); }), true, 'cut in the first part: told again'); // (home in the pause)
  assert.equal(await reef(async (first) => { await first.end(); await clip(); }), true, 'cut between the parts: told again'); // (home during the fact)
  assert.equal(await reef(async (first) => { await first.end(); await (await clip()).end(); }), true, 'cut in the second part: told again');
  assert.equal(await reef(), false, 'heard to the end: not again');
});

test('a story said before the question in the same line is heard, though the question is cut', async (t) => {
  startSession();
  const cones = (listen) => told(t, ConesMission, T.conesGoal()[0], listen);
  assert.equal(await cones(), true); // (home during the story)
  assert.equal(await cones(async (first) => { await first.end(); await clip(); }), true, 'cut in the story: told again'); // (home during the question)
  assert.equal(await cones(), false);
});
