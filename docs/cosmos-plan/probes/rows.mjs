import { readFileSync } from 'node:fs';
const R = new URL('../../../', import.meta.url).pathname;
const { parseGame } = await import(R + 'src/levels/parse.js'); const { CONFIG } = await import(R + 'src/config.js');
const { allSegments } = await import(R + 'src/lang/pl.js'); const { ALL_LETTERS } = await import(R + 'src/levels/data.js').catch(() => ({}));
const { clipKey } = await import(R + 'src/voice-key.js');
const clips = new Set(JSON.parse(readFileSync(R + 'public/voice/manifest.json')).clips);
const md = readFileSync(R + 'GAME.md', 'utf8');
const add = { mercury: '| 6 | 4–6 | flash | numeral | 4 | 4 |', moon: '| 5 | jump, howMany | 4–9 | 4–8 | no | no | 4 |', mars: '| 6 | 9 | 4 | dots | numeral | 4 |', blackhole: '| 5 | drop, away | 4–9 | 5–7 | 2–4 | no | no | 4 |', stars: '| 7 | 4–5 | twos | numeral | 2 |', comet: '| 5 | ALL | name | 4 | 8 | 0.3–0.5 | yes | 2 |' };
const segs = (t) => { const g = parseGame(t, { childName: CONFIG.childName }); return allSegments(g.levels, ALL_LETTERS); };
const missing = (t) => segs(t).filter((s) => !clips.has(clipKey(s, CONFIG)));
console.log('today', segs(md).length, 'lines, unrecorded', missing(md).length);
for (const [k, row] of Object.entries(add)) {
  const lines = md.split('\n'), h = lines.findIndex((l) => l.startsWith('### ') && l.includes('`' + k + '`')); let i = lines.findIndex((l, n) => n > h && l.startsWith('| 1 |')); while (lines[i].startsWith('|')) i++;
  lines.splice(i, 0, row);
  try { const m = missing(lines.join('\n')); console.log(k, 'parses; new clips', m.length, m.reduce((n, s) => n + s.length, 0), 'chars', m.slice(0, 3)); } catch (e) { console.log(k, 'REJECTED', e.message.slice(0, 200)); }
}
