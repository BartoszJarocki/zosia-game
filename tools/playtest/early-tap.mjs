// The River: tap stone 1 while it is still dropping in (300 ms). It should not be asked for again afterwards.
// Then taps stone 2 by touch and prints the time to the first sound and first movement (GL=gpu to compare times).
import { launch } from './browser.mjs';
import { VERSION } from '../../src/progress/migrations.js';
import { mkdirSync } from 'node:fs';
process.env.TMPDIR ||= `${process.env.HOME}/.cache/pup-patrol-test-tmp`;
mkdirSync(process.env.TMPDIR, { recursive: true });
const browser = await launch({ gl: process.env.GL || 'software', autoplay: true });
const page = await browser.newPage({ viewport: { width: 1180, height: 820 }, hasTouch: true, serviceWorkers: 'block' });
await page.addInitScript((v) => {
  window.__sayLog = [];
  // level 1 has a stone 1 to step on: a new save starts the River at the missing-stone game
  localStorage.setItem('pup-patrol-progress', JSON.stringify({ v, missions: { stones: { level: 1, good: 0, lastAcc: 1 } }, items: {}, skills: {}, sessions: { count: 0, recent: [] } }));
  const time = window.__time = {};
  addEventListener('pointerdown', (e) => { if (window.__timing) time.tap ??= e.timeStamp; }, true);
  for (const node of [AudioScheduledSourceNode, AudioBufferSourceNode]) {
    const start = node.prototype.start;
    node.prototype.start = function (...args) { if (time.tap) time.sound ??= performance.now(); return start.apply(this, args); };
  }
}, VERSION);
await page.goto(`${process.env.BASE || 'http://127.0.0.1:4173'}/?q=low`);
await page.waitForSelector('.start .play', { timeout: 40000 });
await page.waitForTimeout(800);
const play = await page.locator('.start .play').boundingBox(); // (it pulses, so locator.tap() would wait for ever)
await page.touchscreen.tap(play.x + play.width / 2, play.y + play.height / 2); // (only a tap lets the page make a sound)
await page.waitForFunction(() => { const s = window.__pup.getStage(); return s?.markers && !s.silent && !s.busy; }, null, { timeout: 40000 });
while (await page.evaluate(() => window.__pup.getStage().kind !== 'stones')) {
  await page.evaluate(() => window.__pup.game.startMission('stones'));
  await page.waitForTimeout(1500);
}
await page.waitForFunction(() => window.__pup.getStage().tappables?.some((o) => o.userData.num === 1), null, { timeout: 40000 });
await page.waitForTimeout(300);
const from = await page.evaluate(() => { const n = window.__sayLog.length, s = window.__pup.getStage(); const one = s.tappables.find((o) => o.userData.num === 1); one.userData.onTap(one); return n; });
await page.waitForTimeout(6000);
const said = await page.evaluate((n) => window.__sayLog.slice(n), from);
console.log(JSON.stringify(said));
const askedOneAgain = said.slice(said.findIndex((x) => /^(Tak|Brawo|Super)! Jeden!/.test(x)) + 1).some((x) => /numer(u)? jeden|Zacznij od|jedynki/.test(x));
console.log(askedOneAgain ? 'FAIL: stone 1 was asked for again after she tapped it' : 'ok: after "Jeden!" the next line is about stone 2');

const at = await page.evaluate(() => {
  const s = window.__pup.getStage(), two = s.tappables.find((o) => o.userData.num === 2);
  const v = two.getWorldPosition(two.position.clone()).project(window.__pup.camera);
  const still = s.girl.position.clone();
  const watch = () => {
    if (window.__time.tap && Math.hypot(s.girl.position.x - still.x, s.girl.position.z - still.z) > 0.001) window.__time.move = performance.now();
    else requestAnimationFrame(watch);
  };
  watch();
  window.__timing = true;
  return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
});
await page.touchscreen.tap(at.x, at.y);
await page.waitForTimeout(1000);
const ms = await page.evaluate(() => ({ sound: window.__time.sound - window.__time.tap, move: window.__time.move - window.__time.tap }));
console.log(`tap to first sound ${ms.sound.toFixed(1)} ms, to first movement ${ms.move.toFixed(1)} ms`);
await browser.close();
