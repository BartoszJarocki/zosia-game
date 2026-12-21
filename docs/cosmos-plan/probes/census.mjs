import { open, go } from './lib.mjs';
import { writeFileSync } from 'node:fs';
const [id, ...scenes] = process.argv.slice(2);
const { browser, page, errors } = await open('high');
const rows = [];
for (const s of scenes) {
  try {
    await go(page, s);
    await page.waitForTimeout(3500);
    const r = await page.evaluate(async () => {
      const { renderer } = await import('/src/engine.js');
      let m = 0, shadow = 0; const st = window.__pup.getStage();
      st.scene.traverse((o) => { if (o.isMesh) { m++; if (o.castShadow) shadow++; } });
      return { calls: window.__perf.calls, tris: window.__perf.tris, meshes: m, casters: shadow, geoms: renderer.info.memory.geometries, tex: renderer.info.memory.textures, programs: renderer.info.programs.length, tappables: st.tappables.length, long: window.__long.slice(0, 6).map((l) => l[1]) };
    });
    rows.push({ s, ...r });
    await page.screenshot({ path: `shots/${s}.jpg`, type: 'jpeg', quality: 70, scale: 'css' });
  } catch (e) { rows.push({ s, error: String(e).split('\n')[0] }); }
}
writeFileSync(`census-${id}.json`, JSON.stringify({ rows, errors }, null, 1));
for (const r of rows) console.log(JSON.stringify(r)); console.log('errors', errors);
await browser.close();
