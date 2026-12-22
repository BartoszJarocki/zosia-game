// sheet.mjs <run-dir>... : one contact sheet per run (asked / answered frames), for reviewing many levels at a glance.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from './browser.mjs';

/** The pictures in a grid, each in a width x height cell with its file name under it, saved to `out` as a JPEG. */
export async function sheet(page, files, out, { columns = 3, width = 500, height = 347, quality = 78 } = {}) {
  await page.setViewportSize({ width: columns * (width + 6), height: 200 });
  const cells = files.map((f) => `<figure><img src="data:image/${extname(f) === '.png' ? 'png' : 'jpeg'};base64,${readFileSync(f).toString('base64')}"><figcaption>${basename(f, extname(f))}</figcaption></figure>`);
  await page.setContent(`<style>
    body { margin: 0; display: grid; grid-template-columns: repeat(${columns}, ${width}px); gap: 6px; padding: 3px; background: #fff; font: 13px sans-serif; text-align: center; }
    figure { margin: 0; } img { display: block; width: ${width}px; height: ${height}px; object-fit: contain; }
  </style>${cells.join('')}`);
  await page.screenshot({ path: out, type: 'jpeg', quality, fullPage: true });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const runs = process.argv.slice(2).filter((dir) => existsSync(dir))
    .map((dir) => ({ dir, shots: readdirSync(dir).filter((f) => f.endsWith('.png') && !f.includes('start-screen')).sort().slice(0, 12) }))
    .filter((r) => r.shots.length);
  if (runs.length) {
    const browser = await launch();
    const page = await browser.newPage();
    for (const { dir, shots } of runs) await sheet(page, shots.map((f) => join(dir, f)), join(dir, 'sheet.jpg'));
    await browser.close();
  }
}
