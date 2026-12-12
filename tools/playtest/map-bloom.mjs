import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--enable-gpu', '--mute-audio'],
});

try {
  const page = await browser.newPage({ viewport: { width: 1180, height: 820 }, hasTouch: true, serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${process.env.BASE || 'http://localhost:4190'}/?q=medium&perf`);
  async function tap(selector) {
    const button = page.locator(selector);
    await button.waitFor();
    const box = await button.boundingBox();
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  }
  await tap('.start .play');
  const onIsland = () => page.waitForFunction(() => {
    const stage = window.__pup.getStage();
    return stage.markers && !stage.silent && !stage.busy && !document.querySelector('.iris.on');
  });
  await onIsland();

  async function effects(state) {
    const frame = await page.evaluate(() => new Promise((resolve) => {
      const stage = window.__pup.getStage();
      const scene = stage.scene;
      const after = scene.onAfterRender;
      scene.onAfterRender = function (renderer, ...args) {
        scene.onAfterRender = after;
        after.call(this, renderer, ...args);
        const sceneCalls = renderer.info.render.calls;
        const state = stage.state ?? stage.area;
        queueMicrotask(() => resolve({ state, calls: window.__perf.calls - sceneCalls }));
      };
    }));
    assert.equal(frame.state, state);
    return frame.calls;
  }

  const active = await effects('island');
  for (const [area, stop] of [['sea', 'seal'], ['space', 'sun']]) {
    await page.evaluate((area) => window.__pup.game.map(area, { launch: true }), area);
    assert.equal(await effects('launch'), active);
    await tap('.launch-hud button');
    assert.equal(await effects('launch'), active);
    await page.waitForFunction(() => window.__pup.getStage().state === 'waiting');
    const waiting = await effects('waiting');
    assert.ok(waiting > 0 && waiting < active);
    await page.evaluate((stop) => { window.__pup.getStage().tapStop(stop); }, stop);
    assert.equal(await effects('flying'), active);
    await page.waitForFunction(() => {
      const stage = window.__pup.getStage();
      return stage.state === 'visiting' && !stage.cameraMove;
    });
    assert.equal(await effects('visiting'), active);
    await page.evaluate(() => { window.__pup.getStage().backToMap(); });
    assert.equal(await effects('visiting'), active);
    await page.waitForFunction(() => window.__pup.getStage().state === 'waiting');
    assert.equal(await effects('waiting'), waiting);
    await page.evaluate(() => { window.__pup.getStage().returnHome(); });
    assert.equal(await effects('returning'), active);
    await onIsland();
    assert.equal(await effects('island'), active);
    console.log(area, { active, waiting });
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
