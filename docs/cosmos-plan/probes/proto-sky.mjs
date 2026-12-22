import { open, go } from './lib.mjs';
const { browser, page, errors } = await open('high');
for (const k of process.argv.slice(2)) {
  await go(page, k); await page.waitForTimeout(7500);
  await page.screenshot({ path: `shots/now-${k}.jpg`, type: 'jpeg', quality: 75, scale: 'css' });
  const info = await page.evaluate(async (k) => {
    const { starField, surface } = await import('/src/world/space-art.js'); const { getStage } = await import('/src/engine.js');
    const s = getStage(), out = []; s.scene.background = starField(); s.scene.fog = null;
    let big = null; s.scene.traverse((o) => { if (o.isMesh && o.geometry.type === 'SphereGeometry') { o.geometry.computeBoundingSphere(); const r = o.geometry.boundingSphere.radius * o.getWorldScale(o.position.clone()).x; out.push([o.geometry.type, +r.toFixed(2), !!o.material.map]); if (o.material.map && (!big || r > big.r)) big = { o, r }; } });
    if (big && ['jupiter', 'venus', 'saturn'].includes(k)) { big.o.material = big.o.material.clone(); big.o.material.map = surface(k); big.o.material.color.set('#fff'); big.o.material.needsUpdate = true; }
    return { bg: 'swapped', out: out.slice(0, 5), calls: __perf.calls };
  }, k);
  await page.waitForTimeout(400); await page.screenshot({ path: `shots/proto-${k}.jpg`, type: 'jpeg', quality: 75, scale: 'css' });
  console.log(k, JSON.stringify(info), 'after', await page.evaluate(() => __perf.calls));
}
console.log(errors); await browser.close();
