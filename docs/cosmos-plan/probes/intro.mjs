// intro.mjs <missions> : what can be tapped while a mission's opening line plays, on a first and a repeat visit.
import { open } from './lib.mjs';
const list = (process.argv[2] || 'mercury,lighthouse').split(',');
const { browser, page, errors } = await open('high');
for (const k of list) for (const visit of ['first', 'again']) {
  await page.evaluate((k) => window.__pup.game.startMission(k), k);
  await page.waitForFunction((k) => window.__pup.getStage()?.kind === k, k, { timeout: 20000 });
  const t0 = Date.now();
  await page.waitForTimeout(1500);
  const during = await page.evaluate(() => { const s = window.__pup.getStage(); return { tappable: s.tappables.filter((o) => o.visible).length, question: Boolean(s.learn.current) }; });
  await page.waitForFunction(() => window.__pup.getStage().learn.current, null, { timeout: 30000 });
  const opened = Date.now() - t0;
  console.log(`${k} ${visit}: at 1.5 s tappable=${during.tappable} question=${during.question}; question opens after ${(opened / 1000).toFixed(1)} s`);
  await page.waitForTimeout(500);
}
if (errors.length) console.log(errors.slice(0, 5));
await browser.close();
