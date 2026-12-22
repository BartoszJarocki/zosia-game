// frame-cost.mjs <place>[:level]... : milliseconds one frame costs at a place, per graphics tier, waiting for the GPU
// to finish. The game's loop is stopped and frames are drawn back to back, so the screen's refresh does not cap it.
//   places   island, space, sea or a mission's name (cones, jupiter, comet:5)
//   --base   a dev server (npx vite), default http://localhost:5173
//   --head   a second one to compare with: the two sides are measured in turn, and head/base printed
//   --size   1366x1024   --dpr 2   --tiers high,medium,low (also sharp; a side without a tier sits it out)   --runs 7 (per side)
// The sides take turns to go first. The table is the median and range of the runs, in ms per frame. gpu ms is the GPU's
// own time for one frame, by timer query: the total hides it where the processor takes longer. n/a without the extension.
import { parseArgs } from 'node:util';
import { browserFor, openGame, goTo } from './dev-game.mjs';

const { values: opt, positionals: places } = parseArgs({
  allowPositionals: true,
  options: {
    base: { type: 'string', default: 'http://localhost:5173' }, head: { type: 'string' },
    size: { type: 'string', default: '1366x1024' }, dpr: { type: 'string', default: '2' },
    tiers: { type: 'string', default: 'high,medium,low' }, runs: { type: 'string', default: '7' },
  },
});
if (!places.length) { console.error('usage: node tools/playtest/frame-cost.mjs <place>[:level]... [--base url] [--head url]'); process.exit(2); }
const [width, height] = opt.size.split('x').map(Number);
const dpr = Number(opt.dpr), runs = Number(opt.runs), tiers = opt.tiers.split(',');
const sides = [['base', opt.base], ...(opt.head ? [['head', opt.head]] : [])];

/**
 * Both sides build the same scene: scenes lay themselves out with Math.random. three.js makes its ids with it too, so
 * they get a stream of their own, or a side that makes more objects would lay out everything after them elsewhere.
 */
const seed = () => {
  const stream = (x) => () => (x = (x * 1664525 + 1013904223) % 4294967296) / 4294967296;
  const layout = stream(7), ids = stream(8);
  Math.random = () => (new Error().stack.includes('generateUUID') ? ids() : layout()); // (needs the dev server: its names are not minified)
};

const stopLoop = () => import('/src/engine.js').then(({ renderer }) => renderer.setAnimationLoop(null));
const measure = (page, tier) => page.evaluate(async (tier) => {
  const { renderer, post, getStage } = await import('/src/engine.js');
  const { QUALITY } = await import('/src/fx/quality.js');
  if (!QUALITY[tier]) return null;
  const FRAMES = tier === 'low' || tier === 'sharp' ? 600 : 60; // (a frame without effects is a few ms at most: too few would time mostly noise)
  const gl = renderer.getContext(), pixel = new Uint8Array(4), stage = getStage();
  const finish = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  if (post.quality !== tier) { post.quality = tier; post.build(); }
  let t = 1000;
  const frame = () => { t += 1 / 60; stage.update(1 / 60, t); post.render(1 / 60, false); };
  for (let i = 0; i < 4; i++) frame();
  finish();
  renderer.info.autoReset = false;
  renderer.info.reset();
  const from = performance.now();
  for (let i = 0; i < FRAMES; i++) frame();
  const submitted = performance.now();
  finish();
  const done = performance.now();
  const calls = Math.round(renderer.info.render.calls / FRAMES);
  renderer.info.autoReset = true;
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  let gpuMs = null;
  if (timer) {
    gl.getParameter(timer.GPU_DISJOINT_EXT); // (reading it clears it)
    const queries = [];
    for (let i = 0; i < 40; i++) {
      const query = gl.createQuery();
      gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
      frame();
      finish(); // (inside the query, so the canvas's own resolve is counted)
      gl.endQuery(timer.TIME_ELAPSED_EXT);
      queries.push(query);
    }
    const ready = () => gl.getQueryParameter(queries.at(-1), gl.QUERY_RESULT_AVAILABLE);
    for (let i = 0; i < 1000 && !ready(); i++) await new Promise((resolve) => setTimeout(resolve, 2));
    if (ready() && !gl.getParameter(timer.GPU_DISJOINT_EXT)) {
      gpuMs = queries.map((query) => gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6).sort((a, b) => a - b)[queries.length >> 1];
    }
    queries.forEach((query) => gl.deleteQuery(query));
  }
  return { ms: (done - from) / FRAMES, cpu: (submitted - from) / FRAMES, gpuMs, calls, buffer: `${gl.drawingBufferWidth}x${gl.drawingBufferHeight}`, gpu: gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER) };
}, tier);

const median = (xs) => { const s = [...xs].sort((a, b) => a - b), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };

const browser = await browserFor();
const errors = [];
let gpu = null;
console.log(`${width}x${height} at ${dpr}, ${runs} runs per side${sides.map(([n, url]) => `, ${n} ${url}`).join('')}`);
console.log(['place', 'tier', 'side', 'median ms', 'range ms', 'cpu ms', 'gpu ms', 'draw calls', 'drawn at'].join('\t'));
for (const spec of places) {
  const [place, level] = spec.split(':');
  const open = [];
  for (const [name, url] of sides) {
    const game = await openGame(browser, url, { q: 'high', width, height, dpr, init: seed });
    if (level) await game.page.evaluate(async ([k, n]) => (await import('/src/progress.js')).dev.setLevel(k, n), [place, Number(level)]);
    await goTo(game.page, place);
    // a mission's opening can run for seconds before its choices are on screen
    await game.page.waitForFunction(() => { const s = window.__pup.getStage(); return !s.learn || s.learn.current; }, null, { timeout: 40000 });
    await game.page.waitForTimeout(3000); // (the camera arrives and the props finish dropping in)
    await game.page.evaluate(stopLoop);
    open.push({ name, ...game });
  }
  for (const tier of tiers) {
    const got = open.map(() => []);
    const has = (i) => got[i].every(Boolean);
    for (let r = 0; r < runs; r++) {
      const order = r % 2 ? [...open.keys()].reverse() : [...open.keys()];
      for (const i of order) got[i].push(await measure(open[i].page, tier));
    }
    open.forEach(({ name }, i) => {
      if (!has(i)) return console.log([spec, tier, name, 'no such tier'].join('\t'));
      const ms = got[i].map((x) => x.ms), last = got[i].at(-1);
      gpu = last.gpu;
      const timed = got[i].map((x) => x.gpuMs).filter((x) => x !== null);
      console.log([spec, tier, name, median(ms).toFixed(2), `${Math.min(...ms).toFixed(2)}-${Math.max(...ms).toFixed(2)}`, median(got[i].map((x) => x.cpu)).toFixed(2), timed.length ? median(timed).toFixed(2) : 'n/a', last.calls, last.buffer].join('\t'));
    });
    if (open.length === 2 && has(0) && has(1)) console.log([spec, tier, 'head/base', `${(100 * median(got[1].map((x) => x.ms)) / median(got[0].map((x) => x.ms))).toFixed(1)}%`].join('\t'));
  }
  for (const game of open) { errors.push(...game.errors); await game.context.close(); }
}
console.log(`GPU: ${gpu}`);
if (errors.length) console.log(`page errors: ${errors.slice(0, 5).join(' | ')}`);
await browser.close();
process.exit(errors.length ? 1 : 0);
