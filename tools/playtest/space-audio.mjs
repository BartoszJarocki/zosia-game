import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { CONFIG } from '../../src/config.js';
import { SPACE_FACTS } from '../../src/lang/pl.js';
import { clipKey } from '../../src/voice-key.js';

const base = process.env.BASE || 'http://localhost:4181';
const stops = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(SPACE_FACTS);
const browser = await chromium.launch(process.platform === 'darwin'
  ? { channel: 'chrome', args: ['--use-angle=metal'] }
  : { executablePath: '/usr/bin/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

try {
  const page = await browser.newPage({ viewport: { width: 1180, height: 820 }, hasTouch: true, serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.addInitScript(() => {
    delete window.speechSynthesis;
    const files = new WeakMap();
    window.completedClips = [];
    const read = Response.prototype.arrayBuffer;
    Response.prototype.arrayBuffer = async function () {
      const bytes = await read.call(this);
      const key = this.url.match(/\/voice\/(\w+)\.mp3$/)?.[1];
      if (key) files.set(bytes, key);
      return bytes;
    };
    const decode = BaseAudioContext.prototype.decodeAudioData;
    BaseAudioContext.prototype.decodeAudioData = function (bytes, success, failure) {
      return decode.call(this, bytes, (buffer) => {
        if (files.has(bytes)) files.set(buffer, files.get(bytes));
        success?.(buffer);
      }, failure);
    };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      const key = files.get(this.buffer);
      if (key) {
        const samples = this.buffer.getChannelData(0);
        const energy = samples.reduce((sum, x) => sum + x * x, 0) / samples.length;
        const end = this.context.currentTime + this.buffer.duration;
        this.addEventListener('ended', () => {
          if (energy > 0.00001 && this.context.currentTime >= end - 0.05) window.completedClips.push(key);
        });
      }
      return start.apply(this, args);
    };
  });

  await page.goto(`${base}/?q=low#space`);
  for (const kind of stops) {
    await page.waitForFunction(() => document.querySelector('.space-name') && !document.querySelector('.iris.on'));
    const target = await page.evaluate((k) => window.__pup.getStage().stopsOnScreen().find((s) => s.kind === k), kind);
    await page.touchscreen.tap(target.x, target.y);
    await page.waitForSelector('.space-fact');
    const facts = SPACE_FACTS[kind].slice(1);
    for (const [index, line] of facts.entries()) {
      if (index) await page.locator('.space-next').tap();
      assert.equal(await page.locator('.space-fact').innerText(), line);
      const key = clipKey(line, CONFIG);
      await page.waitForFunction((k) => window.completedClips.includes(k), key, { timeout: 15000 })
        .catch(() => assert.fail(`${kind} did not play "${line}" to completion`));
    }
    console.log(`${kind} ${facts.length}/${facts.length} facts played to completion`);
    await page.locator('.space-back').tap();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
