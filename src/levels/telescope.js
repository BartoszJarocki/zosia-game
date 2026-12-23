import { PLACES } from '../places.js';

export const SPACE_PLACES = Object.keys(PLACES).filter((kind) => PLACES[kind].area === 'space' && PLACES[kind].stop !== false && kind !== 'stars');
export const PLANETS = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'];
export const FEATURES = ['saturn', 'mars', 'earth', 'jupiter', 'comet', 'pluto', 'sun', 'venus', 'uranus', 'neptune', 'moon'];
// What could pass for the right answer is never beside it. Pluto lies on its side too, and comets and the black hole are
// far away. Earth is named by the moon's question, so it is not offered as an answer to it.
const EXCLUDE = {
  saturn: ['uranus'], mars: ['jupiter', 'sun'], sun: ['comet', 'blackhole'],
  venus: ['sun', 'blackhole'], uranus: ['saturn', 'pluto'], neptune: ['pluto', 'comet', 'blackhole'], moon: ['earth'],
};
const SMALL = ['mercury', 'mars', 'moon', 'pluto'];

export function distractors(level, target) {
  return level.pool.filter((kind) => kind !== target && (level.ask !== 'feature'
    || (target === 'jupiter' ? SMALL.includes(kind) : !EXCLUDE[target]?.includes(kind))));
}

export function itemsFor(level) {
  return level.ask === 'order'
    ? PLANETS.slice(0, -1).filter((kind, i) => level.pool.includes(kind) && level.pool.includes(PLANETS[i + 1])).map((kind) => `space:${kind}`)
    : level.pool;
}

/** The road an order round draws: the Sun, then the level's planets in the order they lie from it. */
export const roadOf = (level) => ['sun', ...PLANETS.filter((kind) => level.pool.includes(kind))];

export function questionFor(level, item, rng = Math.random) {
  const after = level.ask === 'order' ? item.slice('space:'.length) : null;
  const target = after ? PLANETS[PLANETS.indexOf(after) + 1] : item;
  const shuffled = (items) => {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  const options = shuffled([target, ...shuffled(distractors(level, target)).slice(0, level.choices - 1)]);
  return { skill: after ? 'sequence' : 'space', item, target, after, options };
}

/**
 * The last question of a run after she has been to places this sitting: about one of them, one she has not been asked
 * about if there is one. It asks what is special there, or its name where there is no such question and in a gentler
 * run. Never about just, the place she has this moment answered. null (ask as usual) with no other visit, and where the
 * run only matches pictures.
 */
export function visitQuestion(level, visited = {}, asked = {}, rng = Math.random, just = null) {
  if (level.ask === 'match') return null;
  const been = SPACE_PLACES.filter((kind) => visited[kind] && kind !== just);
  if (!been.length) return null;
  const fresh = been.filter((kind) => !asked[kind]);
  const from = fresh.length ? fresh : been;
  const target = from[Math.floor(rng() * from.length)];
  const special = !level.assist && FEATURES.includes(target) && distractors({ ...level, ask: 'feature' }, target).length >= level.choices - 1;
  const ask = special ? 'feature' : 'name';
  return { ...questionFor({ ...level, ask }, target, rng), ask };
}
