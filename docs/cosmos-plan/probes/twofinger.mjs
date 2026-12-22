// twofinger.mjs : (1) hold a finger on one Treat House treat, tap another with a second finger;
// (2) tap the celebration's home button the instant it appears.
import { open } from './lib.mjs';
const { browser, page, errors } = await open('high');
await page.evaluate(() => window.__pup.game.startMission('counting'));
const bones = () => page.evaluate(() => { const s = window.__pup.getStage(); return s.tappables.filter((o) => o.userData.drag).map((o) => { const v = o.getWorldPosition(o.position.clone()); v.y += 0.2; v.project(window.__pup.camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; }); });
let b = [];
for (let i = 0; i < 12 && b.length < 2; i++) {
  await page.waitForTimeout(i ? 1000 : 3000);
  if (i) await page.evaluate(() => window.__pup.game.startMission('counting'));
  await page.waitForTimeout(3500);
  b = await bones();
}
console.log('draggable treats', b.length);
await page.waitForTimeout(1500);
b = await bones();
if (b.length >= 2) {
  const cdp = await page.context().newCDPSession(page);
  const far = b.sort((p, q) => p.x - q.x), a = far[0], c = far.at(-1);
  const before = (await bones()).length;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...a, id: 1 }] });
  await page.waitForTimeout(200);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...a, id: 1 }, { ...c, id: 2 }] });
  await page.waitForTimeout(100);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...a, id: 1 }] }); // (dropping id 2 from the list lifts it)
  await page.waitForTimeout(1500);
  const held = (await bones()).length;
  console.log(`second finger while first rests: treats in pile ${before} -> ${held} (first finger still down)`);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(1500);
  console.log(`after lifting the resting finger: ${(await bones()).length}`);
} else console.log('no drag round reached', b.length);
if (process.env.ONLY === 'drag') { await browser.close(); process.exit(0); }
await page.evaluate(() => window.__pup.game.startMission('letters'));
await page.waitForTimeout(2500);
for (let i = 0; i < 60; i++) {
  if (await page.locator('.celebrate').count()) break;
  await page.evaluate(() => { const s = window.__pup.getStage(); const o = s.tappables?.find((o) => o.userData.letter === s.last); if (s.learn?.current) o?.userData.onTap(o); });
  await page.waitForTimeout(200);
}
const bb = await page.locator('.celebrate .home').boundingBox();
await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
await page.waitForTimeout(1600);
console.log('tap on celebration home the moment it appears -> celebration still up:', (await page.locator('.celebrate').count()) > 0, '| button at', Math.round(bb.x), Math.round(bb.y), Math.round(bb.width));
if (errors.length) console.log(errors.slice(0, 5));
await browser.close();
