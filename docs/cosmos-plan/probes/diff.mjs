import { createRequire } from 'node:module'; import { readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const b = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' }); const p = await b.newPage();
const u = (n) => 'data:image/png;base64,' + readFileSync(`shots/msaa-${n}.png`).toString('base64');
for (const n of ['s4-scene-only', 's2', 's0']) console.log(n, await p.evaluate(async ([a, c]) => { const px = async (s) => { const i = new Image(); i.src = s; await i.decode(); const k = new OffscreenCanvas(i.width, i.height).getContext('2d'); k.drawImage(i, 0, 0); return k.getImageData(0, 0, i.width, i.height).data; }; const A = await px(a), C = await px(c); let d = 0, big = 0; for (let i = 0; i < A.length; i += 4) { const m = Math.max(Math.abs(A[i] - C[i]), Math.abs(A[i + 1] - C[i + 1]), Math.abs(A[i + 2] - C[i + 2])); d += m; if (m > 16) big++; } const N = A.length / 4; return { meanDiff: +(d / N).toFixed(3), pctOver16: +(100 * big / N).toFixed(3) }; }, [u('s4'), u(n)]));
await b.close();
