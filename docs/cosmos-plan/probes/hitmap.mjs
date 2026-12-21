// hitmap.mjs <landscape|portrait> <scene[,scene]> : for each scene, replays the engine's tap rule
// (engine.js pointerdown: raycast, real thing beats tap zone, else stray radius) on an 8 px grid,
// writes per-target area/bbox to hit/<scene>-<o>.json and a painted screenshot next to it.
import { mkdirSync, writeFileSync } from 'node:fs';
import { open, go } from './lib.mjs';

const [orient = 'landscape', list = 'island'] = process.argv.slice(2);
const W = orient === 'portrait' ? 820 : 1180, H = orient === 'portrait' ? 1180 : 820;
const OUT = new URL('./hit/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const { browser, page, errors } = await open('high');
await page.setViewportSize({ width: W, height: H });
await page.waitForTimeout(600);

const measure = () => page.evaluate(async () => {
  const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/deps\/three\.js/.test(n));
  const THREE = await import(url);
  const { strayTarget, STRAY } = await import('/src/input/stray.js');
  const s = window.__pup.getStage(), cam = window.__pup.camera;
  const canvas = document.querySelector('canvas');
  const rect = canvas.getBoundingClientRect();
  const ray = new THREE.Raycaster(), tmp = new THREE.Vector3();
  const find = (o) => { while (o) { if (o.userData.onTap) return o; o = o.parent; } return null; };
  const live = s.tappables.filter((o) => o.visible);
  const spots = live.map((o) => {
    o.getWorldPosition(tmp); tmp.y += (o.userData.tapHeight ?? 0.8) * o.scale.y; tmp.project(cam);
    return { x: (tmp.x + 1) / 2 * rect.width, y: (1 - tmp.y) / 2 * rect.height, target: o, directOnly: o.userData.directOnly };
  });
  const names = new Map();
  const label = (o) => {
    if (names.has(o)) return names.get(o);
    const u = o.userData;
    let n = u.letter ?? u.word ?? u.num ?? u.choice ?? u.place ?? u.kind ?? u.shape ?? u.color ?? null;
    if (s.markers) {
      for (const [k, m] of Object.entries(s.markers)) if (m.marker === o) n = `${k}:star`;
      for (const [k] of Object.entries(s.markers)) { const m = s.markers[k].marker; if (o.userData.zone && Math.hypot(o.position.x - m.position.x, o.position.z - m.position.z) < 6 && n === null) n = `${k}:zone`; }
      if (o === s.truck) n = 'truck'; if (o === s.pup) n = 'chase'; if (o === s.girl) n = 'girl';
    }
    if (s.bodies) for (const [k, g] of Object.entries(s.bodies)) if (g === o) n = k;
    if (o === s.pup) n = 'chase';
    if (o === s.girl) n = 'girl';
    if (n === null) n = (u.drag ? 'drag' : u.jumper ? 'jumper' : u.pebble ? 'pebble' : u.done ? 'done' : u.zone ? 'zone' : 'obj');
    n = String(n);
    const same = [...names.values()].filter((x) => x === n || x.startsWith(n + '#')).length;
    names.set(o, same ? `${n}#${same + 1}` : n);
    return names.get(o);
  };
  const stats = {}, cells = [];
  const STEP = 8;
  for (let y = STEP / 2; y < innerHeight; y += STEP) for (let x = STEP / 2; x < innerWidth; x += STEP) {
    const top = document.elementFromPoint(x, y);
    let id = null, stray = false;
    if (top && top !== canvas) {
      const b = top.closest('button, .shelf, .lift');
      if (b) id = 'html:' + (b.getAttribute('aria-label') || b.className).toString().slice(0, 24);
    } else {
      ray.setFromCamera({ x: ((x - rect.left) / rect.width) * 2 - 1, y: -((y - rect.top) / rect.height) * 2 + 1 }, cam);
      const hits = ray.intersectObjects(live, true).map((h) => find(h.object)).filter(Boolean);
      let t = hits.find((o) => !o.userData.zone) || hits[0] || null;
      if (!t) { t = strayTarget(spots, { x, y }, Math.min(rect.width, rect.height), s.stray); stray = Boolean(t); }
      if (t) id = label(t);
    }
    if (!id) continue;
    const a = (stats[id] ||= { direct: 0, stray: 0, x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 });
    a[stray ? 'stray' : 'direct'] += STEP * STEP;
    if (!stray) { a.x0 = Math.min(a.x0, x - 4); a.x1 = Math.max(a.x1, x + 4); a.y0 = Math.min(a.y0, y - 4); a.y1 = Math.max(a.y1, y + 4); }
    cells.push([x, y, id, stray]);
  }
  const cv = document.createElement('canvas');
  cv.id = 'hitpaint'; cv.width = innerWidth; cv.height = innerHeight;
  cv.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:9999';
  const c = cv.getContext('2d');
  const ids = Object.keys(stats);
  for (const [x, y, id, stray] of cells) { c.fillStyle = `hsla(${(ids.indexOf(id) * 67) % 360},95%,50%,${stray ? 0.18 : 0.45})`; c.fillRect(x - 4, y - 4, 8, 8); }
  c.font = '600 14px sans-serif'; c.fillStyle = '#000'; c.strokeStyle = '#fff'; c.lineWidth = 3;
  for (const id of ids) { const a = stats[id]; if (a.x1 < 0) continue; const tx = (a.x0 + a.x1) / 2 - 20, ty = (a.y0 + a.y1) / 2; c.strokeText(id, tx, ty); c.fillText(id, tx, ty); }
  document.body.append(cv);
  const out = {};
  for (const [id, a] of Object.entries(stats)) out[id] = a.x1 < 0 ? { strayOnly: a.stray } : { w: a.x1 - a.x0, h: a.y1 - a.y0, area: a.direct, stray: a.stray, cx: Math.round((a.x0 + a.x1) / 2), cy: Math.round((a.y0 + a.y1) / 2) };
  const tappableNames = live.map(label);
  return { targets: out, unreachable: tappableNames.filter((n) => !out[n]), stage: s.kind || s.area };
});

for (const scene of list.split(',')) {
  try {
    await page.evaluate(() => document.getElementById('hitpaint')?.remove());
    if (scene === 'island') {
      await page.evaluate(() => window.__pup.game.hub());
      await page.waitForFunction(() => { const s = window.__pup.getStage(); return s?.markers && !s.busy; }, null, { timeout: 30000 });
      await page.waitForTimeout(3000);
    } else if (scene === 'space' || scene === 'sea') {
      await go(page, scene);
      await page.waitForTimeout(3500);
    } else {
      await page.evaluate((k) => window.__pup.game.startMission(k), scene);
      await page.waitForFunction((k) => { const s = window.__pup.getStage(); return s?.kind === k && s.learn?.current; }, scene, { timeout: 30000 });
      // wait past a quick look / jumps, until something can be answered
      await page.waitForTimeout(['mercury', 'moon', 'blackhole', 'lighthouse', 'counting'].includes(scene) ? 7000 : 2600);
    }
    const res = await measure();
    await page.screenshot({ path: `${OUT}${scene}-${orient}.png`, scale: 'css' });
    writeFileSync(`${OUT}${scene}-${orient}.json`, JSON.stringify(res, null, 1));
    const small = Object.entries(res.targets).filter(([, t]) => t.w && Math.min(t.w, t.h) < 90).map(([n, t]) => `${n} ${t.w}x${t.h}`);
    console.log(`${scene} ${orient}: ${Object.keys(res.targets).length} targets; under 90px: ${small.join(', ') || 'none'}; unreachable: ${res.unreachable.join(',') || 'none'}`);
  } catch (e) { console.log(`${scene} ${orient}: FAILED ${e.message.split('\n')[0]}`); }
}
if (errors.length) console.log('page errors', errors.slice(0, 5));
await browser.close();
