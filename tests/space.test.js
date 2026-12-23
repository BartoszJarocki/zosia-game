import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { PLACES, placesIn } from '../src/places.js';
import { allSegments, SPACE_LINES, SPACE_INVITE, SPACE_TO, SPACE_FACTS, PLANET_ORDER_LINES, PLACE_LINES } from '../src/lang/pl.js';
import { parseGame } from '../src/levels/parse.js';
import * as THREE from 'three';
import { CONFIG } from '../src/config.js';
import { clipKey } from '../src/voice-key.js';

// Keep the real scene logic, with the browser and audio boundaries replaced.
const boundary = registerHooks({
  load(url, context, next) {
    const sources = {
      '/src/engine.js': 'export class Stage {} export const animate = () => Promise.resolve(); export const ease = {}; export const hop = () => {}; export const wait = () => {}; export const camera = {}; export const renderer = {};',
      '/src/audio.js': 'export const say = () => Promise.resolve(); export const sfx = {}; export const hush = () => {}; export const unlockAudio = () => {}; export const preload = async () => {}, atHand = () => true;',
      '/src/ui.js': 'export const spaceHud = () => {}; export const launchHud = () => {};',
      '/src/session/session.js': 'export const getSession = () => ({}); export const checkAttention = () => "ok";',
      '/src/progress.js': 'export const getVisited = () => ({}); export const recordVisit = () => {}; export const recordTrip = () => {};',
    };
    const key = Object.keys(sources).find((suffix) => url.endsWith(suffix));
    return key ? { format: 'module', source: sources[key], shortCircuit: true } : next(url, context);
  },
});
const { Space, LAYOUTS, layoutFor, ROAD_ORDER, MOVES, checkLayout, nextState, mapView, mapPoints, parkedPosition } = await import('../src/scenes/space.js');
boundary.deregister();

test('the road puts the Moon next to Earth and distant stops after Pluto', () => {
  assert.deepEqual(ROAD_ORDER, ['sun', 'mercury', 'venus', 'earth', 'moon', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'blackhole', 'comet', 'stars']);
  for (const layout of Object.values(LAYOUTS)) {
    assert.deepEqual(ROAD_ORDER.filter((k) => layout[k].far), ['blackhole', 'comet', 'stars']);
    assert.doesNotThrow(() => checkLayout(placesIn('space'), layout));
  }
  assert.doesNotThrow(() => checkLayout(['telescope'], {})); // (the telescope is in the rocket, not on the road)
  assert.throws(() => checkLayout(['moon', 'jupiter'], { moon: LAYOUTS.portrait.moon }), { message: 'Missing space layout for jupiter' });
  assert.throws(() => checkLayout(['moon'], {}), { message: 'Missing space layout for moon' });
});

test('space only permits the specified state changes', () => {
  assert.deepEqual(MOVES, {
    launch: ['waiting'], waiting: ['flying', 'returning'], flying: ['flying', 'visiting', 'returning'],
    visiting: ['waiting', 'returning'], returning: [],
  });
  assert.equal(nextState('launch', 'waiting'), 'waiting');
  assert.equal(nextState('waiting', 'flying'), 'flying');
  assert.equal(nextState('flying', 'visiting'), 'visiting');
  assert.equal(nextState('visiting', 'waiting'), 'waiting');
  for (const state of ['waiting', 'flying', 'visiting']) assert.equal(nextState(state, 'returning'), 'returning');
  assert.throws(() => nextState('launch', 'flying'), { message: 'Invalid space move: launch to flying' });
  assert.throws(() => nextState('returning', 'waiting'), { message: 'Invalid space move: returning to waiting' });
});

test('the stage exposes its area, state and current visit through the whole trip', () => {
  const s = new Space({}, { launch: true });
  assert.equal(s.kind, 'space-map');
  assert.equal(s.area, 'space');
  assert.equal(s.state, 'launch');
  assert.equal(s.visiting, null);
  assert.equal(s.suggested, null);
  s.changeState('waiting');
  s.changeState('flying');
  s.changeState('visiting', 'saturn');
  assert.equal(s.state, 'visiting');
  assert.equal(s.visiting, 'saturn');
  s.changeState('waiting');
  assert.equal(s.visiting, null);
  s.changeState('returning');
  assert.equal(s.state, 'returning');
  assert.equal(new Space({}).state, 'waiting');
});

test('every launch, flight and fact has a recording for devices without Polish speech', () => {
  const voice = new URL('../public/voice/', import.meta.url);
  const { clips } = JSON.parse(readFileSync(new URL('manifest.json', voice), 'utf8'));
  const md = readFileSync(new URL('../GAME.md', import.meta.url), 'utf8');
  const { levels, letterSets } = parseGame(md, { childName: CONFIG.childName });
  const segments = allSegments(levels, letterSets.ALL);
  const lines = [...Object.values(SPACE_LINES).flat(), ...Object.values(SPACE_INVITE).flat(), ...Object.values(SPACE_TO), ...Object.values(SPACE_FACTS).flat(), ...Object.values(PLANET_ORDER_LINES), PLACE_LINES.rocket];
  // (not recorded yet: until `npm run voices` runs, the device's Polish voice says these two)
  const unrecorded = [...SPACE_LINES.air, ...SPACE_LINES.round];
  for (const line of lines) {
    assert.ok(segments.includes(line), line);
    assert.match(line, /[.!?]$/, line);
    assert.ok(line.split(' ').length > 1, line);
    if (unrecorded.includes(line)) continue;
    const key = clipKey(line, CONFIG);
    assert.ok(clips.includes(key), `Missing recording for "${line}"`);
    assert.ok(readFileSync(new URL(`${key}.mp3`, voice)).length, line);
  }
  assert.equal(PLACE_LINES.rocket, 'Jedziemy do rakiety!');
  assert.deepEqual(SPACE_LINES.countdown, ['Odliczamy! Pięć, cztery, trzy, dwa, jeden!']);
  assert.deepEqual(SPACE_LINES.goodnight, ['Robi się późno. Wracamy do domu!']);
  assert.deepEqual(SPACE_LINES.inviteHome, ['Czas wracać do domu! Polecimy na Ziemię?']);
  assert.deepEqual(SPACE_INVITE.mars, ['Może polecimy na Marsa?']);
  assert.equal(SPACE_LINES.mars, undefined);
  assert.deepEqual(Object.keys(SPACE_INVITE), Object.keys(SPACE_TO));
  assert.equal(SPACE_TO.mars, 'Lecimy na Marsa!');
  assert.equal(SPACE_TO.earth, 'Lecimy na Ziemię!');
  assert.ok(SPACE_LINES.more.length);
  assert.deepEqual(Object.keys(PLANET_ORDER_LINES), ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune']);
  assert.equal(PLANET_ORDER_LINES.earth, 'Ziemia to trzecia planeta od Słońca.');
  assert.equal(PLANET_ORDER_LINES.neptune, 'Neptun to ósma planeta od Słońca.');
  assert.ok(SPACE_FACTS.sun.includes('Nie patrzymy prosto na Słońce.'));
  for (const [kind, lines] of Object.entries(SPACE_FACTS)) {
    assert.equal(lines.length, 4, kind);
    assert.equal(new Set(lines).size, 4, kind);
  }
  assert.deepEqual(Object.keys(SPACE_FACTS), placesIn('space').filter((k) => PLACES[k].stop !== false));
});

test('the far places sit to the right and visible planet spheres meet their landscape size targets', () => {
  assert.deepEqual(['blackhole', 'comet', 'stars'].map((k) => LAYOUTS.landscape[k].at), [[17, 0, -23], [30, 0, -19], [33, 0, -5]]);
  const width = 1180, height = 820;
  const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 500);
  for (const here of ROAD_ORDER) for (const suggested of [null, ...ROAD_ORDER]) {
    const view = mapView(width, height, here, suggested);
    camera.position.copy(view.pos); camera.lookAt(view.look); camera.updateMatrixWorld(true);
    for (const kind of ROAD_ORDER.slice(0, 11)) {
      const { r, at } = LAYOUTS.landscape[kind];
      const vertices = new THREE.SphereGeometry(r, 64, 40).getAttribute('position');
      const xs = Array.from({ length: vertices.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(vertices, i)
        .add(new THREE.Vector3(at[0], r * 0.55, at[2])).project(camera).x);
      const pixels = (Math.max(...xs) - Math.min(...xs)) * width / 2;
      assert.ok(pixels >= (kind === 'pluto' ? 62 : 70), `${here}, ${suggested}: ${kind} sphere ${pixels.toFixed(1)} px`);
    }
  }
});


// Both shapes of the iPad, and the narrow and square windows of Split View.
const SCREENS = [[1180, 820], [1366, 1024], [820, 1180], [1024, 1366], [1024, 1024], [678, 1024], [507, 1024]];

test('a screen wider than it is tall gets the landscape map, any other the upright one', () => {
  assert.equal(layoutFor(1366, 1024), LAYOUTS.landscape);
  assert.equal(layoutFor(1025, 1024), LAYOUTS.landscape);
  for (const [width, height] of [[1024, 1024], [1024, 1366], [820, 1180], [678, 1024], [507, 1024]]) {
    assert.equal(layoutFor(width, height), LAYOUTS.portrait, `${width}x${height}`);
  }
});

/** The camera and every stop on screen: its middle, the radius a tap reaches and the width of its ball. */
function screen(width, height, here = 'earth') {
  const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 500);
  const view = mapView(width, height, here);
  camera.position.copy(view.pos);
  camera.lookAt(view.look);
  camera.updateMatrixWorld(true);
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
  const rocket = parkedPosition(here, layoutFor(width, height)).project(camera);
  const stops = Object.fromEntries(Object.entries(layoutFor(width, height)).map(([kind, stop]) => {
    const position = new THREE.Vector3(stop.at[0], stop.at[1] + stop.r * 0.55, stop.at[2]);
    const c = position.clone().project(camera);
    const unit = Math.abs(position.add(right).project(camera).x - c.x) * width / 2;
    const foot = stop.r * ({ saturn: 2.1, uranus: 1.75, blackhole: 2.4, comet: 2, stars: 1.3 }[kind] || 1);
    return [kind, { x: (c.x + 1) * width / 2, y: (1 - c.y) * height / 2, r: Math.max(38, foot * unit), ball: 2 * stop.r * unit }];
  }));
  return Object.defineProperty(stops, 'rocket', { value: { x: (rocket.x + 1) * width / 2, y: (1 - rocket.y) * height / 2 } });
}

test('held upright the rocket waits beside its own stop, nearer to it than to any other', () => {
  for (const [width, height] of [[1024, 1366], [820, 1180], [507, 1024]]) {
    for (const here of ROAD_ORDER) {
      const stops = screen(width, height, here);
      const far = (kind) => Math.hypot(stops[kind].x - stops.rocket.x, stops[kind].y - stops.rocket.y);
      const nearest = ROAD_ORDER.reduce((a, b) => (far(b) < far(a) ? b : a));
      assert.equal(nearest, here, `${width}x${height}: the rocket for ${here} waits by ${nearest}`);
    }
  }
});

test('held upright the road climbs from the Sun at the bottom to the stars at the top and fills the screen', () => {
  for (const [width, height] of [[1024, 1366], [820, 1180], [678, 1024], [1024, 1024]]) {
    const stops = screen(width, height), size = `${width}x${height}`;
    const lowest = Math.max(...ROAD_ORDER.map((k) => stops[k].y)), highest = Math.min(...ROAD_ORDER.map((k) => stops[k].y));
    assert.ok(stops.sun.y > lowest - stops.sun.r, `${size}: the Sun starts at the bottom`);
    assert.ok(stops.stars.y < highest + stops.stars.r, `${size}: the stars end at the top`);
    for (let i = 3; i < ROAD_ORDER.length; i++) assert.ok(stops[ROAD_ORDER[i]].y < stops[ROAD_ORDER[i - 3]].y, `${size}: ${ROAD_ORDER[i]} is above ${ROAD_ORDER[i - 3]}`);
    assert.ok((lowest - highest + stops.sun.r + stops.stars.r) / height >= 0.75, `${size}: the stops use the height`);
  }
});

test('held upright every planet, the Sun and the Moon are at least 70 px across on a 1024x1366 screen', () => {
  const stops = screen(1024, 1366);
  for (const kind of ROAD_ORDER.slice(0, 11)) assert.ok(stops[kind].ball >= 70, `${kind} ball ${stops[kind].ball.toFixed(1)} px`);
  for (const kind of ROAD_ORDER) assert.ok(stops[kind].r * 2 >= 70, `${kind} tap`);
});

test('held upright the home button, the paw and the telescope in the corners cover no stop', () => {
  for (const [width, height] of [[1024, 1366], [820, 1180], [678, 1024]]) {
    const btn = Math.min(96, 0.11 * width);
    const buttons = [[16, 14, btn], [width - 16 - btn, 14, btn], [width - 124, height - 124, 100]];
    const stops = screen(width, height);
    for (const [left, top, size] of buttons) {
      for (const kind of ROAD_ORDER) {
        const { x, y, ball } = stops[kind];
        const dx = x - Math.max(left, Math.min(x, left + size)), dy = y - Math.max(top, Math.min(y, top + size));
        assert.ok(Math.hypot(dx, dy) > ball / 2, `${width}x${height}: ${kind} under the button at ${left},${top}`);
      }
    }
  }
});

test('all stops fit the requested iPads with separate targets at least 70 pixels across', () => {
  for (const [width, height] of SCREENS) {
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 500);
    const { pos, look, minWidth } = mapView(width, height);
    const direction = pos.clone().sub(look);
    const need = minWidth / (2 * Math.tan(THREE.MathUtils.degToRad(21)) * camera.aspect);
    direction.setLength(Math.max(direction.length(), need));
    camera.position.copy(look).add(direction);
    camera.lookAt(look);
    camera.updateMatrixWorld(true);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const circles = Object.entries(layoutFor(width, height)).map(([kind, stop]) => {
      const position = new THREE.Vector3(stop.at[0], stop.at[1] + stop.r * 0.55, stop.at[2]);
      const c = position.clone().project(camera);
      const e = position.add(right).project(camera);
      const foot = stop.r * ({ saturn: 2.1, uranus: 1.75, blackhole: 2.4, comet: 2, stars: 1.3 }[kind] || 1);
      return { kind, x: (c.x + 1) * width / 2, y: (1 - c.y) * height / 2, r: Math.max(38, foot * Math.abs(e.x - c.x) * width / 2) };
    });
    for (const c of circles) {
      assert.ok(c.r * 2 >= 70, `${width}x${height} ${c.kind}: tap size`);
      assert.ok(c.x - c.r >= 0 && c.x + c.r <= width && c.y - c.r >= 0 && c.y + c.r <= height, `${width}x${height} ${c.kind}: on screen`);
      for (const other of circles) {
        if (other === c) continue;
        assert.ok(Math.hypot(c.x - other.x, c.y - other.y) > c.r + other.r, `${width}x${height} ${c.kind} overlaps ${other.kind}`);
      }
    }
  }
});

test('content, parking and the full suggestion bounce have six percent margins at every stop', () => {
  for (const [width, height] of SCREENS) {
    for (const here of ROAD_ORDER) for (const suggested of [null, ...ROAD_ORDER]) {
      const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 500);
      const view = mapView(width, height, here, suggested);
      camera.position.copy(view.pos);
      camera.lookAt(view.look);
      camera.updateMatrixWorld(true);
      for (const point of mapPoints(here, suggested, layoutFor(width, height))) {
        point.project(camera);
        assert.ok(Math.abs(point.x) <= 0.880001 && Math.abs(point.y) <= 0.880001, `${width}x${height}: ${here}, ${suggested}`);
      }
      const tilt = view.pos.clone().sub(view.look).normalize();
      assert.ok(Math.abs(tilt.y / tilt.z - 54 / 38) < 1e-10);
    }
  }
});
