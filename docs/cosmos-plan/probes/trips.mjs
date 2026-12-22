// trips.mjs <space|sea> : times the island -> map trip (first and later), then stop -> visit -> game.
import { open } from './lib.mjs';

const [area = 'space'] = process.argv.slice(2);
const { browser, page, errors } = await open('high');
const t = () => Date.now();
const S = () => page.evaluate(() => { const s = window.__pup.getStage(); return { kind: s.kind, area: s.area, state: s.state, busy: s.busy, q: Boolean(s.learn?.current), start: Boolean(document.querySelector('.rocket-start, .boat-horn')), moving: Boolean(s.cameraMove), island: Boolean(s.markers) }; });
const until = async (pred, ms = 40000) => { const end = t() + ms; for (;;) { const s = await S(); if (pred(s)) return s; if (t() > end) throw new Error('timeout ' + JSON.stringify(s)); await page.waitForTimeout(100); } };
const tapEl = async (sel) => { const b = await page.locator(sel).first().boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); };
const tapWorld = async (expr) => { const p = await page.evaluate((e) => { const s = window.__pup.getStage(); const o = eval(e); const v = o.getWorldPosition(o.position.clone()); v.project(window.__pup.camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; }, expr); await page.touchscreen.tap(p.x, p.y); return p; };
await until((s) => s.island && !s.busy);
await page.waitForTimeout(500);

for (const pass of ['first', 'later']) {
  const t0 = t();
  await tapWorld(area === 'space' ? 's.markers.rocket.marker' : 's.markers.harbour.marker');
  await until((s) => s.start);
  const tStart = t();
  await tapEl('.rocket-start, .boat-horn');
  await until((s) => s.area === area && s.state === 'waiting' && !s.moving && !s.island);
  console.log(`${area} ${pass} trip: tap island -> START offered ${((tStart - t0) / 1000).toFixed(1)}s; START -> map ready ${((t() - tStart) / 1000).toFixed(1)}s`);
  await page.waitForTimeout(1200);
  if (pass === 'first') {
    // a stop with a game: tap, time until she can act there
    const stop = area === 'space' ? 'mars' : 'lighthouse';
    const t1 = t();
    await tapWorld(`s.bodies.${stop}`);
    if (area === 'space') {
      await until((s) => s.state === 'visiting');
      await page.waitForSelector('.space-play', { timeout: 20000 });
      console.log(`  tap ${stop} -> visit HUD ${((t() - t1) / 1000).toFixed(1)}s`);
      await page.screenshot({ path: new URL('./shots/visit-mars.png', import.meta.url).pathname, scale: 'css' });
      const t2 = t(); await tapEl('.space-play');
      await until((s) => s.q);
      console.log(`  Play -> first question ${((t() - t2) / 1000).toFixed(1)}s`);
    } else {
      await until((s) => s.q);
      console.log(`  tap ${stop} -> first question ${((t() - t1) / 1000).toFixed(1)}s`);
    }
    await page.evaluate(() => window.__pup.game.hub());
  } else await page.evaluate(() => window.__pup.game.hub());
  await until((s) => s.island && !s.busy);
  await page.waitForTimeout(800);
}
if (errors.length) console.log('errors', errors.slice(0, 5));
await browser.close();
