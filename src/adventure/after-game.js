// After a finished game the island shows her one thing: something she has not asked about yet stirs by itself (the
// cloud rains, the bird flies round its tree), and Chase and Zosia turn to look. Nothing glows, nothing asks for a
// tap, and it happens once. If she taps it, it tells her what she saw (scenes/hub-living.js).
// Pure (which one, and when), so it is testable.

/** What can stir, the ones nearest to the cruiser first. */
export const STIRS = Object.freeze(['cloud', 'butterfly', 'bird', 'windmill', 'tree', 'house', 'lighthouse', 'boat']);

/** The things Chase can ask about, with the fact that answers (its index in lang/pl.js ISLAND_FACTS). */
export const ASKS = Object.freeze({ cloud: 0, butterfly: 1, bird: 0, windmill: 1, tree: 0, lighthouse: 0 });

/**
 * Something to ask about, or null: she has heard its fact, she can see it, and it has not been asked this session. The
 * one she has answered least comes first. The apple tree only while apples hang on it: without them it is a tree like
 * the others. answered: { bird: { solved: 2 } } (progress.js getSkills().nature).
 */
export function pickQuestion({ told = {}, seen = [], onScreen = STIRS, season = 'summer', answered = {} } = {}) {
  if (onScreen.length < 2) return null; // (nothing to choose from)
  return STIRS.filter((kind) => kind in ASKS && onScreen.includes(kind) && (told[kind] || 0) > ASKS[kind] && !seen.includes(`ask:${kind}`)
    && (kind !== 'tree' || season === 'summer' || season === 'autumn'))
    .sort((a, b) => (answered[a]?.solved || 0) - (answered[b]?.solved || 0))[0] ?? null;
}

/**
 * What to show now: 'kitten' (a rescued one comes over to be petted, once a session), one of STIRS, or
 * a question about one of them ('ask:bird'): never the first thing of a session, and never two running.
 * told: how many facts of each she has heard; seen: what the island has shown this session, oldest first;
 * onScreen: which of them she can see from where she stands. The one she knows least comes first, then the nearest;
 * the same one never comes twice running.
 * @param {{ told?: object, seen?: string[], kittens?: number, onScreen?: readonly string[], season?: string, answered?: object }} p
 */
export function pickMoment({ told = {}, seen = [], kittens = 0, onScreen = STIRS, season, answered } = {}) {
  if (kittens > 0 && seen.length % 3 === 1 && !seen.includes('kitten')) return 'kitten';
  const asks = seen.length && !seen.at(-1).startsWith('ask:') && pickQuestion({ told, seen, onScreen, season, answered });
  if (asks) return `ask:${asks}`;
  const times = (kind) => seen.filter((k) => k === kind).length;
  return STIRS.filter((kind) => onScreen.includes(kind) && `ask:${kind}` !== seen.at(-1) && kind !== seen.at(-1))
    .sort((a, b) => (told[a] || 0) + times(a) - (told[b] || 0) - times(b))[0] ?? null;
}

/**
 * Should the island show something now? After each newly finished game, except right after the session's
 * finale (its own celebration and the thank-you are enough).
 */
export function momentDue({ completed = 0, shownUpTo = 0, finaleJustDone = false }) {
  return completed > shownUpTo && !finaleJustDone;
}
