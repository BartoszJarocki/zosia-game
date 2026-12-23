import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

function element(html = '') {
  const found = new Map();
  return {
    html, children: [], events: {},
    set innerHTML(value) { this.html = value; },
    append(child) { this.children.push(child); },
    querySelector(selector) { if (!found.has(selector)) found.set(selector, element()); return found.get(selector); },
    addEventListener(event, fn) { this.events[event] = fn; },
    animate() {},
  };
}
const ui = element();
globalThis.window = { addEventListener() {}, removeEventListener() {} };
globalThis.document = {
  body: element(), getElementById: () => ui,
  createElement: () => ({ content: {}, set innerHTML(html) { this.content.firstElementChild = element(html); } }),
};
registerHooks({ load(url, context, next) {
  if (url.endsWith('/src/audio.js')) return { format: 'module', source: 'export const say = () => Promise.resolve(); export const sfx = { pop() {}, tick() {} }; export const soundsStarted = () => 0;', shortCircuit: true };
  if (url.endsWith('/src/textures.js')) return { format: 'module', source: 'export const DICE = {};', shortCircuit: true };
  return next(url, context);
} });
const { launchHud } = await import('../src/ui.js');

test('a tap on the countdown numeral is heard by the launch', () => {
  let taps = 0;
  launchHud({ onNumber: () => { taps++; } });
  const hud = ui.children.at(-1);
  assert.match(hud.html, /<button class="rocket-countdown"/, 'a button, which the launch HUD lets her touch');
  hud.querySelector('.rocket-countdown').events.pointerdown({ preventDefault() {} });
  assert.equal(taps, 1);
});
