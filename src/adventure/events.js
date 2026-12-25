// Adventure Bay events: little stories on the island that point at a place ("Ojej! Kotek potrzebuje pomocy!").
// They are a friendlier way to say what the session director suggests, never locks: every place stays tappable.
// Every place she can be sent to has one. Drawn by scenes/hub-stories.js. Pure, so it is testable.
//
//   id        what happens on the island
//   mission   the place it points at
//   line      T[line]() says it (lang/pl.js); the short ones are followed by "Może na pocztę? Dotknij gwiazdki!"
//   rescue    someone needs help: the drive there has the siren and the police lights
//   seasons   only then is it true (ants sleep through the winter); left out: all year

const suggests = (place) => ({ step, suggested }) => step === 'mission' && suggested === place;
const story = (id, mission, line, more) => ({ id, mission, line, when: suggests(mission), ...more });

export const EVENTS = Object.freeze([
  { id: 'lookout-alarm', mission: 'lookout', line: 'eventAlarm', rescue: true, when: ({ step }) => step === 'finale' },
  story('lost-kitten', 'letters', 'eventKitten', { rescue: true }),
  story('balloons-escaping', 'balloons', 'eventBalloons', { rescue: true }),
  story('train-waits', 'name', 'eventTrain'),
  story('car-blocked', 'cones', 'eventCar'),
  story('ducklings', 'stones', 'eventDucks'),
  story('hungry-chase', 'counting', 'eventHungry'),
  story('parcels-lost', 'delivery', 'eventParcels'),
  story('ants', 'picnic', 'eventAnts', { seasons: ['spring', 'summer', 'autumn'] }),
  story('bird-guest', 'picnic', 'eventBird', { seasons: ['winter'] }),
  story('wheel-lost', 'garage', 'eventWheel'),
  story('lift-runs', 'lookout', 'eventLift'),
  story('rocket-ready', 'rocket', 'eventRocket'),
  story('seal-visits', 'harbour', 'eventSeal'),
]);

/**
 * The event to show in the hub now, or null (at most one at a time).
 * @param {{ step: 'mission'|'finale'|'free', suggested: string|null, season?: string }} ctx  from the session director, and world/season.js
 */
export function pickEvent(ctx) {
  return EVENTS.find((e) => e.when(ctx) && (!e.seasons || e.seasons.includes(ctx.season ?? 'summer'))) || null;
}

export const eventById = (id) => EVENTS.find((e) => e.id === id) || null;

/** Remember a finished event (unique ids, newest last, capped). Mutates world. Returns whether it changed. */
export function recordEvent(world, id, max = 50) {
  if (!eventById(id)) return false;
  const list = world.completedEvents;
  const i = list.indexOf(id);
  if (i !== -1) list.splice(i, 1);
  list.push(id);
  if (list.length > max) list.splice(0, list.length - max);
  return i === -1;
}
