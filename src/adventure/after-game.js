// After a finished game the island shows her one thing: something she has not asked about yet stirs by itself (the
// cloud rains, the bird flies round its tree), and Chase and Zosia turn to look. Nothing glows, nothing asks for a
// tap, and it happens once. If she taps it, it tells her what she saw (scenes/hub-living.js).
// Pure (which one, and when), so it is testable.

/** What can stir, the ones nearest to the cruiser first. */
export const STIRS = Object.freeze(['cloud', 'butterfly', 'bird', 'windmill', 'tree', 'house', 'lighthouse', 'boat']);

/**
 * What to show now: 'kitten' (a rescued one comes over to be petted, once a session), or one of STIRS.
 * told: how many facts of each she has heard; seen: what the island has shown this session, oldest first;
 * onScreen: which of them she can see from where she stands. The one she knows least comes first, then the nearest;
 * the same one never comes twice running.
 * @param {{ told?: object, seen?: string[], kittens?: number, onScreen?: readonly string[] }} p
 */
export function pickMoment({ told = {}, seen = [], kittens = 0, onScreen = STIRS } = {}) {
  if (kittens > 0 && seen.length % 3 === 1 && !seen.includes('kitten')) return 'kitten';
  const times = (kind) => seen.filter((k) => k === kind).length;
  return STIRS.filter((kind) => onScreen.includes(kind) && kind !== seen.at(-1))
    .sort((a, b) => (told[a] || 0) + times(a) - (told[b] || 0) - times(b))[0] ?? null;
}

/**
 * Should the island show something now? After each newly finished game, except right after the session's
 * finale (its own celebration and the thank-you are enough).
 */
export function momentDue({ completed = 0, shownUpTo = 0, finaleJustDone = false }) {
  return completed > shownUpTo && !finaleJustDone;
}
