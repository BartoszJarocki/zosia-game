import { open, go } from './lib.mjs';
const { browser, page, errors } = await open('high');
await page.evaluate(() => { window.__aud = { n: 0, bytes: 0 }; const P = (window.AudioContext || window.webkitAudioContext).prototype, d = Object.getPrototypeOf(P).decodeAudioData || P.decodeAudioData; const w = function (b, ok, no) { return d.call(this, b, (x) => { window.__aud.n++; window.__aud.bytes += x.length * x.numberOfChannels * 4; ok?.(x); }, no); }; P.decodeAudioData = w; });
const info = () => page.evaluate(async () => { const { renderer } = await import('/src/engine.js'); return { geoms: renderer.info.memory.geometries, tex: renderer.info.memory.textures, prog: renderer.info.programs.length, audioClips: __aud.n, audioMB: +(__aud.bytes / 1e6).toFixed(1) }; });
const list = process.argv.slice(2);
for (let k = 0; k < 4; k++) { for (const s of list) { await go(page, s); await page.waitForTimeout(1800); } await page.evaluate(() => window.__pup.game.hub()); await page.waitForTimeout(2200); console.log(list.join('+'), 'cycle', k + 1, JSON.stringify(await info())); }
console.log(errors); await browser.close();
