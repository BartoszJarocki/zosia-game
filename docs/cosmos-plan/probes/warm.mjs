import { open, go } from './lib.mjs';
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const res = {};
for (let i = 0; i < 3; i++) for (const arm of ['now', 'noErrorCheck', 'async']) {
  const { browser, page, errors } = await open('high'); await page.waitForTimeout(800);
  await page.evaluate(async (arm) => {
    const { renderer, post, camera } = await import('/src/engine.js');
    if (arm !== 'now') renderer.debug.checkShaderErrors = false;
    if (arm === 'async') {
      const set = post.setScene.bind(post), draw = post.render.bind(post); let ready = true;
      post.setScene = (scene, o) => { set(scene, o); ready = false; const t = performance.now(); renderer.setRenderTarget(post.composer.renderTarget1); const p = renderer.compileAsync(scene, camera); renderer.setRenderTarget(null); p.then(() => { ready = true; window.__held = Math.round(performance.now() - t); }); };
      post.render = (...a) => { if (ready) draw(...a); };
    }
  }, arm);
  await go(page, 'space'); await page.waitForTimeout(2200);
  const r = await page.evaluate(() => ({ long: window.__long.map((l) => l[1]), held: window.__held }));
  (res[arm] ||= []).push(r); if (errors.length) console.log(errors); await browser.close();
}
for (const [a, rs] of Object.entries(res)) console.log(a, 'worst task per run', rs.map((r) => Math.max(0, ...r.long)), 'median', med(rs.map((r) => Math.max(0, ...r.long))), 'all', JSON.stringify(rs));
