import { open, go } from './lib.mjs';
import { writeFileSync } from 'node:fs';
const [scene, runs = '3', prof] = process.argv.slice(2);
for (let i = 0; i < +runs; i++) {
  const { browser, page } = await open('high');
  await page.waitForTimeout(1500);
  const c = await page.context().newCDPSession(page);
  if (prof) { await c.send('Profiler.enable'); await c.send('Profiler.setSamplingInterval', { interval: 500 }); await c.send('Profiler.start'); }
  await go(page, scene); await page.waitForTimeout(2500);
  const first = await page.evaluate(() => window.__long.map((l) => l[1]));
  if (prof) {
    const { profile } = await c.send('Profiler.stop'); const self = new Map(), dt = profile.timeDeltas; const by = new Map(profile.nodes.map((n) => [n.id, n]));
    const parent = new Map(); profile.nodes.forEach((n) => (n.children || []).forEach((k) => parent.set(k, n.id)));
    const incl = new Map();
    profile.samples.forEach((id, k) => { const seen = new Set(); let n = id, leaf = true; while (n) { const f = by.get(n).callFrame, key = `${f.functionName || '(anon)'} ${f.url.split('/').pop().split('?')[0]}:${f.lineNumber + 1}`; if (leaf) { self.set(key, (self.get(key) || 0) + dt[k]); leaf = false; } if (!seen.has(key)) { incl.set(key, (incl.get(key) || 0) + dt[k]); seen.add(key); } n = parent.get(n); } });
    const top = (m) => [...m].filter(([k]) => !/^\((idle|root|program)/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 28).map(([k, v]) => `${(v / 1000).toFixed(0)}ms ${k}`).join('\n');
    console.log('SELF\n' + top(self) + '\nINCLUSIVE\n' + top(incl));
  }
  await page.evaluate(() => window.__pup.game.hub()); await page.waitForTimeout(2500);
  await go(page, scene); await page.waitForTimeout(2000);
  console.log(scene, prof ? 'profiled' : 'run ' + i, 'first', first, 'second', await page.evaluate(() => window.__long.map((l) => l[1])));
  await browser.close();
}
