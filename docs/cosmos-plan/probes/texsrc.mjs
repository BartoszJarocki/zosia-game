import { createRequire } from 'node:module';
import { open, go } from './lib.mjs';
const scene = process.argv[2];
const { browser, page } = await open('medium');
await page.evaluate(() => {
  const site = () => (new Error().stack.split('\n').find((l) => /\/src\//.test(l) && !/space-art\.js.*paint|eval/.test(l)) || '?').replace(/.*\/src\//, '').replace(/\?[^:]*/, '').replace(/\)$/, '');
  const ce = document.createElement.bind(document); document.createElement = (t, ...a) => { const e = ce(t, ...a); if (t === 'canvas') e.__s = site() + ' < ' + new Error().stack.split('\n').filter((l) => /\/src\//.test(l)).slice(1, 3).map((l) => l.trim().split(' ')[1]).join(' < '); return e; };
  const G = WebGL2RenderingContext.prototype, live = (window.__live = new Map()); let bound = null;
  const bt = G.bindTexture; G.bindTexture = function (t, x) { bound = x; return bt.call(this, t, x); };
  for (const m of ['texImage2D', 'texSubImage2D']) { const f = G[m]; G[m] = function (...a) { const c = a.at(-1); if (c instanceof HTMLCanvasElement && bound) live.set(bound, `${c.width}x${c.height} ${c.__s || 'before-hook'}`); return f.apply(this, a); }; }
  const dt = G.deleteTexture; G.deleteTexture = function (x) { live.delete(x); return dt.call(this, x); };
});
const snap = () => page.evaluate(async () => { const { renderer } = await import('/src/engine.js'); const m = {}; for (const s of window.__live.values()) m[s] = (m[s] || 0) + 1; return { n: renderer.info.memory.textures, m }; });
const cyc = async () => { await go(page, scene); await page.waitForTimeout(1300); await page.evaluate(() => window.__pup.game.hub()); await page.waitForFunction(() => window.__pup.getStage().markers); await page.waitForTimeout(900); };
await cyc(); await cyc(); const a = await snap(); for (let i = 0; i < 6; i++) await cyc(); const b = await snap();
console.log(`== ${scene}: textures ${a.n} -> ${b.n} over 6 visits`); for (const [k, v] of Object.entries(b.m)) if (v - (a.m[k] || 0) > 1) console.log(`  +${v - (a.m[k] || 0)} ${k}`);
await browser.close();
