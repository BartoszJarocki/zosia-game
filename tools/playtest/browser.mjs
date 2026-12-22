// Every playtest script starts its browser here. CHROME names the browser, else the platform's usual one.
import { statSync } from 'node:fs';
import { chromium } from 'playwright-core';

const mac = process.platform === 'darwin';
const GL = {
  gpu: ['--use-gl=angle', mac ? '--use-angle=metal' : '--use-angle=gl-egl', '--enable-gpu', '--ignore-gpu-blocklist'],
  software: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
};

export function browserPath() {
  const path = process.env.CHROME || (mac ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : '/usr/bin/chromium');
  if (!statSync(path, { throwIfNoEntry: false })?.isFile()) throw new Error(`No browser at "${path}". Set CHROME to the path of a Chrome or Chromium executable.`);
  return path;
}

/** gl: 'gpu' or 'software'; without it the browser and `args` decide. autoplay: sound starts with no tap. */
export function launch({ gl, autoplay = false, args = [] } = {}) {
  return chromium.launch({ executablePath: browserPath(), args: [...(GL[gl] ?? []), ...(autoplay ? ['--autoplay-policy=no-user-gesture-required'] : []), ...args] });
}
