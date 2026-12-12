import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const out = process.env.OUTDIR || 'out/kitten-taps';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--enable-unsafe-swiftshader'] });
const portrait = { width: 820, height: 1180 };
const landscape = { width: 1180, height: 820 };
const page = await browser.newPage({ viewport: portrait, hasTouch: true });
const errors = [];
page.on('pageerror', e => errors.push(e.message));

async function answer(index) {
  await page.waitForFunction(i => {
    const s = window.__pup?.getStage();
    return s?.kind === 'letters' && s.roundIndex === i && s.learn.current;
  }, index);
  await page.waitForTimeout(1250);
  const point = await page.evaluate(() => {
    const { getStage, camera } = window.__pup;
    const s = getStage();
    const block = s.tappables.find(o => o.userData.letter === s.last);
    const v = block.position.clone().project(camera);
    return [(v.x + 1) * innerWidth / 2, (1 - v.y) * innerHeight / 2];
  });
  await page.touchscreen.tap(...point);
}

async function pet(x, y, label) {
  const events = () => page.evaluate(() => window.__pup.learning.recent());
  const before = await events();
  await page.touchscreen.tap(x, y);
  await page.waitForFunction(() => window.__pup.getStage().saved[0].position.y > 0.02, null, { timeout: 2000 });
  await page.screenshot({ path: out + '/' + label + '.png' });
  assert.deepEqual(await events(), before, label + ' petting must not spend an attempt or cause a miss');
  await page.waitForTimeout(600);
}

try {
  await page.goto((process.env.BASE || 'http://127.0.0.1:4173') + '/?q=' + (process.env.Q || 'high'));
  const play = await page.locator('.start .play').boundingBox();
  await page.touchscreen.tap(play.x + play.width / 2, play.y + play.height / 2);
  await page.waitForFunction(() => {
    const s = window.__pup.getStage();
    return s?.markers && !s.silent && !s.busy;
  });
  const park = await page.evaluate(() => {
    const { getStage, camera } = window.__pup;
    const v = getStage().markers.letters.marker.position.clone().project(camera);
    return [(v.x + 1) * innerWidth / 2, (1 - v.y) * innerHeight / 2];
  });
  await page.touchscreen.tap(...park);
  await answer(0);
  await page.waitForFunction(() => window.__pup.getStage().roundIndex === 1);
  await page.waitForTimeout(1300);
  await pet(280, 708, 'face');
  await page.setViewportSize(landscape);
  await page.waitForTimeout(450);
  await pet(365, 610, 'wide');
  await page.touchscreen.tap(365, 610);
  await page.waitForTimeout(150);
  await page.touchscreen.tap(365, 610);
  await answer(1);
  const records = await page.evaluate(() => window.__pup.learning.recent());
  assert.deepEqual(records.map(e => [e.correct, e.firstTry]), [[true, true], [true, true]]);
  assert.deepEqual(errors, []);
  console.log('Both face taps and rapid taps protected the next first try.');
} finally {
  await browser.close();
}
