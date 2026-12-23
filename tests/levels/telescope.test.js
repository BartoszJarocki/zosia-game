import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseGame } from '../../src/levels/parse.js';
import { EASIER } from '../../src/levels/easier.js';
import { itemsFor, questionFor, visitQuestion, roadOf, SPACE_PLACES, PLANETS } from '../../src/levels/telescope.js';
import { allSegments, T, SPACE_FACTS } from '../../src/lang/pl.js';
import { makeEvent } from '../../src/learning/events.js';

const md = readFileSync(new URL('../../GAME.md', import.meta.url), 'utf8');
const parsed = parseGame(md, { childName: 'ZOSIA' });
const levels = parsed.levels.telescope;
let seed = 17;
const rng = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
const featureAnswers = {
  saturn: ['saturn', 'uranus'], mars: ['mars', 'jupiter', 'sun'], earth: ['earth'],
  jupiter: ['jupiter'], comet: ['comet'], pluto: ['pluto'], sun: ['sun', 'comet', 'blackhole'],
  venus: ['venus', 'sun', 'blackhole'], uranus: ['uranus', 'saturn', 'pluto'],
  neptune: ['neptune', 'pluto', 'comet', 'blackhole'], moon: ['moon', 'earth'], // (earth: the question names it)
};

test('all telescope levels parse with literal pools and settings', () => {
  assert.deepEqual(parsed.errors, []);
  assert.deepEqual(levels, [
    { pool: ['sun', 'earth', 'moon', 'saturn'], choices: 2, ask: 'match', rounds: 4 },
    { pool: ['sun', 'earth', 'moon', 'saturn', 'mars', 'jupiter'], choices: 2, ask: 'name', rounds: 4 },
    { pool: ['sun', 'earth', 'moon', 'saturn', 'mars', 'jupiter', 'comet', 'blackhole'], choices: 3, ask: 'name', rounds: 5 },
    { pool: ['sun', 'earth', 'saturn', 'mars', 'jupiter', 'comet', 'pluto'], choices: 3, ask: 'feature', rounds: 5 },
    { pool: ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'], choices: 3, ask: 'name', rounds: 5 },
    { pool: ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'], choices: 3, ask: 'order', rounds: 5 },
  ]);
});

test('every item in every level has exactly one right answer through repeated choices', () => {
  for (const level of levels.flatMap((l) => [l, EASIER.telescope(l)])) {
    const before = structuredClone(level);
    for (const item of itemsFor(level)) for (let i = 0; i < 200; i++) {
      const q = questionFor(level, item, rng);
      assert.equal(q.options.length, level.choices);
      assert.equal(new Set(q.options).size, level.choices);
      assert.ok(q.options.every((k) => level.pool.includes(k)));
      const correct = level.ask === 'feature' ? featureAnswers[q.target]
        : level.ask === 'order' ? [PLANETS[PLANETS.indexOf(q.after) + 1]] : [item];
      assert.deepEqual(q.options.filter((k) => correct.includes(k)), [q.target]);
      if (level.ask === 'feature' && q.target === 'jupiter') assert.ok(q.options.every((k) => ['jupiter', 'mercury', 'mars', 'moon', 'pluto'].includes(k)));
      assert.equal(q.skill, level.ask === 'order' ? 'sequence' : 'space');
      assert.equal(q.item, item);
    }
    assert.deepEqual(level, before);
  }
});

test('the planet road and its questions end at Neptune even when Pluto is available by name', () => {
  assert.deepEqual(itemsFor(levels[5]), ['space:mercury', 'space:venus', 'space:earth', 'space:mars', 'space:jupiter', 'space:saturn', 'space:uranus']);
  const q = questionFor(levels[5], 'space:mars', rng);
  assert.equal(q.target, 'jupiter');
  assert.equal(q.after, 'mars');
  assert.equal(questionFor(levels[5], 'space:uranus', rng).target, 'neptune');
  assert.deepEqual(roadOf(levels[4]), ['sun', 'mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune']);
});

test('all forbidden feature distractors are excluded even in a wider pool', () => {
  for (const target of Object.keys(featureAnswers)) for (let i = 0; i < 200; i++) {
    const q = questionFor({ pool: SPACE_PLACES, ask: 'feature', choices: 4 }, target, rng);
    assert.equal(q.options.length, 4);
    assert.deepEqual(q.options.filter((k) => featureAnswers[target].includes(k)), [target]);
    if (target === 'jupiter') assert.ok(q.options.every((k) => ['jupiter', 'mercury', 'mars', 'moon', 'pluto'].includes(k)));
  }
});

test('schema rejects unknown places, unsupported features, duplicate and ambiguous pools', () => {
  const row = '| 4 | sun, earth, saturn, mars, jupiter, comet, pluto | 3 | feature | 5 |';
  for (const [pool, ask, error] of [
    ['earth, letters, sun', 'name', 'not one of'],
    ['earth, telescope, sun', 'name', 'not one of'],
    ['earth, mercury, sun', 'feature', 'feature pool'],
    ['saturn, uranus, sun', 'feature', 'unambiguous choices for saturn'],
    ['mars, jupiter, sun', 'feature', 'unambiguous choices for mars'],
    ['sun, comet, blackhole', 'feature', 'unambiguous choices for sun'],
    ['earth, earth, sun', 'name', 'distinct places'],
    ['sun, moon, earth', 'order', 'order needs'],
    ['mercury, mars, saturn', 'order', 'order needs'],
    ['uranus, neptune, pluto', 'order', 'order needs'],
  ]) {
    assert.ok(parseGame(md.replace(row, `| 4 | ${pool} | 3 | ${ask} | 5 |`), { childName: 'ZOSIA' }).errors.some((s) => s.includes(error)), pool);
  }
});

test('easier takes one step down: fewer choices, order and features fall back to names, names to matching', () => {
  assert.deepEqual(levels.map((l) => { const s = EASIER.telescope(l); return [s.ask, s.choices, s.rounds]; }), [
    ['match', 2, 3], ['match', 2, 4], ['name', 2, 5], ['name', 2, 5], ['name', 2, 5], ['name', 2, 5],
  ]);
  levels.forEach((l, i) => assert.notDeepEqual(EASIER.telescope(l), l, `level ${i + 1} has an easier step`));
});

test('every telescope sentence reaches allSegments, with nominatives and locatives', () => {
  const segments = allSegments(parsed.levels, parsed.letterSets.ALL);
  const names = ['Słońce', 'Merkury', 'Wenus', 'Ziemia', 'Księżyc', 'Mars', 'Jowisz', 'Saturn', 'Uran', 'Neptun', 'Pluton', 'czarna dziura', 'kometa'];
  const kinds = ['sun', 'mercury', 'venus', 'earth', 'moon', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'blackhole', 'comet'];
  kinds.forEach((kind, i) => {
    assert.deepEqual(T.telescopeName(kind), [`Gdzie jest ${names[i]}?`]);
    assert.deepEqual(T.telescopeRight(kind), [`Tak! To jest ${names[i]}.`]);
  });
  assert.deepEqual(PLANETS.slice(0, 7).map((k) => T.telescopeOrder(k)[0]), [
    'Co jest po Merkurym?', 'Co jest po Wenus?', 'Co jest po Ziemi?', 'Co jest po Marsie?',
    'Co jest po Jowiszu?', 'Co jest po Saturnie?', 'Co jest po Uranie?',
  ]);
  const lines = ['Patrzymy przez teleskop!', 'Znajdź taki sam!', 'Brawo! Znasz już kosmos!',
    ...kinds.flatMap((k) => [...T.telescopeName(k), ...T.telescopeRight(k)]),
    ...PLANETS.slice(0, 7).flatMap((k) => T.telescopeOrder(k)),
    'Która planeta ma wielkie pierścienie?', 'Która planeta jest czerwona?', 'Gdzie jest nasz dom?',
    'Która planeta jest największa?', 'Co ma długi ogon?', 'Co ma jasne serduszko?', 'Co świeci i grzeje?',
    'Poszukaj z mamą w książeczce planety z pierścieniami!'];
  for (const line of lines) assert.ok(segments.includes(line), line);
});

const rows = levels.flatMap((l) => [l, { ...EASIER.telescope(l), assist: true }]); // (every level, and its gentler run)
const only = (kind) => ({ [kind]: 1 });

test('after a visit the last question is about that place, with one right answer at every level', () => {
  for (const level of rows.filter((l) => l.ask !== 'match')) for (const kind of SPACE_PLACES) for (let i = 0; i < 100; i++) {
    const q = visitQuestion(level, only(kind), {}, rng);
    assert.deepEqual([q.target, q.item, q.skill], [kind, kind, 'space']);
    assert.equal(q.options.length, level.choices);
    assert.equal(new Set(q.options).size, level.choices);
    assert.ok(q.options.every((k) => k === kind || level.pool.includes(k)));
    assert.deepEqual(q.options.filter((k) => (q.ask === 'feature' ? featureAnswers[kind] : [kind]).includes(k)), [kind]);
  }
});

test('it asks what is special there, or the name where there is nothing to ask and in a gentler run', () => {
  const asks = (level, kind) => visitQuestion(level, only(kind), {}, rng).ask;
  for (const kind of SPACE_PLACES) {
    const plain = ['mercury', 'blackhole'].includes(kind) ? 'name' : 'feature';
    for (const level of levels.slice(1)) assert.equal(asks(level, kind), plain, kind);
    assert.equal(asks({ ...EASIER.telescope(levels[3]), assist: true }, kind), 'name', kind);
  }
  assert.deepEqual(['venus', 'uranus', 'neptune', 'moon'].map((kind) => T.telescopeFeature(kind)[0]), [
    'Która planeta jest najgorętsza?', 'Która planeta leży na boku?', 'Która planeta jest najdalej od Słońca?', 'Co krąży wokół Ziemi?',
  ]);
});

test('where the level has too few places to stand beside the special question, the visit is asked by name', () => {
  const level = { pool: ['sun', 'earth', 'saturn', 'jupiter'], choices: 2, ask: 'name' }; // (no small place for "the largest")
  const q = visitQuestion(level, only('jupiter'), {}, rng);
  assert.equal(q.ask, 'name');
  assert.equal(q.options.length, 2);
  assert.ok(q.options.includes('jupiter'));
});

test('with no visit, and where a run only matches pictures, nothing is asked about visits', () => {
  for (const level of levels.slice(1)) {
    assert.equal(visitQuestion(level), null);
    assert.equal(visitQuestion(level, {}, {}, rng), null);
    assert.equal(visitQuestion(level, { stars: 1, lighthouse: 2, telescope: 1 }, {}, rng), null, 'no place the telescope shows');
  }
  for (const level of [levels[0], { ...EASIER.telescope(levels[0]), assist: true }, { ...EASIER.telescope(levels[1]), assist: true }]) {
    assert.equal(level.ask, 'match');
    assert.equal(visitQuestion(level, only('uranus'), {}, rng), null);
  }
});

test('the place she has just answered is not asked about again', () => {
  const visited = { mars: 1, moon: 1 };
  for (let i = 0; i < 100; i++) assert.equal(visitQuestion(levels[4], visited, {}, rng, 'mars').target, 'moon');
  assert.equal(visitQuestion(levels[4], visited, { moon: true }, rng, 'mars').target, 'moon', 'even if asked about before');
  assert.equal(visitQuestion(levels[4], { mars: 1 }, {}, rng, 'mars'), null);
});

test('of several places, one she has not been asked about, and any of them once she has been asked about all', () => {
  const visited = { mars: 1, uranus: 2, moon: 1 };
  const targets = (asked) => new Set(Array.from({ length: 200 }, () => visitQuestion(levels[1], visited, asked, rng).target));
  assert.deepEqual([...targets({})].sort(), ['mars', 'moon', 'uranus']);
  assert.deepEqual([...targets({ mars: true, moon: true })], ['uranus']);
  assert.deepEqual([...targets({ mars: true, moon: true, uranus: true })].sort(), ['mars', 'moon', 'uranus']);
});

test('the fact after a right answer is a recorded one about that place, and not the question said back', () => {
  const lines = allSegments(parsed.levels, parsed.letterSets.ALL);
  assert.deepEqual(Object.fromEntries(SPACE_PLACES.map((kind) => [kind, T.telescopeFact(kind)])), {
    sun: ['Wokół Słońca krąży osiem planet.'], // (the first: "daje nam światło i ciepło", the question again)
    mercury: ['Merkury to najmniejsza planeta i jest najbliżej Słońca.'], // (the first points at craters she no longer sees)
    venus: ['Gazy wokół Wenus trzymają ciepło jak kołdra.'], // (why it is the hottest)
    earth: ['Dzięki światłu Słońca na Ziemi rosną drzewa.'], // (the Moon's line would answer the moon's question)
    moon: ['Na Księżycu są kratery, tak jak na Merkurym.'],
    mars: ['To rdza w pyle barwi Marsa na czerwono.'],
    jupiter: ['Wielka Czerwona Plama to ogromna burza.'], // (the first points at stripes she no longer sees)
    saturn: ['Pierścienie tworzą kawałki lodu i skał.'], // (the first: "ma wielkie pierścienie")
    uranus: ['Uran też ma pierścienie, ale są bardzo cienkie.'], // (the first: "kręci się na boku")
    neptune: ['Na Neptunie wieją silniejsze wiatry niż na Ziemi!'], // (the first: "najdalej od Słońca")
    pluto: ['Pluton to planeta karłowata.'],
    blackhole: ['Z czarnej dziury nie wydostaje się nawet światło.'],
    comet: [SPACE_FACTS.comet[2]], // (the second fact: the first needs the Sun in view)
  });
  for (const kind of SPACE_PLACES) assert.ok(lines.includes(T.telescopeFact(kind)[0]), kind);
  for (const kind of ['venus', 'uranus', 'neptune', 'moon']) assert.ok(lines.includes(T.telescopeFeature(kind)[0]), kind);
});

// Every line that would give the answer away, or lead her to another, if it came right before a question:
// { place asked about: { place told about: lines } }.
const ANSWERS = {
  sun: { sun: [1], venus: [2, 3], mercury: [3], earth: [3], moon: [2], neptune: [1], comet: [1, 3], blackhole: [2] },
  mercury: { venus: [3], moon: [1] },
  venus: { venus: [2, 3], mercury: [3], sun: [1], blackhole: [2] }, // ("najbliżej Słońca", "ciepło", "gorący" before "najgorętsza?")
  earth: { neptune: [2], saturn: [3], uranus: [3] }, // ("niż na Ziemi", "tak duże jak dom", "twardej ziemi")
  moon: { earth: [2], mars: [2], sun: [2] }, // ("Wokół Słońca krąży" before "co krąży wokół Ziemi?")
  mars: { mars: [1], jupiter: [2] }, // (the Red Spot: "czerwona" just before "która jest czerwona?")
  jupiter: { jupiter: [3] },
  saturn: { saturn: [1, 2], neptune: [3], uranus: [2] }, // ("też ma pierścienie" before the big rings)
  uranus: { uranus: [1] },
  neptune: { neptune: [1] },
  comet: { comet: [1] },
  pluto: { pluto: [2] },
};

/** Every line she can hear about a place in one sitting, in the order she first hears it, when next is asked. */
function turns(kind, next, told = []) {
  for (let i = 0; i < 12; i++) {
    const [line] = T.telescopeFact(kind, next, told);
    if (!line) break;
    if (told.includes(line)) told.splice(told.indexOf(line), 1);
    told.push(line);
  }
  return told.map((line) => SPACE_FACTS[kind].indexOf(line));
}

test('no turn of any fact answers the question that comes right after it, nor points at a picture that has gone', () => {
  const lines = allSegments(parsed.levels, parsed.letterSets.ALL);
  for (const told of SPACE_PLACES) for (const next of [undefined, ...Object.keys(ANSWERS)]) {
    for (const line of turns(told, next)) {
      assert.ok(line > 0 && lines.includes(SPACE_FACTS[told][line]), `${told}: a recorded fact about it`);
      assert.doesNotMatch(SPACE_FACTS[told][line], /^(Te |Ta |Widzisz )/, told);
      assert.ok(!ANSWERS[next]?.[told]?.includes(line), `"${SPACE_FACTS[told][line]}" before the question about ${next}`);
    }
  }
});

test('each place has several facts to take turns, and one that leans on another waits for it', () => {
  const all = (kind) => turns(kind);
  assert.deepEqual(Object.fromEntries(SPACE_PLACES.map((kind) => [kind, all(kind)])), {
    sun: [2, 1, 3], mercury: [3, 2], venus: [2, 1, 3], earth: [3, 2], moon: [1, 2, 3], mars: [1, 2, 3], jupiter: [2, 3],
    saturn: [2, 3, 1], uranus: [2, 1, 3], neptune: [2, 3, 1], pluto: [1, 3], blackhole: [1, 2], comet: [2, 3, 1],
  });
  // (the big lumps of ice, and the ice the Sun warms, only after she has heard that there is ice)
  assert.deepEqual(turns('saturn', 'saturn'), []);
  assert.deepEqual(turns('saturn', 'saturn', [SPACE_FACTS.saturn[2]]), [2, 3]);
  assert.ok(!turns('comet', 'sun').includes(3));
});

test('recognition is a valid learning event, separate from order', () => {
  const ev = makeEvent({ mission: 'telescope', skill: 'space', item: 'saturn', correct: true, firstTry: true, options: 3, at: 1 });
  assert.equal(ev.skill, 'space');
  assert.equal(ev.item, 'saturn');
  assert.equal(ev.options, 3);
});
