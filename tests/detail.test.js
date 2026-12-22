import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { QUALITY } from '../src/fx/quality.js';

const noop = () => {};
globalThis.window = { addEventListener: noop };
globalThis.location = { search: '' };
globalThis.document = { getElementById: () => null, createElement: () => ({ getContext: () => new Proxy({}, { get: (o, k) => o[k] ?? noop }) }) };
registerHooks({ load(url, context, next) {
  let source;
  if (url.endsWith('?raw')) source = `export default ${JSON.stringify(readFileSync(new URL(url), 'utf8'))};`;
  if (url.endsWith('/src/engine.js')) source = `export const post = {}, ease = {}, addSkyAndLights = () => {}, wait = () => {},
    hop = () => {}, animate = () => {}, shakeNo = () => {}, camera = {}, renderer = {};
    export class Stage {}`;
  if (url.endsWith('/src/audio.js')) source = 'export const say = () => {}, hush = () => {}, sfx = {}, soundsStarted = () => 0;';
  return source ? { format: 'module', source, shortCircuit: true } : next(url, context);
} });

const { post } = await import('../src/engine.js');
const { detail } = await import('../src/scenes/mission.js');

test('every graphics tier says how much grass it draws', () => {
  for (const { tier } of Object.values(QUALITY)) {
    post.tier = tier;
    assert.ok(detail() > 0, tier);
  }
});
