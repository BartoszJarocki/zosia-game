import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';

// A planet looks the same in its game as on the Kosmos map: every canvas remembers what was drawn on it, so two pictures can be compared.

const noop = () => {};
const canvases = [];
globalThis.window = { addEventListener: noop, removeEventListener: noop, innerWidth: 1180, innerHeight: 820 };
globalThis.innerWidth = 1180;
globalThis.innerHeight = 820;
globalThis.location = { search: '' };
globalThis.document = { createElement() {
  const canvas = { width: 0, height: 0, drawn: [] };
  const gradient = (name) => (...args) => ({ name, args, stops: [], addColorStop(at, colour) { this.stops.push([at, colour]); } });
  const ctx = new Proxy({ canvas, createRadialGradient: gradient('radial'), createLinearGradient: gradient('linear'), measureText: () => ({ width: 30 }) }, {
    get: (o, k) => k in o ? o[k] : (...args) => { canvas.drawn.push([k, ...args.filter((a) => typeof a !== 'object')]); },
    set: (o, k, v) => { o[k] = v; canvas.drawn.push([k, JSON.stringify(v)]); return true; },
  });
  canvas.getContext = () => ctx;
  canvases.push(canvas);
  return canvas;
} };
const saved = new Map();
globalThis.localStorage = { getItem: (k) => saved.get(k), setItem: (k, v) => saved.set(k, v) };

const engine = readFileSync(new URL('../src/engine.js', import.meta.url), 'utf8');
const stage = engine.slice(engine.indexOf('export class Stage'), engine.indexOf('\nlet current'));
registerHooks({ load(url, context, next) {
  let source;
  if (url.endsWith('?raw')) source = `export default ${JSON.stringify(readFileSync(new URL(url), 'utf8'))};`;
  if (url.endsWith('/src/engine.js')) source = `import * as THREE from 'three';
    export const camera = new THREE.PerspectiveCamera(42, 1180 / 820, 0.1, 500);
    export const post = { tier: 'medium' };
    export const renderer = { getRenderTarget: () => null, setRenderTarget: () => {}, render: () => {} };
    export const ease = new Proxy({}, { get: () => (x) => x });
    export const animate = () => new Promise(() => {}), wait = () => new Promise(() => {}), hop = async () => {};
    export const shakeNo = () => {}, addSkyAndLights = () => {};
    ${stage}`;
  if (url.endsWith('/src/audio.js')) source = `export const preload = async () => {}, atHand = () => true; export const say = async () => {}, hush = () => {}, unlockAudio = () => {}, sfx = new Proxy({}, { get: () => () => {} });`;
  if (url.endsWith('/src/ui.js')) source = `const noop = () => {};
    export const badges = { get: () => ({}), add: () => ({}) };
    export const missionHud = noop, bubble = noop, hideBubble = noop, nudgeBubble = noop, setProgress = noop, setRounds = noop, celebrate = noop, spaceHud = noop, launchHud = noop;`;
  return source ? { format: 'module', source, shortCircuit: true } : next(url, context);
} });

const { camera } = await import('../src/engine.js');
const { starField, surface } = await import('../src/world/space-art.js');
const GAMES = {};
for (const kind of ['mercury', 'venus', 'moon', 'mars', 'jupiter', 'saturn', 'pluto', 'blackhole', 'comet', 'stars', 'telescope']) {
  GAMES[kind] = Object.values(await import(`../src/scenes/${kind}.js`)).find((v) => typeof v === 'function' && /Mission$/.test(v.name));
}

const drawing = (map) => JSON.stringify(map.image.drawn);
const build = (kind) => { const s = new GAMES[kind]({}); s.build(); return s; };
const leave = (s) => { s.alive = false; s.exit(); };
const maps = (s) => {
  const found = [];
  s.scene.traverse((o) => { if (o.isMesh && o.material.map) found.push(o.material.map); });
  return found;
};
const seen = (o, width, height, s) => { // where a point shows on her screen, 0 to 1 across
  const eye = new THREE.PerspectiveCamera(camera.fov, width / height, 0.1, 500);
  const look = s.view.look, back = s.view.pos.clone().sub(look);
  const far = Math.max(back.length(), s.view.minWidth / (2 * Math.tan(THREE.MathUtils.degToRad(eye.fov / 2)) * eye.aspect));
  eye.position.copy(look).addScaledVector(back.normalize(), far);
  eye.lookAt(look);
  eye.updateMatrixWorld();
  return (1 + o.clone().project(eye).x) / 2;
};

for (const kind of ['mercury', 'venus', 'moon', 'jupiter', 'saturn', 'pluto', 'blackhole', 'comet', 'stars']) {
  test(`${kind} has the stars of the Kosmos map behind it, filling the screen without stretching`, () => {
    const s = build(kind), mesh = s.scene.getObjectByName('sky');
    assert.ok(mesh, 'a flat colour is not a sky');
    assert.ok(mesh.material.toneMapped, 'paler than on the map');
    const sky = mesh.material.uniforms.t2D.value;
    assert.equal(drawing(sky), drawing(starField()));
    for (const aspect of [4 / 3, 3 / 4, 1180 / 820, 2.4]) {
      mesh.onBeforeRender(null, s.scene, { aspect });
      assert.ok(Math.abs((sky.repeat.x * 2) / sky.repeat.y - aspect) < 1e-9, `stretched at ${aspect}`);
      assert.ok(sky.repeat.x <= 1 && sky.repeat.y <= 1);
    }
    leave(s);
  });
}

test('the telescope looks into the stars of the map', () => {
  const s = build('telescope');
  assert.ok(maps(s).some((m) => drawing(m) === drawing(starField())));
  leave(s);
});

test('by day the sky of Mars is dusty tan', () => {
  const s = build('mars'), { r, g, b } = s.scene.background;
  assert.ok(r > g && g > b, `${r} ${g} ${b}`);
  leave(s);
});

for (const [kind, planet] of [['venus', 'venus'], ['jupiter', 'jupiter'], ['saturn', 'saturn'], ['pluto', 'pluto'], ['moon', 'earth'], ['mercury', 'sun'], ['comet', 'sun']]) {
  test(`${planet} in the ${kind} game is the one on the map`, () => {
    const s = build(kind);
    assert.ok(maps(s).some((m) => drawing(m) === drawing(surface(planet))));
    leave(s);
  });
}

test('the balls she compares by size are the planets on the map', () => {
  const s = build('jupiter');
  for (const planet of ['jupiter', 'earth', 'sun']) assert.equal(drawing(s.makeBall(planet, 0).material.map), drawing(surface(planet)));
  leave(s);
});

for (const kind of ['mercury', 'moon']) test(`the craters underfoot on ${kind} are round`, () => {
  const s = build(kind);
  const land = maps(s).find((m) => m.image.width === m.image.height && m.image.width === 1024);
  const craters = land.image.drawn.filter(([op]) => op === 'ellipse');
  assert.ok(craters.length > 100);
  assert.ok(craters.every(([, , , rx, ry]) => Math.abs(rx / ry - 1) < 0.1));
  leave(s);
});

test('the Sun shows at the left edge, so every comet points its tail away from it', () => {
  const s = build('comet');
  for (const [width, height] of [[1180, 820], [1366, 1024], [820, 1180], [1024, 1366]]) {
    camera.aspect = width / height;
    s.update(0.016, 1);
    const right = s.sun.position.clone();
    right.x += 2.6;
    const edge = seen(right, width, height, s);
    assert.ok(edge > 0.03 && edge < 0.2, `${width}x${height}: ${edge.toFixed(2)}`);
  }
  leave(s);
});

test('the sky is painted once for every game and leaves the GPU with the game', () => {
  const before = canvases.filter((c) => c.width === 2048).length;
  for (const kind of ['venus', 'saturn', 'stars']) {
    const s = build(kind);
    let freed = 0;
    s.scene.getObjectByName('sky').material.uniforms.t2D.value.addEventListener('dispose', () => freed++);
    leave(s);
    assert.equal(freed, 1, kind);
  }
  assert.equal(canvases.filter((c) => c.width === 2048).length, before);
});

const OPEN_SKY = ['mercury', 'venus', 'moon', 'jupiter', 'saturn', 'pluto', 'blackhole', 'comet', 'stars'];

test('a game she has left lets go of the sky, so nothing keeps that game in memory', () => {
  for (const kind of OPEN_SKY) {
    const s = build(kind), sky = s.scene.getObjectByName('sky');
    leave(s);
    assert.ok(sky.parent === null, `${kind} is still held`);
  }
});

test('the next game keeps its sky, whether it is built after the last one is left or before', () => {
  const first = build('venus');
  leave(first);
  const next = build('saturn');
  assert.ok(next.scene.getObjectByName('sky'), 'built after');
  const early = build('stars');
  leave(next);
  assert.ok(early.scene.getObjectByName('sky'), 'built before');
  leave(early);
});

test('the sky is dimmed only over the sunlit ground of Mercury and the Moon', () => {
  for (const kind of ['mercury', 'venus', 'moon', 'jupiter', 'saturn', 'pluto', 'blackhole', 'comet', 'stars']) {
    const s = build(kind), light = s.scene.getObjectByName('sky').material.uniforms.backgroundIntensity.value;
    if (kind === 'mercury' || kind === 'moon') assert.ok(light < 1, `${kind}: ${light}`);
    else assert.equal(light, 1, kind);
    leave(s);
  }
});

test('the big Pluto keeps its painted heart turned away, so she sees only the heart she fills', () => {
  const s = build('pluto');
  s.scene.updateMatrixWorld(true);
  const painted = surface('pluto'), meshes = s.scene.getObjectsByProperty('isMesh', true);
  const ball = meshes.find((o) => o.material.map && drawing(o.material.map) === drawing(painted));
  const ops = painted.image.drawn, first = ops.findIndex(([op]) => op === 'bezierCurveTo');
  const curves = ops.filter(([op]) => op === 'bezierCurveTo').map(([, ...n]) => n);
  assert.equal(curves.length, 2, 'the painted heart is two curves');
  const outline = [];
  let from = ops[first - 1].slice(1);
  for (const [ax, ay, bx, by, x, y] of curves) {
    for (let t = 0; t <= 1; t += 0.1) {
      const k = [(1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t ** 2, t ** 3];
      outline.push([k[0] * from[0] + k[1] * ax + k[2] * bx + k[3] * x, k[0] * from[1] + k[1] * ay + k[2] * by + k[3] * y]);
    }
    from = [x, y];
  }
  const { position, normal, uv } = ball.geometry.attributes;
  const half = painted.image.width / 2, tall = painted.image.height / 2; // (it is drawn at double size)
  for (const [x, y] of outline) {
    const off = (i) => Math.hypot(uv.getX(i) - x / half, uv.getY(i) - (1 - y / tall));
    let near = 0;
    for (let i = 1; i < uv.count; i++) if (off(i) < off(near)) near = i;
    const at = new THREE.Vector3().fromBufferAttribute(position, near).applyMatrix4(ball.matrixWorld);
    const out = new THREE.Vector3().fromBufferAttribute(normal, near).transformDirection(ball.matrixWorld);
    assert.ok(out.dot(s.view.pos.clone().sub(at)) < 0, `the heart shows at ${x.toFixed(0)},${y.toFixed(0)}`);
  }
  leave(s);
});
