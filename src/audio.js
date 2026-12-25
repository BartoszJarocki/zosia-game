import { CONFIG } from './config.js';
import { clipKey } from './voice-key.js';

// ---------- Web Audio sound effects (synthesized, no files) ----------
let ctx = null;

export function unlockAudio() {
  // iPadOS 17+: play through the silent switch like a media app.
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (C) ctx = new C();
  }
  if (ctx && ctx.state !== 'running') ctx.resume();
  // Prime speech inside the user gesture (required on iOS).
  if ('speechSynthesis' in window) {
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    speechSynthesis.speak(u);
  }
}

// iPadOS suspends sound when the screen locks, another app opens or a call comes in. Nothing is said into a
// hidden page; sound comes back when she looks again or, if iOS wants a gesture for that, on her next tap.
function wake() { if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {}); }
document.addEventListener('visibilitychange', () => { if (document.hidden) hush(); else wake(); });
/** Resolves when the page is on screen (now, or when she comes back), so a sequence of lines pauses instead of running on. */
function shown() {
  if (!document.hidden) return null;
  return new Promise((resolve) => document.addEventListener('visibilitychange', function back() {
    if (document.hidden) return;
    document.removeEventListener('visibilitychange', back);
    resolve();
  }));
}
window.addEventListener('pointerdown', wake, true);

let started = 0;
/** How many tones and noises have started so far (input/answer.js: did a tap make a sound?). */
export const soundsStarted = () => started;

function tone(freq, dur, { type = 'sine', vol = 0.2, when = 0, to = freq } = {}) {
  if (!ctx) return;
  started++;
  const t = ctx.currentTime + when;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function noise(dur, { vol = 0.3, when = 0, freq = 1500 } = {}) {
  if (!ctx) return;
  started++;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(ctx.currentTime + when);
}

export const sfx = {
  pop: () => tone(500, 0.1, { to: 900, vol: 0.25 }),
  tick: () => tone(1250, 0.05, { type: 'triangle', vol: 0.12, to: 1050 }), // "I felt that": a tap the game cannot act on yet
  good: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, { type: 'triangle', vol: 0.2, when: i * 0.09 })),
  // right and wrong must be told apart in the first moment: up means yes, down means no (both gentle)
  yes: () => { tone(784, 0.1, { type: 'triangle', vol: 0.16, to: 880 }); tone(1175, 0.18, { type: 'triangle', vol: 0.15, when: 0.09, to: 1318 }); },
  no: () => { tone(494, 0.15, { type: 'triangle', vol: 0.14, to: 466 }); tone(392, 0.24, { type: 'triangle', vol: 0.13, when: 0.17, to: 349 }); },
  bark: () => {
    tone(480, 0.1, { type: 'sawtooth', vol: 0.1, to: 260 });
    noise(0.08, { vol: 0.15, freq: 900 });
    tone(500, 0.1, { type: 'sawtooth', vol: 0.1, to: 280, when: 0.16 });
    noise(0.08, { vol: 0.15, freq: 900, when: 0.16 });
  },
  meow: () => {
    tone(650, 0.18, { type: 'triangle', vol: 0.18, to: 1000 });
    tone(1000, 0.35, { type: 'triangle', vol: 0.18, to: 520, when: 0.18 });
  },
  crunch: () => { noise(0.07, { vol: 0.35, freq: 2500 }); noise(0.07, { vol: 0.3, freq: 1800, when: 0.08 }); },
  whoosh: () => noise(0.35, { vol: 0.2, freq: 700 }),
  engine: () => tone(90, 0.6, { type: 'sawtooth', vol: 0.06, to: 160 }),
  siren: (times = 2) => {
    for (let i = 0; i < times; i++) {
      tone(700, 0.35, { type: 'square', vol: 0.04, to: 1050, when: i * 0.7 });
      tone(1050, 0.35, { type: 'square', vol: 0.04, to: 700, when: i * 0.7 + 0.35 });
    }
  },
  toot: () => { tone(587, 0.35, { type: 'square', vol: 0.06 }); tone(740, 0.35, { type: 'square', vol: 0.05 }); tone(587, 0.5, { type: 'square', vol: 0.06, when: 0.45 }); tone(740, 0.5, { type: 'square', vol: 0.05, when: 0.45 }); },
  balloonPop: () => { noise(0.12, { vol: 0.6, freq: 3200 }); tone(900, 0.08, { vol: 0.15, to: 300 }); },
  boing: () => tone(260, 0.25, { type: 'triangle', vol: 0.2, to: 720 }),
  splash: () => { noise(0.4, { vol: 0.25, freq: 900 }); noise(0.25, { vol: 0.15, freq: 2400, when: 0.05 }); },
  ding: () => { tone(1318, 0.5, { type: 'sine', vol: 0.18 }); tone(1046, 0.7, { type: 'sine', vol: 0.15, when: 0.18 }); },
  doors: () => noise(0.3, { vol: 0.12, freq: 600 }),
  hum: () => tone(110, 0.5, { type: 'triangle', vol: 0.05, to: 150 }),
  honk: () => { tone(350, 0.18, { type: 'square', vol: 0.07 }); tone(440, 0.18, { type: 'square', vol: 0.06 }); tone(350, 0.3, { type: 'square', vol: 0.07, when: 0.24 }); tone(440, 0.3, { type: 'square', vol: 0.06, when: 0.24 }); },
  rain: () => { noise(3.4, { vol: 0.07, freq: 5200 }); noise(3.2, { vol: 0.04, freq: 2600, when: 0.15 }); },
  rustle: () => { noise(0.22, { vol: 0.09, freq: 3600 }); noise(0.3, { vol: 0.07, freq: 2800, when: 0.18 }); },
  chirp: () => [[2600, 3400, 0], [2900, 3700, 0.16], [2500, 3300, 0.36]].forEach(([from, to, when]) => tone(from, 0.09, { type: 'sine', vol: 0.09, to, when })),
  bubble: () => { const f = 700 + Math.random() * 500; tone(f, 0.09, { vol: 0.16, to: f * 1.8 }); },
  whistle: () => { tone(880, 0.25, { type: 'sine', vol: 0.12, to: 1175 }); tone(1175, 0.55, { type: 'sine', vol: 0.12, when: 0.25, to: 1100 }); noise(0.7, { vol: 0.05, freq: 3000 }); },
  jingle: () => [659, 784, 880, 784, 659, 784, 988, 1046].forEach((f, i) => tone(f, 0.13, { type: 'triangle', vol: 0.12, when: i * 0.15 })),
  fanfare: () => [523, 659, 784, 1046, 784, 1046].forEach((f, i) =>
    tone(f, i === 5 ? 0.6 : 0.16, { type: 'square', vol: 0.07, when: i * 0.14 })),
};

// ---------- Speech ----------
// Lines are pre-recorded ElevenLabs clips in /voice (see scripts/voices.mjs).
// Anything without a clip falls back to the device's Polish voice.
let clips = null; // Set of available clip keys
const manifestReady = fetch('/voice/manifest.json')
  .then((r) => (r.ok ? r.json() : null))
  .then((m) => { clips = new Set(m?.clips || []); })
  .catch(() => { clips = new Set(); });

// Decoded clips are large, so only the latest are kept, least recently used first. The service worker has
// every file, so a dropped one decodes again with no network.
const buffers = new Map();
const MAX_CLIPS = 40;
const decoded = new WeakSet(); // loads that are done
let line = new Set(); // the clips of the line being said, playing or still to play: never dropped
const keyFor = (text) => clipKey(text, CONFIG);
function loadClip(key) {
  let p = buffers.get(key);
  if (!p) {
    const url = `/voice/${key}.mp3`;
    // Until the app's next start after an install no service worker serves this page, and then the offline cache comes
    // first: a stalled or failing network must not keep from her a clip that is already on the device. A worker that
    // does serve the page answers from that cache itself, far sooner than a look-up by url from here.
    p = Promise.resolve(navigator.serviceWorker?.controller ? undefined : globalThis.caches?.match(url, { ignoreSearch: true }))
      .catch(() => {})
      .then((hit) => hit ?? fetch(url))
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then((b) => new Promise((res, rej) => ctx.decodeAudioData(b, res, rej)));
    // (dropped and loaded again meanwhile: the newer load stays)
    p.then(() => { decoded.add(p); }, () => { if (buffers.get(key) === p) buffers.delete(key); });
  }
  buffers.delete(key);
  buffers.set(key, p); // (a Map keeps the order of insertion: this is now the newest)
  for (const old of buffers.keys()) {
    if (buffers.size <= MAX_CLIPS) break;
    if (!line.has(old)) buffers.delete(old);
  }
  return p;
}

// A clip that has not come by now is not waited for: the device's voice says the line, and whatever waits for
// the line goes on (the rocket launch waits for each of its lines).
const CLIP_WAIT_MS = 4000;
function inTime(load) {
  let late;
  return Promise.race([load, new Promise((_, giveUp) => { late = setTimeout(giveUp, CLIP_WAIT_MS); })]).finally(() => clearTimeout(late));
}

/** Warm up clips we're about to need (no-op before audio is unlocked). */
export async function preload(segments) {
  await manifestReady;
  if (!ctx) return;
  for (const s of segments.flat()) { const k = keyFor(s); if (clips.has(k)) loadClip(k).catch(() => {}); }
}

/** False while a line still has a recording to load: said now, it would not be heard at once. */
export const atHand = (segments) => !ctx || [segments].flat().every((s) => !clips?.has(keyFor(s)) || decoded.has(buffers.get(keyFor(s))));

let voiceGain = null;
let current = null; // the clip playing: { src, end }
let speakToken = 0;

function playBuffer(buf, token, onStart) {
  return new Promise((resolve) => {
    if (token !== speakToken) return resolve();
    if (!voiceGain) { voiceGain = ctx.createGain(); voiceGain.gain.value = 1.3; voiceGain.connect(ctx.destination); }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(voiceGain);
    // A suspended context never ends a clip, and the game waits for lines to end (no help while speaking).
    // A clip still not done a little after its length was not heard, so the rest of its line is dropped too.
    const late = setTimeout(hush, buf.duration * 1000 + 2500);
    const end = () => { clearTimeout(late); if (current?.src === src) current = null; resolve(); };
    src.onended = end;
    current = { src, end };
    src.start();
    onStart();
  });
}

// device TTS fallback
let voice = null;
function pickVoice() {
  if (!('speechSynthesis' in window)) return;
  const vs = speechSynthesis.getVoices();
  const lang = CONFIG.voiceLang, base = lang.slice(0, 2);
  voice = vs.find((v) => v.lang === lang && /zosia|ewa|paulina/i.test(v.name)) || vs.find((v) => v.lang === lang) ||
    vs.find((v) => v.lang.startsWith(base)) || null;
}
if ('speechSynthesis' in window) {
  pickVoice();
  speechSynthesis.addEventListener?.('voiceschanged', pickVoice);
}
function speakTTS(text) {
  return new Promise((resolve) => {
    if (!('speechSynthesis' in window)) return resolve();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = CONFIG.voiceLang;
    if (voice) u.voice = voice;
    u.rate = CONFIG.speechRate;
    let done = false;
    const finish = () => { if (!done) { done = true; clearTimeout(safety); resolve(); } };
    u.onend = finish;
    u.onerror = finish;
    const safety = setTimeout(finish, 1500 + text.length * 85); // Safari sometimes never fires onend
    speechSynthesis.speak(u);
  });
}

/**
 * Say one line or a list of segments in order. Interrupts whatever is being said.
 * Resolves when finished (or cut off by a newer line).
 * onStart(i) runs when the first word of segment i sounds (or would, on a device with no voice), and never once the line is cut off.
 */
export async function say(segments, onStart) {
  const parts = [segments].flat().filter(Boolean);
  globalThis.__sayLog?.push(parts.join(' ')); // tests: what was said (set window.__sayLog = [])
  const token = ++speakToken;
  const heard = []; // the segments said to their end, which the promise resolves to: one cut off is not among them
  line = new Set(parts.map(keyFor));
  stopVoice();
  await manifestReady;
  if (document.hidden) { await shown(); if (token !== speakToken) return; } // (a line asked for while she's away waits for her)
  for (let i = 0; i < parts.length; i++) {
    const text = parts[i];
    if (token !== speakToken) return heard;
    if (i > 0) { heard.push(parts[i - 1]); await new Promise((r) => setTimeout(r, CONFIG.voicePause)); if (token !== speakToken) return heard; }
    const key = keyFor(text);
    if (ctx && clips.has(key)) {
      try {
        const buf = await inTime(loadClip(key));
        await playBuffer(buf, token, () => onStart?.(i));
        continue;
      } catch {}
    }
    if (token !== speakToken) return;
    const said = speakTTS(text);
    onStart?.(i);
    await said;
  }
  if (token === speakToken) heard.push(parts.at(-1));
  return heard;
}

function stopVoice() {
  // (a stopped clip's onended can wait for a suspended context, so the line ends here)
  if (current) { const { src, end } = current; try { src.stop(); } catch {} end(); }
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}

export function hush() {
  speakToken++;
  stopVoice();
}
