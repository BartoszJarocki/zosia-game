import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

function element(html = '') {
  const selectors = new Map();
  return {
    html, isConnected: true, children: [], events: {}, style: { setProperty() {} }, classList: { add() {}, remove() {}, toggle() {} },
    set innerHTML(value) { this.children.forEach((child) => child.remove()); this.children = []; this.html = value; },
    append(child) { this.children.push(child); },
    remove() { this.isConnected = false; },
    querySelector(selector) { if (!selectors.has(selector)) selectors.set(selector, element()); return selectors.get(selector); },
    addEventListener(event, fn) { this.events[event] = fn; },
    animate() {},
  };
}
const hud = element();
globalThis.window = { addEventListener() {}, removeEventListener() {} };
globalThis.document = {
  body: element(), getElementById: () => hud,
  createElement(tag) {
    if (tag !== 'template') return element();
    return { content: {}, set innerHTML(html) { this.content.firstElementChild = element(html); } };
  },
};
globalThis.__celebrationLines = [];
registerHooks({ load(url, context, next) {
  if (url.endsWith('/src/audio.js')) return { format: 'module', source: 'export const say = async (lines) => { globalThis.__celebrationLines.push(...lines); }; export const sfx = { pop() {}, tick() {} }; export const soundsStarted = () => 0;', shortCircuit: true };
  if (url.endsWith('/src/textures.js')) return { format: 'module', source: 'export const DICE = {};', shortCircuit: true };
  return next(url, context);
} });
const { missionHud, bubble, celebrate, CELEBRATION_IDLE_MS, starsHTML } = await import('../src/ui.js');
const { startDrag } = await import('../src/input/drag.js');
const { Object3D, PerspectiveCamera } = await import('three');

const press = (node) => node.events.pointerdown({ preventDefault() {} });

test('a brief tap keeps the mission open and a full hold exits once', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let exits = 0;
  missionHud({ rounds: 4, onHome: () => { exits++; } });
  const button = hud.children[0].querySelector('.home');
  press(button);
  t.mock.timers.tick(100);
  button.events.pointerup();
  t.mock.timers.tick(800);
  assert.equal(exits, 0);
  press(button);
  t.mock.timers.tick(799);
  assert.equal(exits, 0);
  t.mock.timers.tick(1);
  assert.equal(exits, 1);
});

test('finishing cancels a held Home and replaces the mission controls with one final result', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const actions = [];
  const onHome = () => actions.push('home');
  missionHud({ rounds: 4, level: 4, total: 10, onHome });
  press(hud.children[0].querySelector('.home'));
  t.mock.timers.tick(600);
  celebrate({ kind: 'letters', level: 6, gained: 2, total: 10, onHome, onAgain: () => actions.push('again') });
  t.mock.timers.tick(1500);
  assert.deepEqual(actions, []);
  const html = hud.children.map((node) => node.html).join('');
  assert.doesNotMatch(html, /topbar|bubble/);
  assert.equal(html.match(/class="stars\b/g).length, 1);
  assert.equal(html.match(/class="on( new)?"/g).length, 6);
  assert.equal(html.match(/class="on new"/g).length, 2);
  assert.equal(html.match(/aria-label="Home/g).length, 1);
  press(hud.children[0].querySelector('.home'));
  assert.deepEqual(actions, ['home']);
});

test('same-level replay works during praise and cancels the later question and idle return', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const actions = [];
  const before = globalThis.__celebrationLines.length;
  missionHud({ rounds: 3, level: 3, total: 5, onHome: () => actions.push('exit') });
  celebrate({ kind: 'letters', level: 3, total: 5, talk: Promise.resolve(), onHome: () => actions.push('home'), onAgain: () => actions.push('again') });
  const card = hud.children.at(-1);
  assert.equal(card.html.match(/class="on"/g).length, 3);
  assert.doesNotMatch(card.html, /on new/);
  t.mock.timers.tick(1500);
  press(card.querySelector('.again'));
  press(card.querySelector('.home'));
  await new Promise(setImmediate);
  t.mock.timers.tick(CELEBRATION_IDLE_MS);
  assert.deepEqual(actions, ['again']);
  assert.equal(globalThis.__celebrationLines.length, before);
});

test('each area asks its own question and returns home once when left idle', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const homes = [], agains = [];
  const questions = {
    moon: 'Jeszcze raz czy lecimy dalej?',
    reef: 'Jeszcze raz czy płyniemy dalej?',
    counting: 'Jeszcze raz czy na wyspę?',
    letters: 'Jeszcze raz czy na wyspę?',
  };
  for (const [kind, question] of Object.entries(questions)) {
    celebrate({ kind, talk: Promise.resolve(), onHome: () => homes.push(kind), onAgain: () => agains.push(kind) });
    await new Promise(setImmediate);
    const card = hud.children.at(-1);
    assert.equal(globalThis.__celebrationLines.at(-1), question);
    t.mock.timers.tick(1500);
    press(card.querySelector('.again'));
  }
  assert.deepEqual(agains, Object.keys(questions));
  assert.deepEqual(homes, []);
  celebrate({ kind: 'moon', talk: Promise.resolve(), onHome: () => homes.push('moon'), onAgain() {} });
  await new Promise(setImmediate);
  t.mock.timers.tick(CELEBRATION_IDLE_MS - 1);
  assert.deepEqual(homes, []);
  t.mock.timers.tick(1);
  assert.deepEqual(homes, ['moon']);
  t.mock.timers.tick(CELEBRATION_IDLE_MS);
  assert.deepEqual(homes, ['moon']);
});

test('a tap left over from her last answer does not skip the reward', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const actions = [];
  celebrate({ kind: 'letters', talk: new Promise(() => {}), onHome: () => actions.push('home'), onAgain: () => actions.push('again') });
  const card = hud.children.at(-1);
  press(card.querySelector('.home'));
  t.mock.timers.tick(1499);
  press(card.querySelector('.again'));
  press(card.querySelector('.home'));
  assert.deepEqual(actions, []);
  t.mock.timers.tick(1);
  press(card.querySelector('.again'));
  assert.deepEqual(actions, ['again']);
});

test('the stars she just earned are the ones that pop in', () => {
  const stars = (html) => [...html.matchAll(/<span class="([^"]*)">/g)].map((m) => m[1]);
  assert.deepEqual(stars(starsHTML(6, '', 9, 2)), ['on', 'on', 'on', 'on', 'on new', 'on new', '', '', '']);
  assert.deepEqual(stars(starsHTML(3, '', 5, 1)), ['on', 'on', 'on new', '', '']);
  assert.deepEqual(stars(starsHTML(3, 'small', 5)), ['on', 'on', 'on', '', ''], 'no level up: nothing pops');
});

test('a thumb that rested on a treat gives nothing when it lifts, if she tapped the speech bubble meanwhile', (t) => {
  const treat = new Object3D(), up = {};
  let treats = 0, repeats = 0;
  treat.userData.drag = { height: 0, onTap: () => { treats++; } };
  t.mock.method(window, 'addEventListener', (type, fn) => { up[type] = fn; });
  bubble({ big: '3', onTap: () => { repeats++; } });
  const thumb = { pointerId: 1, clientX: 50, clientY: 50 };
  startDrag(treat, { ...thumb, timeStamp: 1000 }, { camera: new PerspectiveCamera(), dom: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }) }, isAlive: () => true });
  hud.querySelector('.bubble').onpointerdown();
  up.pointerup({ ...thumb, timeStamp: 2000 });
  assert.deepEqual([repeats, treats], [1, 0]);
});
