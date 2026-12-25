// Reads the level tables out of GAME.md and checks them.
// Pure JS (no DOM), so the game, the voice recorder and the build check all share it.
//
// In GAME.md:
//   ## Letter sets        → a table:  | Set | Letters |
//   ### Name · `kind`     → a mission; the first table after it has one row per level.

import { parseNeeds } from './gate.js';
import { SPACE_PLACES, PLANETS, FEATURES, distractors, itemsFor } from './telescope.js';
import { SEA_QUIZ } from './binoculars.js';
import { BOATS } from './port.js';
import { ORDERS } from './stars.js';
import { SYLLABLE_MODES } from './train.js';

/** Letters whose sound can be held and heard on its own (Kitty Park "sound" levels): aaa, mmm, sss… */
export const SOUNDABLE = 'AEFHILMNORSUWZ';

/** What each mission's columns mean, their allowed values and limits (the game's capabilities). */
export const SCHEMA = {
  letters: {
    pool: { type: 'letters' },
    choices: { type: 'int', min: 2, max: 4 },
    ask: { type: 'enum', values: ['match', 'name', 'audio', 'word', 'sound'], optional: true },
    show: { type: 'enum', values: ['letter', 'picture'], optional: true }, // (older tables: letter = name, picture = word)
    similar: { type: 'bool' },
    needs: { type: 'needs', optional: true },
    rounds: { type: 'int', min: 1, max: 8, optional: true, default: 4 }, // kittens to find
  },
  balloons: {
    pool: { type: 'letters' },
    ask: { type: 'enum', values: ['match', 'audio'] }, // (match shows the letter in the bubble, audio only names it)
    targets: { type: 'int', min: 1, max: 4 },
    total: { type: 'int', min: 3, max: 9 },
    speed: { type: 'range', min: 0.1, max: 2, float: true },
    similar: { type: 'bool' },
    rounds: { type: 'int', min: 1, max: 8, optional: true, default: 3 }, // letters to pop
  },
  comet: {
    pool: { type: 'letters' },
    ask: { type: 'enum', values: ['match', 'name'] },
    targets: { type: 'int', min: 1, max: 4 },
    total: { type: 'int', min: 3, max: 8 }, // (two to a lane, four lanes)
    speed: { type: 'range', min: 0.1, max: 2, float: true },
    similar: { type: 'bool' },
    rounds: { type: 'int', min: 1, max: 8, optional: true, default: 3 }, // letters to catch
  },
  name: {
    words: { type: 'words', minLen: 2, maxLen: 8, extra: 'Y' }, // (Y only in names, e.g. RYSIEK: shown and named, never asked elsewhere)
    mode: { type: 'enum', values: ['ghost', 'word', 'missing', 'highlight', 'whose', ...SYLLABLE_MODES], optional: true },
    gaps: { type: 'int', min: 1, max: 3, optional: true, default: 2 }, // (missing: how many letters are missing)
    ghost: { type: 'bool', optional: true },                      // (older tables: ghost yes = mode ghost)
    bubble: { type: 'enum', values: ['letter', 'word'], optional: true }, // (older tables: word = mode highlight)
    extras: { type: 'int', min: 0, max: 3, optional: true, default: 0 }, // (whose: always three trains)
    similar: { type: 'bool', optional: true, default: false },
  },
  cones: {
    max: { type: 'int', min: 2, max: 10 },
    choices: { type: 'int', min: 2, max: 4 },
    bubble: { type: 'enum', values: ['both', 'numeral', 'dots', 'name'] },
    sign: { type: 'enum', values: ['both', 'numeral', 'dots'] },
    dots: { type: 'enum', values: ['line', 'dice'], optional: true, default: 'line' },
    count: { type: 'bool', optional: true, default: true }, // count the dots aloud after a right answer
    rounds: { type: 'int', min: 1, max: 8, optional: true, default: 3 }, // cones on the road
  },
  stones: {
    n: { type: 'int', min: 2, max: 9 },
    rounds: { type: 'int', min: 1, max: 6, optional: true, default: 2 }, // rivers to cross
    bubble: { type: 'enum', values: ['numeral', 'next', 'missing'] },
    choices: { type: 'int', min: 2, max: 3, optional: true, default: 2 }, // stones in each row
    foils: { type: 'enum', values: ['far', 'near'], optional: true, default: 'far' }, // the other numbers in a row (missing: the wrong stone)
  },
  counting: {
    types: { type: 'list', values: ['give', 'howMany', 'share', 'hidden', 'flash'] },
    give: { type: 'range', min: 1, max: 10 },
    howMany: { type: 'range', min: 1, max: 9, optional: true },
    share: { type: 'range', min: 2, max: 4, optional: true }, // friends at the table: Chase and kittens
    hidden: { type: 'range', min: 2, max: 4, optional: true }, // treats under the bowl in the end: some, then one more
    flash: { type: 'range', min: 1, max: 4, optional: true }, // treats seen for a moment (a die's patterns)
    auto: { type: 'bool' },
    slots: { type: 'bool', optional: true, default: true }, // ghost spots for the treats (give rounds)
    rounds: { type: 'int', min: 1, max: 8, optional: true, default: 3 }, // tasks
  },
  moon: {
    types: { type: 'list', values: ['jump', 'howMany'] },
    jump: { type: 'range', min: 1, max: 9 },
    howMany: { type: 'range', min: 1, max: 9, optional: true },
    auto: { type: 'bool' },
    slots: { type: 'bool' },
    rounds: { type: 'int', min: 1, max: 8 },
  },
  shallows: {
    mode: { type: 'enum', values: ['watch', 'guess', 'surprise'] },
    things: { type: 'enum', values: ['familiar', 'all'] },
    rounds: { type: 'int', min: 1, max: 8 },
  },
  lighthouse: {
    mode: { type: 'enum', values: ['marks', 'flashes', 'make', 'more'] },
    numbers: { type: 'range', min: 1, max: 5 },
    choices: { type: 'int', min: 2, max: 4, optional: true, default: 2 },
    rounds: { type: 'int', min: 3, max: 5 },
  },
  reef: {
    mode: { type: 'enum', values: ['see', 'hear', 'place'] },
    words: { type: 'list', values: ['na', 'pod', 'w', 'obok'] },
    choices: { type: 'int', min: 2, max: 4 },
    rounds: { type: 'int', min: 1, max: 8 },
  },
  port: {
    mode: { type: 'enum', values: ['together', 'alone', 'which'] },
    syllables: { type: 'range', min: 1, max: 3 },
    rounds: { type: 'int', min: 1, max: 8 },
  },
  stars: {
    stars: { type: 'range', min: 3, max: 7 },
    order: { type: 'enum', values: ORDERS, optional: true, default: 'up' },
    labels: { type: 'enum', values: ['both', 'numeral'] },
    rounds: { type: 'int', min: 1, max: 4, optional: true, default: 2 },
  },
  mercury: {
    craters: { type: 'range', min: 1, max: 6 },
    show: { type: 'enum', values: ['stay', 'flash'] },
    labels: { type: 'enum', values: ['both', 'numeral'] },
    choices: { type: 'int', min: 2, max: 4 },
    rounds: { type: 'int', min: 1, max: 6 },
  },
  telescope: {
    pool: { type: 'list', values: SPACE_PLACES },
    choices: { type: 'int', min: 2, max: 4 },
    ask: { type: 'enum', values: ['match', 'name', 'feature', 'order'] },
    rounds: { type: 'int', min: 1, max: 8 },
  },
  binoculars: {
    pool: { type: 'list', values: SEA_QUIZ.places },
    choices: { type: 'int', min: 2, max: 4 },
    ask: { type: 'enum', values: ['match', 'name', 'feature'] },
    rounds: { type: 'int', min: 1, max: 8 },
  },
  mars: {
    max: { type: 'int', min: 2, max: 9 },
    choices: { type: 'int', min: 2, max: 4 },
    ask: { type: 'enum', values: ['match', 'dots', 'name'] },
    rock: { type: 'enum', values: ['both', 'numeral'] },
    rounds: { type: 'int', min: 1, max: 8 },
  },
  blackhole: {
    types: { type: 'list', values: ['drop', 'away'] },
    drop: { type: 'range', min: 1, max: 9 },
    away: { type: 'range', min: 2, max: 7, optional: true }, // pebbles on the shelf before some fall in (a row of 7 fills it)
    fall: { type: 'range', min: 1, max: 5, optional: true }, // how many fall in
    auto: { type: 'bool' },
    slots: { type: 'bool' },
    rounds: { type: 'int', min: 1, max: 8 },
  },
  saturn: {
    pieces: { type: 'int', min: 2, max: 8 },
    named: { type: 'bool' },
    sizes: { type: 'enum', values: ['same', 'mixed'] },
    sort: { type: 'enum', values: ['kind', 'both'] }, // by kind (two rings), or by kind and size (a big and a small hole in each)
  },
  venus: {
    reveal: { type: 'enum', values: ['full', 'part'] },
    turned: { type: 'bool' },
    choices: { type: 'int', min: 2, max: 3 },
    rounds: { type: 'int', min: 1, max: 6 },
  },
  jupiter: {
    types: { type: 'list', values: ['stripes', 'bigger'] },
    pattern: { type: 'enum', values: ['AB', 'ABB', 'gap', 'ABC'] },
    bigger: { type: 'enum', values: ['big', 'both'] },
    rounds: { type: 'int', min: 1, max: 8 },
  },
  delivery: {
    pool: { type: 'letters' },
    choices: { type: 'int', min: 2, max: 4 },
    mode: { type: 'enum', values: ['pictureSound', 'soundLetter'] },
    similar: { type: 'bool', optional: true, default: false },
    rounds: { type: 'int', min: 1, max: 8, optional: true, default: 4 }, // parcels
    needs: { type: 'needs', optional: true },
  },
  picnic: {
    max: { type: 'int', min: 3, max: 10 },
    modes: { type: 'list', values: ['more', 'less', 'same'] },
    close: { type: 'bool' },
    numerals: { type: 'bool' },
    rounds: { type: 'int', min: 1, max: 8, optional: true, default: 3 },
  },
  lookout: {
    max: { type: 'int', min: 2, max: 9 },
    bubble: { type: 'enum', values: ['both', 'numeral'] },
    mode: { type: 'enum', values: ['go', 'pickup', 'find', 'relative', 'dice'] },
    rounds: { type: 'int', min: 1, max: 3, optional: true, default: 1 }, // elevator trips, a kitten each (the car seats 3)
    dice: { type: 'range', min: 1, max: 6, optional: true }, // (mode dice) how many floors up the die can say
  },
  garage: {
    modes: { type: 'list', values: ['shapes', 'pattern', 'sort'] }, // taking turns, one per round
    shapes: { type: 'enum', values: ['shown', 'name', 'turned'], optional: true },
    pattern: { type: 'enum', values: ['AB', 'gap', 'ABB'], optional: true },
    sort: { type: 'enum', values: ['colour', 'size', 'switch'], optional: true },
    rounds: { type: 'int', min: 1, max: 6, optional: true, default: 3 },
  },
  pluto: {
    shapes: { type: 'list', values: ['heart', 'star', 'oval', 'rectangle', 'diamond', 'circle', 'square', 'triangle'] }, // the shapes she is asked to find
    ask: { type: 'enum', values: ['match', 'name'] }, // the bubble draws the shape, or only Chase names it
    choices: { type: 'int', min: 2, max: 4 }, // pieces on the ground: the asked shape and the rest
    similar: { type: 'bool' }, // the asked shape lies next to its twin (owal and koło, prostokąt and kwadrat, romb and kwadrat)
    turned: { type: 'bool' }, // textbook shapes, or turned and resized
    rounds: { type: 'int', min: 1, max: 6 },
  },
};

const clean = (s) => s.replace(/`/g, '').replace(/\*\*/g, '').trim();
const splitRow = (line) => line.trim().replace(/^\||\|$/g, '').split('|').map(clean);

/** All markdown tables in a block of lines, as arrays of row objects keyed by header. */
function tableAfter(lines, start) {
  let i = start;
  while (i < lines.length && !lines[i].trim().startsWith('|')) {
    if (/^#{1,3}\s/.test(lines[i]) && i > start) return null; // next heading came first
    i++;
  }
  if (i >= lines.length) return null;
  const header = splitRow(lines[i]);
  const rows = [];
  for (let j = i + 2; j < lines.length && lines[j].trim().startsWith('|'); j++) {
    const cells = splitRow(lines[j]);
    rows.push({ line: j + 1, cells: Object.fromEntries(header.map((h, k) => [h, cells[k] ?? ''])) });
  }
  return { header, rows, line: i + 1 };
}

/**
 * Parse GAME.md. Returns { levels, letterSets, missions, errors }.
 * childName fills in {name} in letter sets and word lists.
 */
export function parseGame(md, { childName = '' } = {}) {
  const lines = md.split(/\r?\n/);
  const errors = [];
  const name = childName.toUpperCase().replace(/[^A-Z]/g, '');

  // ---- letter sets ----
  const letterSets = {};
  const setsAt = lines.findIndex((l) => /^##\s+Letter sets/i.test(l));
  if (setsAt < 0) errors.push('GAME.md: missing the "## Letter sets" table');
  else {
    const t = tableAfter(lines, setsAt);
    for (const r of t?.rows || []) {
      const set = r.cells.Set || r.cells.set;
      const expr = r.cells.Letters || r.cells.letters;
      if (!set) continue;
      try { letterSets[set] = resolveLetters(expr, letterSets, name); }
      catch (e) { errors.push(`GAME.md line ${r.line} (letter set ${set}): ${e.message}`); }
    }
    if (!letterSets.ALL) errors.push('GAME.md: the letter sets need an "ALL" row (every letter the game may use)');
  }

  // ---- Name Train words: each word's syllables (the finale claps them) and whose it is ("pociąg Zosi") ----
  const nameWords = {};
  const wordsAt = lines.findIndex((l) => /^#{2,4}\s+Name Train words/i.test(l));
  for (const r of (wordsAt < 0 ? null : tableAfter(lines, wordsAt))?.rows || []) {
    const word = (r.cells.Word || r.cells.word || '').toUpperCase();
    const syllables = (r.cells.syllables || '').toUpperCase().split('-').map((s) => s.trim()).filter(Boolean);
    const whose = r.cells.whose && !/^[—-]$/.test(r.cells.whose) ? r.cells.whose : null;
    if (syllables.join('') !== word) errors.push(`GAME.md line ${r.line} (Name Train words): the syllables "${r.cells.syllables}" must spell ${word}`);
    nameWords[word] = { syllables, whose };
  }

  // ---- missions ----
  const levels = {}, missions = {};
  lines.forEach((l, i) => {
    const m = l.match(/^###\s+(.*?)\s*·\s*`?([a-z]+)`?\s*$/i);
    if (!m) return;
    const [, title, kind] = m;
    const schema = SCHEMA[kind];
    if (!schema) { errors.push(`GAME.md line ${i + 1}: unknown mission "${kind}" (known: ${Object.keys(SCHEMA).join(', ')})`); return; }
    const t = tableAfter(lines, i);
    if (!t || !t.rows.length) { errors.push(`GAME.md line ${i + 1}: ${title} has no level table`); return; }
    missions[kind] = { title: title.replace(/^[^\p{L}]+/u, '').trim() };
    const cols = t.header.filter((h) => !/^level$/i.test(h));
    for (const c of cols) if (!schema[c]) errors.push(`GAME.md line ${t.line}: ${title} has an unknown column "${c}" (allowed: ${Object.keys(schema).join(', ')})`);
    levels[kind] = t.rows.map((r, idx) => {
      const where = `GAME.md line ${r.line} (${title}, level ${idx + 1})`;
      const lvl = Number(r.cells.Level ?? r.cells.level);
      if (lvl !== idx + 1) errors.push(`${where}: levels must be numbered 1, 2, 3… in order (found "${r.cells.Level ?? r.cells.level}")`);
      const out = {};
      for (const [key, spec] of Object.entries(schema)) {
        const raw = r.cells[key];
        if (raw === undefined || raw === '' || raw === '—' || raw === '-') {
          if (spec.optional) { if (spec.default !== undefined) out[key] = spec.default; continue; }
          errors.push(`${where}: missing "${key}"`);
          continue;
        }
        try { out[key] = value(raw, spec, { letterSets, name }); }
        catch (e) { errors.push(`${where}: ${key} ${e.message}`); }
      }
      crossCheck(kind, out, where, errors, { nameWords });
      return out;
    });
  });
  for (const k of Object.keys(SCHEMA)) if (!levels[k]) errors.push(`GAME.md: no level table for mission "${k}"`);
  const starts = parseStarts(lines, levels, missions, errors);
  return { levels, letterSets, missions, starts, errors };
}

/** "## Starting levels" → { ages: [3, 3.5, …], levels: { [kind]: [a level per age] } }. */
function parseStarts(lines, levels, missions, errors) {
  const starts = { ages: [], levels: {} };
  const at = lines.findIndex((l) => /^##\s+Starting levels/i.test(l));
  const t = at < 0 ? null : tableAfter(lines, at);
  if (!t) { errors.push('GAME.md: missing the "## Starting levels" table'); return starts; }
  const cols = t.header.slice(1);
  starts.ages = cols.map(Number);
  if (!cols.length || starts.ages.some((a, i) => !(a > 0) || (i > 0 && a <= starts.ages[i - 1]))) {
    errors.push(`GAME.md line ${t.line} (Starting levels): the columns after Mission are ages, youngest first, like | 3 | 3.5 | 4 | (got | ${cols.join(' | ')} |)`);
  }
  for (const r of t.rows) {
    const kind = r.cells[t.header[0]].split('·').pop().trim();
    const where = `GAME.md line ${r.line} (Starting levels, ${kind})`;
    if (!levels[kind]) { errors.push(`${where}: unknown mission (write it as in its heading, like Kitty Park · \`letters\`)`); continue; }
    if (starts.levels[kind]) { errors.push(`${where}: has two rows`); continue; }
    const top = levels[kind].length;
    const gate = levels[kind].findIndex((l) => l.needs) + 1;
    const most = gate ? gate - 1 : top;
    const row = cols.map((age) => {
      const n = Number(r.cells[age]);
      if (!Number.isInteger(n) || n < 1 || n > most) errors.push(`${where}: age ${age} must start at level 1–${most}${gate ? ` (level ${gate} opens on "needs", so a start stays below it)` : ''} (got "${r.cells[age]}")`);
      return n;
    });
    if (row.some((n, i) => i > 0 && n < row[i - 1])) errors.push(`${where}: an older age never starts lower (got ${row.join(', ')})`);
    starts.levels[kind] = row;
  }
  for (const kind of Object.keys(levels)) if (!starts.levels[kind]) errors.push(`GAME.md line ${t.line} (Starting levels): add a row for ${missions[kind].title} · \`${kind}\``);
  return starts;
}

/** Where a place starts at this age: the oldest age column at or below it (younger than every column: level 1). */
export function startLevel(starts, kind, age) {
  const i = starts.ages.findLastIndex((a) => a <= age);
  return (i >= 0 && starts.levels[kind]?.[i]) || 1;
}

function value(raw, spec, ctx) {
  const v = raw.trim();
  switch (spec.type) {
    case 'int': {
      const n = Number(v);
      if (!Number.isInteger(n)) throw new Error(`must be a whole number (got "${v}")`);
      if (n < spec.min || n > spec.max) throw new Error(`must be ${spec.min}–${spec.max} (got ${n})`);
      return n;
    }
    case 'bool':
      if (/^(yes|tak|true|✓)$/i.test(v)) return true;
      if (/^(no|nie|false|✗)$/i.test(v)) return false;
      throw new Error(`must be yes or no (got "${v}")`);
    case 'enum':
      if (!spec.values.includes(v)) throw new Error(`must be one of: ${spec.values.join(', ')} (got "${v}")`);
      return v;
    case 'list': {
      const items = v.split(/\s*[,+]\s*/).filter(Boolean);
      for (const it of items) if (!spec.values.includes(it)) throw new Error(`"${it}" is not one of: ${spec.values.join(', ')}`);
      if (!items.length) throw new Error('needs at least one value');
      return items;
    }
    case 'range': {
      const m = v.match(/^(\d+(?:[.,]\d+)?)\s*(?:–|-|—|to|\.\.)\s*(\d+(?:[.,]\d+)?)$/);
      if (!m) throw new Error(`must be a range like 1–3 (got "${v}")`);
      const a = Number(m[1].replace(',', '.')), b = Number(m[2].replace(',', '.'));
      if (!spec.float && (!Number.isInteger(a) || !Number.isInteger(b))) throw new Error(`must use whole numbers (got "${v}")`);
      if (a > b) throw new Error(`goes backwards (${v})`);
      if (a < spec.min || b > spec.max) throw new Error(`must stay within ${spec.min}–${spec.max} (got ${v})`);
      return [a, b];
    }
    case 'needs': return parseNeeds(v);
    case 'letters': {
      const s = resolveLetters(v, ctx.letterSets, ctx.name);
      if (s.length < 2) throw new Error(`needs at least 2 letters (got "${s}")`);
      return s;
    }
    case 'words': {
      const words = v.split(/\s*,\s*/).filter(Boolean).map((w) => (/^\{name\}$/i.test(w) ? ctx.name : w.toUpperCase()));
      for (const w of words) {
        if (!/^[A-Z]+$/.test(w)) throw new Error(`"${w}" must be plain letters A–Z`);
        if (w.length < spec.minLen || w.length > spec.maxLen) throw new Error(`"${w}" must be ${spec.minLen}–${spec.maxLen} letters long`);
        const missing = [...w].filter((c) => !((ctx.letterSets.ALL || '') + (spec.extra || '')).includes(c));
        if (missing.length) throw new Error(`"${w}" uses letters not in the ALL set${spec.extra ? ` (or ${spec.extra})` : ''}: ${[...new Set(missing)].join('')}`);
      }
      if (!words.length) throw new Error('needs at least one word');
      return words;
    }
  }
  throw new Error('has an unknown type');
}

/** "START + EULDPKBW" → unique letters. Tokens: a set name, {name}, or literal capital letters. */
export function resolveLetters(expr, sets, name) {
  if (!expr) throw new Error('is empty');
  let out = '';
  for (const tok of expr.split('+').map((s) => s.trim()).filter(Boolean)) {
    if (/^\{name\}$/i.test(tok)) out += name;
    else if (sets[tok] !== undefined) out += sets[tok];
    else if (/^[A-Z]+$/.test(tok)) out += tok;
    else throw new Error(`"${tok}" is not a letter set name, {name}, or capital letters`);
  }
  return [...new Set(out)].join('');
}

function crossCheck(kind, s, where, errors, { nameWords = {} } = {}) {
  if (kind === 'telescope' && s.pool) {
    if (new Set(s.pool).size !== s.pool.length) errors.push(`${where}: pool must have distinct places`);
    if (s.ask === 'feature' && s.pool.some((k) => !FEATURES.includes(k))) errors.push(`${where}: feature pool must only contain places with a feature question`);
    if (s.ask === 'order' && (s.pool.some((k) => !PLANETS.includes(k)) || !itemsFor(s).length)) errors.push(`${where}: order needs neighbouring planets in road order`);
    for (const target of s.pool) if (distractors(s, target).length < s.choices - 1) errors.push(`${where}: not enough unambiguous choices for ${target}`);
  }
  if (kind === 'binoculars' && s.pool) {
    if (new Set(s.pool).size !== s.pool.length) errors.push(`${where}: pool must have distinct things`);
    for (const target of s.pool) if (distractors(s, target, SEA_QUIZ).length < s.choices - 1) errors.push(`${where}: not enough unambiguous choices for ${target}`);
  }
  if ((kind === 'balloons' || kind === 'comet') && s.targets >= s.total) errors.push(`${where}: targets (${s.targets}) must be fewer than total (${s.total})`);
  if (kind === 'cones' && s.choices > s.max) errors.push(`${where}: choices (${s.choices}) can't be more than max (${s.max})`);
  if (kind === 'mars' && s.choices > s.max) errors.push(`${where}: choices (${s.choices}) can't be more than max (${s.max})`);
  if (kind === 'cones' && s.bubble === 'name' && s.sign === 'numeral') errors.push(`${where}: bubble "name" asks "which cone has N dots?", so the signs need dots (sign: dots or both)`);
  if (kind === 'cones' && s.bubble === 'dots' && s.sign === 'dots') errors.push(`${where}: bubble "dots" asks for the numeral, so the signs need numerals (sign: numeral or both)`);
  if (kind === 'cones' && s.dots === 'dice' && s.max > 6) errors.push(`${where}: dice patterns go up to 6, so numbers up to ${s.max} need dots in rows of five (dots: line)`);
  if (kind === 'cones' && s.count && s.sign === 'numeral') errors.push(`${where}: count "yes" lights the sign's dots as they are counted, so the signs need dots (sign: dots or both)`);
  if (kind === 'letters' && s.pool && s.choices > s.pool.length) errors.push(`${where}: choices (${s.choices}) can't be more than the letters in pool (${s.pool.length})`);
  if (kind === 'delivery' && s.pool && s.choices > s.pool.length) errors.push(`${where}: choices (${s.choices}) can't be more than the letters in pool (${s.pool.length})`);
  if (kind === 'name') {
    s.mode ||= s.ghost ? 'ghost' : s.bubble === 'word' ? 'highlight' : 'ghost'; // (older tables used ghost + bubble)
    const short = s.mode === 'missing' ? (s.words || []).filter((w) => w.length <= s.gaps) : [];
    if (short.length) errors.push(`${where}: with ${s.gaps} missing letter(s), every word needs more letters than that (${short.join(', ')})`);
    // what the mission needs to know about its words, keyed by word
    const words = s.words || [];
    const unknown = words.filter((w) => !nameWords[w]);
    if (unknown.length) errors.push(`${where}: add ${unknown.join(', ')} to the "Name Train words" table (syllables, and whose it is for names)`);
    s.syllables = Object.fromEntries(words.filter((w) => nameWords[w]).map((w) => [w, nameWords[w].syllables]));
    s.whose = Object.fromEntries(words.filter((w) => nameWords[w]?.whose).map((w) => [w, nameWords[w].whose]));
    if (SYLLABLE_MODES.includes(s.mode)) {
      const parts = (w) => nameWords[w]?.syllables || [];
      const one = words.filter((w) => nameWords[w] && parts(w).length < 2);
      if (one.length) errors.push(`${where}: a syllable level builds words of two syllables or more (${one.join(', ')})`);
      const all = new Set(words.flatMap(parts));
      const thin = words.filter((w) => [...all].filter((x) => !parts(w).includes(x)).length < s.extras);
      if (thin.length) errors.push(`${where}: ${s.extras} extra block(s) need that many syllables from the level's other words (too few for ${thin.join(', ')})`);
    }
    if (s.mode === 'whose' && Object.keys(s.whose).length < 3) errors.push(`${where}: "whose" asks for three different trains, so it needs at least 3 words with a "whose" form (got ${Object.keys(s.whose).join(', ') || 'none'})`);
  }
  if (kind === 'letters') {
    s.ask ||= s.show === 'picture' ? 'word' : 'name'; // (older tables used "show")
    const odd = s.ask === 'sound' ? [...(s.pool || '')].filter((c) => !SOUNDABLE.includes(c)) : [];
    if (odd.length) errors.push(`${where}: ask "sound" only works for letters you can hold (${SOUNDABLE}); not ${odd.join('')}`);
  }
  if (kind === 'lookout' && s.mode === 'relative' && s.max < 3) errors.push(`${where}: "relative" needs at least 3 floors`);
  if (kind === 'lookout' && s.mode === 'relative' && s.rounds < 2) errors.push(`${where}: "relative" needs at least 2 rounds (the first trip is a normal one)`);
  if (kind === 'lookout' && (s.mode === 'pickup' || s.mode === 'find') && s.rounds >= s.max) errors.push(`${where}: "${s.mode}" needs more floors than rounds (a kitten waits on a different floor each time)`);
  if (kind === 'lookout' && s.mode === 'dice' && !s.dice) errors.push(`${where}: "dice" needs a dice range, like 1–2 (how many floors up the die can say)`);
  if (kind === 'lookout' && s.mode === 'dice' && s.dice && s.max < s.rounds * s.dice[0]) errors.push(`${where}: "dice" rides only go up: ${s.rounds} rides of at least ${s.dice[0]} floor(s) need ${s.rounds * s.dice[0]}+ floors`);
  if (kind === 'stones' && s.bubble === 'missing' && (s.n < 3 || s.n > 9)) errors.push(`${where}: "missing" needs 3–9 stones (got ${s.n})`);
  if (kind === 'stones' && s.bubble !== 'missing' && s.n > 7) errors.push(`${where}: a river of rows fits at most 7 stones (got ${s.n})`);
  if (kind === 'counting') {
    for (const t of ['howMany', 'share', 'hidden', 'flash']) if (s.types?.includes(t) && !s[t]) errors.push(`${where}: types includes ${t}, so set a ${t} range`);
    const unseen = (s.types || []).filter((t) => t === 'hidden' || t === 'flash');
    if (unseen.length && s.auto) errors.push(`${where}: ${unseen.join(' and ')} need auto "no" (she decides when Chase has the same, then taps him)`);
    if (s.types && !s.types.some((t) => ['howMany', 'flash', 'hidden'].includes(t))) errors.push(`${where}: needs a howMany, flash or hidden round (give with auto and share don't count towards levelling, and a gentler run turns auto on)`);
    if (s.types && s.rounds < s.types.length) errors.push(`${where}: every kind of round comes up each time, so rounds must be at least ${s.types.length}`);
  }
  if (kind === 'garage') for (const m of s.modes || []) if (!s[m]) errors.push(`${where}: modes includes ${m}, so set the ${m} column`);
  if (kind === 'jupiter') {
    if (s.types && (!s.types.includes('stripes') || !s.types.includes('bigger'))) errors.push(`${where}: types needs both stripes and bigger (every question is scored)`);
    if (s.types && s.rounds < s.types.length) errors.push(`${where}: every kind of round comes up each time, so rounds must be at least ${s.types.length}`);
  }
  if (kind === 'pluto' && s.shapes && new Set(s.shapes).size !== s.shapes.length) errors.push(`${where}: shapes must be distinct`);
  if (kind === 'saturn' && s.sort === 'both' && s.sizes !== 'mixed') errors.push(`${where}: sort "both" sorts by size too, so it needs sizes "mixed"`);
  if (kind === 'saturn' && s.sort === 'both' && s.named) errors.push(`${where}: sort "both" asks her to judge the piece, so named must be "no"`);
  if (kind === 'blackhole') {
    for (const [t, cols] of [['drop', ['drop']], ['away', ['away', 'fall']]]) for (const c of cols) if (s.types?.includes(t) && !s[c]) errors.push(`${where}: types includes ${t}, so set a ${c} range`);
    if (s.types && !s.types.includes('away')) errors.push(`${where}: needs an away round (automatic drops do not count towards levelling)`);
    if (s.types && !s.types.includes('drop')) errors.push(`${where}: types needs drop for the easy last round`);
    if (s.types && s.rounds < s.types.length) errors.push(`${where}: every kind of round comes up each time, so rounds must be at least ${s.types.length}`);
    if (s.away && s.fall && s.fall[0] >= s.away[1]) errors.push(`${where}: at least one pebble has to stay, so fall must start below the most there were (${s.away[1]})`);
  }
  if (kind === 'moon') {
    const action = kind === 'moon' ? 'jump' : 'drop';
    for (const t of s.types || []) if (!s[t]) errors.push(`${where}: types includes ${t}, so set a ${t} range`);
    if (s.types && !s.types.includes('howMany')) errors.push(`${where}: needs a howMany round (automatic ${action}s do not count towards levelling)`);
    if (s.types && !s.types.includes(action)) errors.push(`${where}: types needs ${action} for the easy last round`);
    if (s.types && s.rounds < s.types.length) errors.push(`${where}: every kind of round comes up each time, so rounds must be at least ${s.types.length}`);
  }
  if (kind === 'stars' && s.order === 'twos' && s.stars?.[1] > 5) errors.push(`${where}: counting by twos reaches ${2 * s.stars[1]} with ${s.stars[1]} stars; at most 5 stars (Chase's numbers stop at ten)`);
  if (kind === 'shallows') {
    if (s.mode === 'surprise' && s.things !== 'all') errors.push(`${where}: "surprise" needs things "all" (the big log and the little coin)`);
    if (s.mode === 'surprise' && s.rounds < 2) errors.push(`${where}: "surprise" needs at least 2 rounds (the big log and the little coin)`);
  }
  if (kind === 'lighthouse' && s.numbers) {
    const cap = { marks: 3, flashes: 4, make: 5, more: 4 }[s.mode];
    if (cap && s.numbers[1] > cap) errors.push(`${where}: ${s.mode} counts up to ${cap} (got ${s.numbers[1]})`);
    if (s.mode === 'make' && s.numbers[0] < 2) errors.push(`${where}: "make" starts from 2 (a boat's sail shows the count)`);
  }
  if (kind === 'reef') {
    if (new Set(s.words).size !== s.words.length) errors.push(`${where}: words must be distinct`);
    if (s.mode !== 'place' && s.choices > s.words.length) errors.push(`${where}: ${s.choices} scenes need at least ${s.choices} different words`);
    if (s.mode === 'place' && s.choices !== 3) errors.push(`${where}: place needs exactly three glowing spots (got ${s.choices})`);
  }
  if (kind === 'port' && s.syllables) {
    for (let n = s.syllables[0]; n <= s.syllables[1]; n++) {
      if (!BOATS.some((b) => b.syllables.length === n)) errors.push(`${where}: no boat has ${n} syllable(s)`);
    }
    if (s.mode === 'which' && (s.syllables[0] !== 1 || s.syllables[1] !== 3)) errors.push(`${where}: "which" brings three boats with one, two and three syllables`);
  }
  if (kind === 'stars' && s.stars) {
    const pictures = s.stars[1] - s.stars[0] + 1;
    if (s.rounds > pictures) errors.push(`${where}: rounds can't be more than the ${pictures} picture(s) in the stars range`);
  }
}
