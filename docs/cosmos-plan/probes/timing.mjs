import { open, go } from './lib.mjs';
import { writeFileSync } from 'node:fs';
const { browser, page, errors } = await open('high');
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const out = [];
for (const s of ['island', 'cones', 'letters', 'space', 'jupiter']) {
  await go(page, s); await page.waitForTimeout(1500);
  const r = await page.evaluate(async () => {
    const { renderer, post, getStage } = await import('/src/engine.js');
    renderer.setAnimationLoop(null);
    const gl = renderer.getContext(), px = new Uint8Array(4), st = getStage(), opts = { ...post.opts };
    const V = {
      high: () => {}, medium: () => {}, low: () => {},
      'high-noShadowPass': () => { renderer.shadowMap.autoUpdate = false; },
      'high-noBloom': () => { post.opts.bloom = () => false; },
      'high-noTilt': () => { if (post.tiltH) post.tiltH.enabled = post.tiltV.enabled = false; },
      'high-noMSAA': () => { for (const t of [post.composer.renderTarget1, post.composer.renderTarget2]) { t.dispose(); t.samples = 0; } },
    };
    const res = {}; let t = performance.now() / 1000;
    for (let rep = 0; rep < 5; rep++) for (const [name, f] of Object.entries(V)) {
      renderer.shadowMap.autoUpdate = true; post.opts = { ...opts };
      post.quality = name.split('-')[0]; post.build(); f();
      const frame = () => { t += 1 / 60; st.update(1 / 60, t); post.render(1 / 60, false); };
      for (let i = 0; i < 4; i++) frame(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const a = performance.now(); for (let i = 0; i < 20; i++) frame(); const b = performance.now();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const c = performance.now();
      (res[name] ||= []).push([(b - a) / 20, (c - a) / 20]);
    }
    renderer.shadowMap.autoUpdate = true; post.opts = opts; post.quality = 'high'; post.build();
    // restore the loop by reload in the next scene
    return res;
  });
  for (const [v, a] of Object.entries(r)) { const tot = a.map((x) => x[1]); out.push({ scene: s, v, cpu: +med(a.map((x) => x[0])).toFixed(2), total: +med(tot).toFixed(2), min: +Math.min(...tot).toFixed(2), max: +Math.max(...tot).toFixed(2) }); }
  await page.evaluate(async () => { const { renderer } = await import('/src/engine.js'); void renderer; });
  if (s !== 'jupiter') { await page.reload(); await page.waitForSelector('.start .play'); await page.waitForTimeout(500); const b = await page.locator('.start .play').boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await page.waitForFunction(() => { const s = window.__pup.getStage(); return s?.markers && !s.silent && !s.busy; }, null, { timeout: 30000 }); }
}
writeFileSync('timing.json', JSON.stringify(out, null, 1));
for (const r of out) console.log(Object.values(r).join('\t')); console.log('errors', errors);
await browser.close();
