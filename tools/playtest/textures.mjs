// textures.mjs <place>... : textures still on the GPU after two numbers of visits to a place (2 and 8), and where
// the canvases of the extra ones were made. Fails (exit 1) when a place grows by more than 2 between the two.
//   places: space, sea or a mission's name. env: BASE, a dev server (npx vite), default http://localhost:5173
//   --visits 2,8   the two visits to compare
import { parseArgs } from 'node:util';
import { browserFor, openGame, goTo } from './dev-game.mjs';

const { values: opt, positionals: places } = parseArgs({ allowPositionals: true, options: { visits: { type: 'string', default: '2,8' } } });
const [first, last] = opt.visits.split(',').map(Number);
if (!places.length || !(first >= 1 && last > first)) { console.error('usage: node tools/playtest/textures.mjs <place>... [--visits 2,8]'); process.exit(2); }
const BASE = process.env.BASE || 'http://localhost:5173';

const watchTextures = () => {
  const frames = () => new Error().stack.split('\n').filter((l) => /\/src\//.test(l));
  const site = () => (frames().find((l) => !/space-art\.js.*paint|eval/.test(l)) || '?').replace(/.*\/src\//, '').replace(/\?[^:]*/, '').replace(/\)$/, '');
  const create = document.createElement.bind(document);
  document.createElement = (tag, ...a) => {
    const e = create(tag, ...a);
    if (tag === 'canvas') e.__site = `${site()} < ${frames().slice(1, 3).map((l) => l.trim().split(' ')[1]).join(' < ')}`;
    return e;
  };
  const G = WebGL2RenderingContext.prototype, live = (window.__live = new Map());
  let bound = null;
  const bind = G.bindTexture;
  G.bindTexture = function (target, texture) { bound = texture; return bind.call(this, target, texture); };
  for (const m of ['texImage2D', 'texSubImage2D']) {
    const upload = G[m];
    G[m] = function (...a) {
      const c = a.at(-1);
      if (c instanceof HTMLCanvasElement && bound) live.set(bound, `${c.width}x${c.height} ${c.__site || 'before-hook'}`);
      return upload.apply(this, a);
    };
  }
  const drop = G.deleteTexture;
  G.deleteTexture = function (texture) { live.delete(texture); return drop.call(this, texture); };
};

const browser = await browserFor();
let failed = false;
for (const place of places) {
  const { context, page, errors } = await openGame(browser, BASE, { q: 'medium', width: 1366, height: 1024, dpr: 2, init: watchTextures });
  const count = () => page.evaluate(async () => {
    const { renderer } = await import('/src/engine.js');
    const sites = {};
    for (const s of window.__live.values()) sites[s] = (sites[s] || 0) + 1;
    return { textures: renderer.info.memory.textures, sites };
  });
  const visit = async () => {
    await goTo(page, place);
    await page.waitForTimeout(1300);
    await page.evaluate(() => window.__pup.game.hub());
    await page.waitForFunction(() => window.__pup.getStage().markers);
    await page.waitForTimeout(900);
  };
  for (let i = 0; i < first; i++) await visit();
  const before = await count();
  for (let i = first; i < last; i++) await visit();
  const after = await count();
  const growth = after.textures - before.textures;
  if (growth > 2) failed = true;
  console.log(`${place}: ${before.textures} textures after visit ${first}, ${after.textures} after visit ${last}, growth ${growth}${growth > 2 ? ' FAIL' : ''}`);
  for (const [site, n] of Object.entries(after.sites)) if (n - (before.sites[site] || 0) > 1) console.log(`  +${n - (before.sites[site] || 0)} ${site}`);
  if (errors.length) { failed = true; console.log(`  page errors: ${errors.slice(0, 5).join(' | ')}`); }
  await context.close();
}
await browser.close();
process.exit(failed ? 1 : 0);
