import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright-core');
export const BASE = process.env.BASE || 'http://localhost:5199';
export async function open(q = 'high') {
  const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
  const page = await (await browser.newContext({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, hasTouch: true, serviceWorkers: 'block' })).newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => { window.__long = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({ type: 'longtask', buffered: true }); });
  await page.goto(`${BASE}/?q=${q}&perf`);
  await page.waitForSelector('.start .play', { timeout: 40000 });
  await page.waitForTimeout(800);
  const b = await page.locator('.start .play').boundingBox();
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  await page.waitForFunction(() => { const s = window.__pup.getStage(); return s?.markers && !s.silent && !s.busy; }, null, { timeout: 30000 });
  return { browser, page, errors };
}
export async function go(page, scene) {
  await page.evaluate((s) => { window.__long.length = 0; const g = window.__pup.game; return s === 'island' ? null : s === 'space' || s === 'sea' ? g.map(s) : g.startMission(s); }, scene);
  await page.waitForFunction((s) => { const k = window.__pup.getStage(); return s === 'island' ? !!k.markers : s === 'space' || s === 'sea' ? k.area === s : k.kind === s; }, scene, { timeout: 15000 });
}
