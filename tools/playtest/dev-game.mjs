// For the probes that import the game's own modules (/src/...): they need the dev server (npx vite), not the preview.
import { launch } from './browser.mjs';

export const browserFor = () => launch({ gl: 'gpu', autoplay: true, args: ['--mute-audio'] });

/** A page with the game started and the island waiting for her. init: runs in the page before the game does. */
export async function openGame(browser, base, { q, width, height, dpr, init }) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr, hasTouch: true, serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  if (init) await page.addInitScript(init);
  await page.goto(`${base}/?q=${q}&perf`);
  await page.waitForSelector('.start .play', { timeout: 60000 });
  if (!(await page.evaluate(() => import('/src/engine.js').then(() => true, () => false)))) throw new Error(`${base} does not serve /src/: run this against \`npx vite\`, not the preview`);
  await page.waitForTimeout(800);
  const b = await page.locator('.start .play').boundingBox();
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  await page.waitForFunction(() => { const s = window.__pup.getStage(); return s?.markers && !s.silent && !s.busy; }, null, { timeout: 30000 });
  return { context, page, errors };
}

/** place: 'island', 'space', 'sea' or a mission's name. */
export async function goTo(page, place) {
  await page.evaluate((p) => { const g = window.__pup.game; return p === 'island' ? null : p === 'space' || p === 'sea' ? g.map(p) : g.startMission(p); }, place);
  await page.waitForFunction((p) => { const s = window.__pup.getStage(); return p === 'island' ? !!s.markers : p === 'space' || p === 'sea' ? s.area === p : s.kind === p; }, place, { timeout: 15000 });
}
