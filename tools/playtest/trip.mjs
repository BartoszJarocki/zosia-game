// Takes the whole space trip with real taps, the way she would: island, rocket, countdown, START, the map, every
// stop, back to the map, and home through Earth. Saves a screenshot of each beat and prints what it measured
// (the rocket's and every stop's tap size, the map's draw calls, page errors).
// usage: BASE=http://localhost:4181 OUTDIR=trip node trip.mjs [width] [height] [quality]
import { PLACES } from '../../src/places.js';
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
process.env.TMPDIR ||= `${process.env.HOME}/.cache/pup-patrol-test-tmp`;
mkdirSync(process.env.TMPDIR, { recursive: true });

const [w = 1180, h = 820, quality = 'medium'] = process.argv.slice(2);
const OUT = new URL(`./${process.env.OUTDIR || 'trip'}/${w}x${h}/`, import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE || 'http://localhost:4181';

const mac = process.platform === 'darwin';
const graphics = mac ? ['--use-angle=metal'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const browser = await chromium.launch({
  ...(mac ? { channel: 'chrome' } : { executablePath: '/usr/bin/chromium' }),
  args: [...graphics, '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: +w, height: +h }, hasTouch: true, serviceWorkers: 'block' });
await page.addInitScript(() => { window.__sayLog = []; });
const errors = [], logs = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => logs.push(m.text()));
const report = { viewport: `${w}x${h}`, quality, beats: [], stops: {}, errors, failures: [] };
let n = 0;
const snap = async (name) => { const f = `${String(++n).padStart(2, '0')}-${name}.png`; for (let i = 0; i < 3; i++) { try { await page.screenshot({ path: OUT + f, timeout: 20000 }); break; } catch { await page.waitForTimeout(500); } } report.beats.push(f); }; // (a slow software GPU can miss one capture; the trip goes on)
const st = (fn, arg) => page.evaluate(fn, arg);
const fail = (why) => { report.failures.push(why); console.log(`FAIL ${why}`); };
// a stage exists (and says it is ready) while the paw iris still covers it; a tap then lands on the iris, so every
// wait also needs the iris open (under a software GPU the reveal takes seconds)
const until = (fn, arg, ms = 60000) => page.waitForFunction(`(${fn})(${JSON.stringify(arg ?? null)}) && !document.querySelector('.iris.on')`, null, { timeout: ms }).then(() => true, () => false);
// a finger lands on the middle of the button (the pulsing ones never count as still for Playwright's own click)
const press = async (sel) => { const b = await page.locator(sel).first().boundingBox(); if (!b) return null; await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); return b; };

await page.goto(`${BASE}/?q=${quality}&spacelog`);
await page.waitForSelector('.start .play', { timeout: 30000 });
await page.waitForTimeout(1500);
await press('.start .play');
if (!(await until(() => { const s = window.__pup?.getStage(); return s?.area === 'island' && s.markers?.rocket && !s.silent; }))) fail('the island never showed the rocket');
await page.waitForTimeout(3500);
await snap('island');

// the rocket's star, as a box on screen
const rocket = await st(() => {
  const { getStage, camera } = window.__pup;
  const m = getStage().markers.rocket.marker;
  const Vec = m.position.constructor;
  const pts = [];
  m.updateWorldMatrix(true, true);
  m.traverse((o) => { if (!o.geometry) return; o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox; for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) pts.push(new Vec(x, y, z).applyMatrix4(o.matrixWorld)); });
  const s = pts.map((p) => p.project(camera)).map((p) => [(p.x + 1) / 2 * innerWidth, (1 - p.y) / 2 * innerHeight]);
  const xs = s.map((p) => p[0]), ys = s.map((p) => p[1]);
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2, w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
});
report.rocket = { w: Math.round(rocket.w), h: Math.round(rocket.h) };
if (Math.min(rocket.w, rocket.h) < 70) fail(`the rocket's star is ${Math.round(rocket.w)}x${Math.round(rocket.h)} px, under 70`);
await page.touchscreen.tap(rocket.x, rocket.y);

const t0 = Date.now();
if (!(await until(() => document.querySelector('.rocket-start'), null, 60000))) fail('no START button within 60 s of tapping the rocket');
report.toStartMs = Date.now() - t0;
await snap('countdown-start');
const sb = await press('.rocket-start');
report.startButton = sb && { w: Math.round(sb.width), h: Math.round(sb.height) };
await page.waitForTimeout(1200);
await snap('lift-off');
if (!(await until(() => { const s = window.__pup.getStage(); return s?.kind === 'space-map' && s.state === 'waiting'; }, null, 60000))) fail('the map never reached waiting after START');
report.toMapMs = Date.now() - t0;
await page.waitForTimeout(1500);
await snap('map');
report.drawCalls = logs.filter((l) => /calls/i.test(l));
report.suggested = await st(() => window.__pup.getStage().suggested ?? null);
// what she sees, not just what she can tap: each stop's whole visible body and the parked rocket inside the screen
const seen = await st(() => {
  const { getStage, camera } = window.__pup;
  const g = getStage();
  // every vertex, since box corners land wider than round pads under a tilted camera; see-through glows fade out
  // past their edges on purpose, so only solid things count
  const box = (o) => {
    const Vec = o.position.constructor, pts = [];
    o.updateWorldMatrix(true, true);
    o.traverseVisible((m) => { if (!m.geometry || m.material?.visible === false || m.isSprite || m.isPoints || m.material?.transparent) return; const a = m.geometry.attributes.position; for (let i = 0; i < a.count; i++) pts.push(new Vec().fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld)); });
    const s = pts.map((p) => p.project(camera)).map((p) => [(p.x + 1) / 2 * innerWidth, (1 - p.y) / 2 * innerHeight]);
    return { l: Math.min(...s.map((p) => p[0])), r: Math.max(...s.map((p) => p[0])), t: Math.min(...s.map((p) => p[1])), b: Math.max(...s.map((p) => p[1])) };
  };
  return { rocket: box(g.rocket), bodies: Object.fromEntries([...Object.entries(g.bodies).map(([k, b]) => [k, box(b)]), ['road', box(g.road)]]) };
});
const inside = (b) => b.l >= 0 && b.t >= 0 && b.r <= +w && b.b <= +h;
if (!inside(seen.rocket)) fail(`the parked rocket is not fully on screen (${Math.round(seen.rocket.l)},${Math.round(seen.rocket.t)} to ${Math.round(seen.rocket.r)},${Math.round(seen.rocket.b)})`);
for (const [k, b] of Object.entries(seen.bodies)) if (!inside(b)) fail(`${k} is cut off at the screen edge`);

const stops = await st(() => window.__pup.getStage().stopsOnScreen());
for (const s of stops) report.stops[s.kind] = { d: Math.round(s.r * 2), x: Math.round(s.x), y: Math.round(s.y), onScreen: s.x - s.r >= 0 && s.y - s.r >= 0 && s.x + s.r <= +w && s.y + s.r <= +h };
for (const [k, s] of Object.entries(report.stops)) {
  if (s.d < 70) fail(`${k} tap target ${s.d} px, under 70`);
  if (!s.onScreen) fail(`${k} is not fully on screen`);
}

async function explore(kind) {
  const s = await st((k) => window.__pup.getStage().stopsOnScreen().find((x) => x.kind === k), kind);
  const t = Date.now();
  await page.touchscreen.tap(s.x, s.y);
  if (!(await until((k) => window.__pup.getStage().visiting === k && document.querySelector('.space-fact'), kind))) {
    throw new Error(`${kind}: never reached the close-up`);
  }
  report.stops[kind].flightMs = Date.now() - t;
  await snap(`visit-${kind}`);
  const fact = () => page.locator('.space-fact').innerText();
  const first = await fact();
  const body = await st(() => window.__pup.getStage().stopsOnScreen()[0]);
  await page.touchscreen.tap(body.x, body.y);
  const second = await fact();
  await press('.space-replay');
  if (await st(() => window.__sayLog.at(-1)) !== second) fail(`${kind}: replay differs from the caption`);
  await press('.space-next');
  const third = await fact();
  await press('.space-replay');
  if (new Set([first, second, third]).size !== 3 || await st(() => window.__sayLog.at(-1)) !== third) fail(`${kind}: expected three facts and a replay of the last one`);
  report.stops[kind].facts = [first, second, third];
  if (kind === 'earth') {
    await press('.planet-order [aria-current]');
    if (await st(() => window.__sayLog.at(-1)) !== 'Ziemia to trzecia planeta od Słońca.') fail('the planet order did not say where Earth is');
  }
  const game = await page.locator('.space-play').isVisible();
  if (game !== PLACES[kind].game) fail(`${kind}: wrong play button visibility`);
  return game;
}

for (const { kind } of stops.filter((s) => s.kind !== 'earth')) {
  const game = await explore(kind);
  const parked = kind === 'sun' ? 'mercury' : kind;
  if (kind === 'sun') {
    await snap('sun-to-mercury');
    await press('.space-next');
    if (!(await until(() => window.__pup.getStage().visiting === 'mercury' && document.querySelector('.space-fact')))) {
      throw new Error('the rocket after the last Sun fact did not fly to Mercury');
    }
  }
  if (game) {
    await press('.space-play');
    if (!(await until((k) => window.__pup.getStage().kind === k, kind))) throw new Error(`${kind}: the play button did not open the game`);
    report.stops[kind].game = true;
    await page.waitForTimeout(1200);
    await snap(`game-${kind}`);
    const b = await page.locator('.home').first().boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(1500);
    await page.mouse.up();
  } else {
    await press(kind === 'neptune' ? '.space-next' : '.space-back');
  }
  if (!(await until((k) => { const g = window.__pup.getStage(); return g.kind === 'space-map' && g.state === 'waiting' && g.at === k; }, parked))) {
    throw new Error(`${kind}: did not return to the map at ${parked}`);
  }
  if (game) await snap(`back-from-${kind}`);
}

// the telescope button on the map opens its game; holding home brings her back to the map
const scope = await page.locator('.space-telescope').first().boundingBox().catch(() => null);
if (!scope) fail('no telescope button on the map');
else {
  report.telescopeButton = { w: Math.round(scope.width), h: Math.round(scope.height) };
  if (Math.min(scope.width, scope.height) < 70) fail(`the telescope button is ${Math.round(scope.width)}x${Math.round(scope.height)} px, under 70`);
  await page.touchscreen.tap(scope.x + scope.width / 2, scope.y + scope.height / 2);
  if (!(await until(() => window.__pup.getStage().kind === 'telescope', null, 60000))) fail('the telescope button did not open the telescope');
  else {
    await page.waitForTimeout(4000);
    await snap('telescope');
    const b = await page.locator('.home').first().boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.waitForTimeout(1500); await page.mouse.up();
    if (!(await until(() => { const g = window.__pup.getStage(); return g.kind === 'space-map' && g.state === 'waiting'; }, null, 60000))) fail('leaving the telescope did not bring her back to the map');
    await page.waitForTimeout(1200);
  }
}

await explore('earth');
await press('.space-land');
if (!(await until(() => { const s = window.__pup.getStage(); return s?.area === 'island' && s.markers && !s.silent; }))) fail('Earth did not bring her home');
await snap('home');

writeFileSync(`${OUT}report.json`, JSON.stringify(report, null, 1));
console.log(JSON.stringify({ viewport: report.viewport, rocket: report.rocket, telescopeButton: report.telescopeButton, suggested: report.suggested, startButton: report.startButton, drawCalls: report.drawCalls, toMapMs: report.toMapMs, stops: Object.fromEntries(Object.entries(report.stops).map(([k, s]) => [k, `${s.d}px${s.flightMs ? ` ${s.flightMs}ms` : ''}`])), errors, failures: report.failures }, null, 1));
await browser.close();
process.exit(report.failures.length || errors.length ? 1 : 0);
