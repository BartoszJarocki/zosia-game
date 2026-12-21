import { open, go } from './lib.mjs';
const { browser, page, errors } = await open('high');
await go(page, 'cones'); await page.waitForTimeout(1500);
const r = await page.evaluate(async () => {
  const { renderer, post, getStage } = await import('/src/engine.js');
  renderer.setAnimationLoop(null);
  const gl = renderer.getContext(), px = new Uint8Array(4), st = getStage(), res = {}, shots = {}; let t = 5;
  const set = (samples, pr) => { post.quality = 'high'; post.build(); if (pr) { renderer.setPixelRatio(pr); post.composer.setPixelRatio(pr); post.resize(); } for (const x of [post.composer.renderTarget1, post.composer.renderTarget2]) { x.dispose(); x.samples = samples; } };
  // only the scene target needs samples: later passes are full-screen quads
  const V = { s4: () => set(4), s2: () => set(2), s0: () => set(0), 's4-scene-only': () => { set(0); const rp = post.renderPass, rt = post.composer.renderTarget1.clone(); rt.samples = 4; const orig = rp.render.bind(rp); rp.render = (rr, w, read, ...a) => { orig(rr, w, rt, ...a); rr.initRenderTarget(read); const p = post.composer.copyPass; p.renderToScreen = false; p.render(rr, read, rt); }; post.__rt = rt; } };
  for (let rep = 0; rep < 7; rep++) for (const [n, f] of Object.entries(V)) {
    f(); const frame = () => { st.update(0, t); post.render(0, false); };
    for (let i = 0; i < 4; i++) frame(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const a = performance.now(); for (let i = 0; i < 20; i++) frame(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    (res[n] ||= []).push((performance.now() - a) / 20);
    if (!rep) { frame(); shots[n] = renderer.domElement.toDataURL('image/png'); }
    post.__rt?.dispose(); post.__rt = null;
  }
  return { res, shots, aa: gl.getContextAttributes().antialias };
});
const { writeFileSync } = await import('node:fs');
for (const [n, a] of Object.entries(r.res)) { a.sort((x, y) => x - y); console.log(n, 'median', a[3].toFixed(2), 'range', a[0].toFixed(2), a[6].toFixed(2)); writeFileSync(`shots/msaa-${n}.png`, Buffer.from(r.shots[n].split(',')[1], 'base64')); }
console.log('canvas antialias', r.aa, errors); await browser.close();
