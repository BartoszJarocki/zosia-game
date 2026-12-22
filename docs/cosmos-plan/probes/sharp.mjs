const T = '../../../tools/playtest/';
const { browserFor, openGame, goTo } = await import(T + 'dev-game.mjs');
const b = await browserFor();
const med = (x) => [...x].sort((a, b) => a - b)[x.length >> 1];
for (const place of ['cones', 'island', 'jupiter']) {
  const { page, context, errors } = await openGame(b, 'http://localhost:4221', { q: 'low', width: 1366, height: 1024, dpr: 2 });
  await goTo(page, place); await page.waitForTimeout(5000);
  const got = await page.evaluate(async () => {
    const { renderer, post, getStage } = await import('/src/engine.js');
    renderer.setAnimationLoop(null);
    const gl = renderer.getContext(), px = new Uint8Array(4), s = getStage();
    const fin = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const modes = [['low', 1], ['low', 1.5], ['low', 2], ['medium', 1.5]], out = {};
    for (let r = 0; r < 7; r++) for (const [q, d] of modes) {
      post.quality = q; post.build(); renderer.setPixelRatio(d); renderer.setSize(innerWidth, innerHeight);
      const n = q === 'low' ? 200 : 40; let t = 1000;
      const f = () => { t += 1 / 60; s.update(1 / 60, t); post.render(1 / 60, false); };
      for (let i = 0; i < 4; i++) f(); fin();
      const a = performance.now(); for (let i = 0; i < n; i++) f(); const c = performance.now(); fin(); const e = performance.now();
      (out[`${q}@${d}`] ||= []).push([(e - a) / n, (c - a) / n]);
    }
    return out;
  });
  for (const [k, v] of Object.entries(got)) console.log(place, k, 'total', med(v.map((x) => x[0])).toFixed(2), 'range', Math.min(...v.map((x) => x[0])).toFixed(2), Math.max(...v.map((x) => x[0])).toFixed(2), 'cpu', med(v.map((x) => x[1])).toFixed(2));
  if (place !== 'island') for (const d of [1, 2]) {
    await page.evaluate(async (d) => { const { renderer, post } = await import('/src/engine.js'); post.quality = 'low'; post.build(); renderer.setPixelRatio(d); renderer.setSize(innerWidth, innerHeight); renderer.setAnimationLoop(() => post.render(1 / 60, false)); }, d);
    await page.waitForTimeout(400); await page.screenshot({ path: `${S()}/${place}-low-${d}.png`, clip: { x: 383, y: 300, width: 600, height: 450 } });
  }
  if (errors.length) console.log('errors', errors);
  await context.close();
}
await b.close();
function S() { return '.'; }
