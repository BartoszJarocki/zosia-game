// Name Train layout check: for each word and screen, is everything on screen, are the letter blocks big enough,
// does anything hide behind the bubble? Screenshots plus a JSON report.
// usage: BASE=http://127.0.0.1:4173 node name-layout.mjs [level] [WORD,WORD… or - for the level's own] [landscape,portrait]
import { chromium } from 'playwright-core';
import { resolve } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
process.env.TMPDIR ||= `${process.env.HOME}/.cache/pup-patrol-test-tmp`;
mkdirSync(process.env.TMPDIR, { recursive: true });

const [levelArg = '5', wordsArg = levelArg === '5' ? 'ZOSIA,KOT,BERNADKA' : '-', screensArg = 'landscape,portrait'] = process.argv.slice(2);
const level = Number(levelArg);
const OUT = resolve(import.meta.dirname, process.env.OUTDIR || 'out', `name-layout-L${level}`) + '/';
mkdirSync(OUT, { recursive: true });
const SCREENS = { landscape: { width: 1180, height: 820 }, portrait: { width: 820, height: 1180 } };
const browser = await chromium.launch({
  executablePath: process.env.CHROME || (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : '/usr/bin/chromium'),
  args: ['--enable-unsafe-swiftshader'],
});
const report = [];
const base = process.env.BASE || 'http://127.0.0.1:4173';

function measure() {
  const s = window.__pup.getStage(), cam = window.__pup.camera;
  const W = innerWidth, H = innerHeight;
  const box = (o) => {
    o.updateMatrixWorld(true);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    o.traverse((c) => {
      if (!c.isMesh || !c.visible || !c.geometry || c.material?.transparent) return; // (smoke and glows don't count)
      c.geometry.computeBoundingBox();
      const b = c.geometry.boundingBox;
      for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) {
        const p = c.localToWorld(b.min.clone().set(x, y, z)).project(cam);
        const sx = (p.x + 1) / 2 * W, sy = (1 - p.y) / 2 * H;
        x0 = Math.min(x0, sx); y0 = Math.min(y0, sy); x1 = Math.max(x1, sx); y1 = Math.max(y1, sy);
      }
    });
    return { x0: Math.round(x0), y0: Math.round(y0), x1: Math.round(x1), y1: Math.round(y1), w: Math.round(x1 - x0), h: Math.round(y1 - y0) };
  };
  const inside = (b) => b.x0 >= 0 && b.y0 >= 0 && b.x1 <= W && b.y1 <= H;
  const overlap = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
  const r = document.querySelector('.bubble:not(.hidden)')?.getBoundingClientRect();
  const bubble = r ? { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom } : null;
  const girl = box(s.girl), pup = box(s.pup);
  const out = { level: s.level, word: s.word || s.trains.map((t) => t.userData.word).join('/'), mode: s.mode, W, H, minWidth: s.view.minWidth, girl, pup, heroesInside: inside(girl) && inside(pup) };
  if (s.mode === 'whose') {
    out.boards = s.trains.map((t) => ({ word: t.userData.word, ...box(t.userData.board) }));
    out.trainsInside = s.trains.every((t) => inside(box(t)));
    out.boardsUnderBubble = bubble ? out.boards.filter((b) => overlap(b, bubble) > 0).map((b) => b.word) : [];
    out.boardOverlaps = out.boards.flatMap((a, i) => out.boards.slice(i + 1).filter((b) => overlap(a, b) > 0).map((b) => `${a.word}×${b.word}`));
  } else {
    const bounds = (o) => {
      const rect = box(o);
      return { ...rect, inside: inside(rect), underBubble: bubble ? overlap(rect, bubble) : 0 };
    };
    const blocks = s.blocks.filter((b) => b.parent && (b.userData.letter || b.userData.choice))
      .map((b) => ({ letter: b.userData.letter || b.userData.choice, ...bounds(b) }));
    const train = box(s.train);
    out.active = blocks;
    out.target = s.last;
    out.pushing = Boolean(s.pushing);
    out.wagons = s.train.children.slice(1, s.train.userData.slots.length + 1).map((car, idx) => ({ idx, ...bounds(car) }));
    out.placed = s.placed?.map(({ idx, letter }) => ({ idx, letter }))
      ?? s.wagons.filter((w) => w.slot !== null).map((w) => ({ idx: w.slot, letter: w.syllable }));
    out.answers = s.answers.map((e) => e.chosen);
    if (s.card) out.card = bounds(s.card.userData.face);
    out.train = train;
    out.trainInside = inside(train);
    out.blocks = blocks.length;
    out.smallestBlock = blocks.length ? Math.min(...blocks.map((b) => Math.min(b.w, b.h))) : null;
    out.blocksInside = blocks.every(inside);
    out.trainUnderBubble = bubble ? overlap(train, bubble) : 0;
    out.blockOverlaps = blocks.flatMap((a, i) => blocks.slice(i + 1).filter((b) => overlap(a, b) > 0.15 * a.w * a.h).map((b) => `${a.letter}×${b.letter}`));
    out.heroOnBlock = blocks.filter((b) => overlap(b, girl) > 0.1 * b.w * b.h || overlap(b, pup) > 0.1 * b.w * b.h).map((b) => b.letter);
  }
  return out;
}

for (const screen of screensArg.split(',')) {
  const page = await browser.newPage({ viewport: SCREENS[screen], hasTouch: true });
  await page.goto(`${base}/#parent`);
  await page.locator('.pv-link').tap();
  const delta = level - Number(await page.locator('[data-show="name"]').textContent());
  for (let i = 0; i < Math.abs(delta); i++) await page.locator(`[data-lvl="name"][data-d="${Math.sign(delta)}"]`).tap();
  for (const word of wordsArg.split(',')) {
    await page.setViewportSize(SCREENS[screen]);
    await page.goto(`${base}/?q=${process.env.QUALITY || 'low'}#name`);
    await page.waitForFunction(() => window.__pup?.getStage()?.kind === 'name');
    await page.evaluate((w) => {
      const s = window.__pup.getStage();
      if (w === '-' || s.mode === 'whose' || s.word === w) return;
      if (s.order) s.order.sort((a, b) => Number(b === w) - Number(a === w));
      else { s.L.words = [w]; return window.__pup.game.startMission('name'); }
    }, word);
    await page.waitForFunction((word) => {
      const s = window.__pup.getStage();
      return s.learn?.isOpen && (word === '-' || s.word === word || s.mode === 'whose');
    }, word);
    await page.waitForTimeout(1700);

    const capture = async (phase) => {
      const m = await page.evaluate(measure);
      report.push({ screen, phase, ...m });
      const name = `${screen}-${m.word.replaceAll('/', '-')}${phase ? '-' + phase : ''}`;
      await page.screenshot({ path: `${OUT}${name}.png` });
      console.log(name, m.answers?.join(' ') || m.boards || '', m.blocksInside, m.trainUnderBubble);
      if (m.active) {
        const targets = [...m.active, ...m.wagons];
        if (m.card) targets.push(m.card);
        if (!m.trainInside || m.trainUnderBubble || targets.some((b) => !b.inside || b.underBubble)) process.exitCode = 1;
      }
      return m;
    };
    const tap = (b) => page.touchscreen.tap((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2);
    let state = await capture('');
    if (state.boards) continue;
    const remaining = state.wagons.length - state.placed.length;
    const turnAfter = remaining > 1 ? 1 : 0;
    for (let i = 0; i < remaining; i++) {
      if (i === turnAfter) {
        await page.setViewportSize(SCREENS[screen === 'portrait' ? 'landscape' : 'portrait']);
        await page.waitForFunction(() => window.__pup.camera.aspect === innerWidth / innerHeight);
        await page.evaluate(() => new Promise(requestAnimationFrame));
        state = await capture('turn');
        if (state.card) {
          await tap(state.card);
          await page.waitForFunction(() => window.__pup.getStage().example);
          await page.waitForTimeout(500);
          state = await capture('example');
        }
      }
      await tap(state.active.find((b) => b.letter === state.target));
      await page.waitForFunction(([n, loose]) => {
        const s = window.__pup.getStage();
        return s.answers.length === n && s.blocks.filter((b) => b.parent !== s.train).length === loose;
      }, [i + 1, state.active.length - 1]);
      state = await capture(`loaded-${i + 1}`);
    }
  }
  await page.close();
}
writeFileSync(`${OUT}report.json`, JSON.stringify(report, null, 1));
await browser.close();
