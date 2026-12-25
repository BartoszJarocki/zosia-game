/** What she can find through the binoculars, and the stop of the bay where she meets it. */
export const SEA_THINGS = {
  buoy: ['buoy'], seal: ['seal'], lighthouse: ['lighthouse'], gull: ['gulls'], boat: ['port'],
  crab: ['reef'], octopus: ['reef'], coral: ['reef'], shell: ['island', 'shallows'],
};
// What could pass for the right answer is never beside it: a lighthouse shows boats the way too, and the buoy shines at night.
const EXCLUDE = { buoy: ['lighthouse'], lighthouse: ['buoy'] };

/** The Binoculars' subject (see SPACE_QUIZ in telescope.js). Every thing has a question of its own. */
export const SEA_QUIZ = {
  skill: 'sea', places: Object.keys(SEA_THINGS), features: Object.keys(SEA_THINGS), stopsOf: (kind) => SEA_THINGS[kind],
  foil: (target, kind) => !EXCLUDE[target]?.includes(kind),
};
