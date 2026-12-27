// The season on the island: the one of the iPad's date, by the Polish school calendar. Only what grows changes its look
// (trees, bushes, grass, the hills); every place stays where it is. Pure, so it is testable. world/nature.js draws the
// plants, world/falling.js what falls, scenes/hub-living.js keeps the living things true to it.
export const SEASONS = Object.freeze(['spring', 'summer', 'autumn', 'winter']);

/** 21 March, 22 June, 23 September, 22 December. */
export function seasonOf(date) {
  const day = (date.getMonth() + 1) * 100 + date.getDate();
  return day >= 1222 || day < 321 ? 'winter' : day < 622 ? 'spring' : day < 923 ? 'summer' : 'autumn';
}

/** The island's ground and grass. blades, flowers: how much of the summer's. place: the lawn a place stands on (its own green without one). */
export const LAWN = Object.freeze({
  spring: { ground: '#69c455', blades: 1, flowers: 1.4 },
  summer: { ground: '#5dbb4f', blades: 1, flowers: 1 },
  autumn: { ground: '#9aab4e', place: '#c5c069', blades: 0.8, flowers: 0.15, tints: ['#a9a653', '#b99a48', '#8f9d50', '#c2ab5e'] },
  winter: { ground: '#e3ecf6', place: '#f7fbff', blades: 0.12, flowers: 0, tints: ['#c9c6a4', '#b9bd9c', '#d5d3ba', '#c2c8ae'] },
});

/** The mainland across the bay (nature.js makeHills). */
export const HILLS = Object.freeze({
  spring: { color: '#63c25d' }, summer: { color: '#58b957' },
  autumn: { color: '#b7a04c', shade: '#a8773f', leaves: ['#e39a35', '#d4662f', '#e2bd43', '#c14b33'] },
  winter: { color: '#e6eef7', shade: '#cfdcea', leaves: ['#f3f8fd', '#dfe9f3', '#ffffff', '#d5e1ee'], pines: '#a9c5c4' },
});
