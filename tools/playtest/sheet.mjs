// sheet.mjs <run-dir>... : one contact sheet per run (asked / answered frames), for reviewing many levels at a glance.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch } from './browser.mjs';

const runs = process.argv.slice(2).filter((dir) => existsSync(dir))
  .map((dir) => ({ dir, shots: readdirSync(dir).filter((f) => f.endsWith('.png') && !f.includes('start-screen')).sort().slice(0, 12) }))
  .filter((r) => r.shots.length);
if (runs.length) {
  const browser = await launch();
  const page = await browser.newPage({ viewport: { width: 1518, height: 200 } });
  for (const { dir, shots } of runs) {
    const cells = shots.map((f) => `<figure><img src="data:image/png;base64,${readFileSync(join(dir, f)).toString('base64')}"><figcaption>${f.slice(0, -4)}</figcaption></figure>`);
    await page.setContent(`<style>
      body { margin: 0; display: grid; grid-template-columns: repeat(3, 500px); gap: 6px; padding: 3px; background: #fff; font: 13px sans-serif; text-align: center; }
      figure { margin: 0; } img { display: block; width: 500px; height: 347px; object-fit: contain; }
    </style>${cells.join('')}`);
    await page.screenshot({ path: join(dir, 'sheet.jpg'), type: 'jpeg', quality: 78, fullPage: true });
  }
  await browser.close();
}
