"""One-shot migration of the playtest scripts to launch() from tools/playtest/browser.mjs.

Each script named /usr/bin/chromium and its own GPU flags. launch() picks the browser and the flags for
the platform; each caller keeps its choice of GPU or software and its autoplay flag.
Safe to run twice: a script that no longer calls chromium.launch is left alone.
Run from the repo root: python3 tools/codemods/shared-browser-launch.py
"""
import glob
import re

AUTOPLAY = "'--autoplay-policy=no-user-gesture-required'"
GL = {
    "'--use-gl=angle', '--use-angle=gl-egl', '--enable-gpu', '--ignore-gpu-blocklist'": 'gpu',
    "'--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'": 'software',
}
PLAIN = re.compile(r"chromium\.launch\(\{ executablePath: '/usr/bin/chromium', args: \[([^\]]*)\] \}\)")

def plain(m):
    args, autoplay = m.group(1), ''
    if args.endswith(', ' + AUTOPLAY):
        args, autoplay = args[:-len(', ' + AUTOPLAY)], ', autoplay: true'
    return f"launch({{ gl: '{GL[args]}'{autoplay} }})"

# The scripts that already chose by CHROME or by platform, each replaced exactly once.
ODD = {
    'trip.mjs': ("""const mac = process.platform === 'darwin';
const graphics = mac ? ['--use-angle=metal'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const browser = await chromium.launch({
  ...(mac ? { channel: 'chrome' } : { executablePath: '/usr/bin/chromium' }),
  args: [...graphics, '--autoplay-policy=no-user-gesture-required'],
});""", """const browser = await launch({ gl: process.platform === 'darwin' ? 'gpu' : 'software', autoplay: true });"""),
    'space-audio.mjs': ("""chromium.launch(process.platform === 'darwin'
  ? { channel: 'chrome', args: ['--use-angle=metal'] }
  : { executablePath: '/usr/bin/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });""",
                        """launch({ gl: process.platform === 'darwin' ? 'gpu' : 'software' });"""),
    'map-bloom.mjs': ("""chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--enable-gpu', '--mute-audio'],
});""", """launch({ args: ['--enable-gpu', '--mute-audio'] });"""),
    'island-shots.mjs': ("""chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: process.env.CHROME ? ['--enable-unsafe-swiftshader'] : ['--use-gl=angle', '--use-angle=gl-egl', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});""", """launch(process.env.CHROME ? { args: ['--enable-unsafe-swiftshader'] } : { gl: 'gpu', autoplay: true });"""),
    'name-layout.mjs': ("""chromium.launch({
  executablePath: process.env.CHROME || (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : '/usr/bin/chromium'),
  args: ['--enable-unsafe-swiftshader'],
});""", """launch({ args: ['--enable-unsafe-swiftshader'] });"""),
    'kitten-taps.mjs': ("""chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--enable-unsafe-swiftshader'] });""",
                        """launch({ args: ['--enable-unsafe-swiftshader'] });"""),
}

changed = 0
for path in sorted(glob.glob('tools/playtest/*.mjs')):
    name = path.rsplit('/', 1)[1]
    s = open(path).read()
    if name == 'browser.mjs' or 'chromium.launch(' not in s:
        continue
    if name in ODD:
        old, new = ODD[name]
        assert s.count(old) == 1, f'{path}: the launch call is not the expected one'
        s = s.replace(old, new)
    else:
        s, n = PLAIN.subn(plain, s)
        assert n == 1, f'{path}: expected 1 plain launch call, found {n}'
    old = "import { chromium } from 'playwright-core';"
    assert s.count(old) == 1 and 'chromium.' not in s, f'{path}: chromium is still used'
    open(path, 'w').write(s.replace(old, "import { launch } from './browser.mjs';"))
    changed += 1
print(f'{changed} scripts migrated')
