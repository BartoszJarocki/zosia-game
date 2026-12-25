import * as THREE from 'three';
import { animate, ease, hop, wait, camera, renderer } from '../engine.js';
import { mat, mesh, rbox, star } from '../models.js';
import { makeGirl, makePup } from '../characters.js';
import { paintWhole } from '../fx/optimize.js';
import { makeBush, makeCloud, makeHills, makeTree } from '../world/nature.js';
import { makeWater } from '../world/water.js';
import { makeChannelBuoy, makeCrab, makeGull, makeLittleBoat, makeSeal as sealModel } from '../world/sea-life.js';
import { FRAME, SEA_SHOWS } from '../world/sea-facts.js';
import { say, sfx, hush, unlockAudio } from '../audio.js';
import { SEA_LINES, SEA_TO, SEA_INVITE, SEA_FACTS, SEA_NAMES } from '../lang/pl.js';
import { PLACES, placesIn } from '../places.js';
import { mapDecision, suggestStop } from '../session/map.js';
import { spaceHud, boatHud } from '../ui.js';
import { AreaMap, fitView, makeHome, WIPE_MS } from './area-map.js';
import { BAY_LAYOUT, SEA_ORDER, checkLayout } from '../levels/sea.js';
export { MOVES, nextState, flightMs } from './area-map.js';
export { BAY_LAYOUT as LAYOUT, SEA_ORDER as ROAD_ORDER, checkLayout } from '../levels/sea.js';

const TAU = Math.PI * 2;

function paint(w, h, draw) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.userData.sea = true;
  return t;
}

const face = (() => {
  const aim = new THREE.PerspectiveCamera();
  aim.position.set(0, 54, 38);
  aim.lookAt(0, 0, 0);
  return aim.quaternion.clone();
})();
const RIGHT = new THREE.Vector3(1, 0, 0).applyQuaternion(face);
const UP = new THREE.Vector3(0, 1, 0).applyQuaternion(face);
const FORWARD = new THREE.Vector3(0, 0, 1).applyQuaternion(face);
const FLAT_RIGHT = new THREE.Vector3(RIGHT.x, 0, RIGHT.z).normalize();
const FLAT_FORWARD = new THREE.Vector3(FORWARD.x, 0, FORWARD.z).normalize();
const PAD_VIEW = { pos: new THREE.Vector3(0, 7, 16), look: new THREE.Vector3(0, 1.8, -1.6), minWidth: 13 };
const VISIT_ANGLE = THREE.MathUtils.degToRad(30);
/** The room between a stop's name and its card has its middle this much higher than the screen's, in screen heights. */
const ABOVE_MIDDLE = 0.052;
/** How much water is seen round a stop, in radii: more where its picture happens on the water. */
const VISIT_WIDTH = { island: 3.6, buoy: 3.9 };
const WATER_Y = -0.3;
const LAUNCH = {
  island: { x: 0, z: -8, r: 5 },
  boat: { x: 2.3, z: 1.4, y: -0.55, scale: 1.6 },
};
const PAD_RIM = 0.94;
const padMaterials = new Map();
/** The round pad every stop stands on: its colour with a white rim, so each stop is a place on the sea (as on the space map). */
const patch = (r, color) => {
  if (!padMaterials.has(color)) {
    const map = paint(128, 128, (c, w) => {
      c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, w);
      c.fillStyle = color; c.beginPath(); c.arc(w / 2, w / 2, (w / 2) * PAD_RIM, 0, TAU); c.fill();
    });
    padMaterials.set(color, new THREE.MeshBasicMaterial({ map }));
  }
  const m = mesh(new THREE.CircleGeometry(r / PAD_RIM, 40), padMaterials.get(color), { y: 0.03, rx: -Math.PI / 2, shadow: false });
  m.userData.patch = true;
  return m;
};

function smoothWater(opts) {
  const water = makeWater(opts);
  water.material.normalScale.setScalar(0.12);
  water.material.clearcoatNormalScale.setScalar(0.08);
  water.material.roughness = 0.32;
  return water;
}

const boxPoints = (center, x, y, z = 0) => {
  const points = [];
  for (const dx of [-x, x]) for (const dy of [-y, y]) for (const dz of [-z, z]) points.push(new THREE.Vector3(dx, dy, dz).applyQuaternion(face).add(center));
  return points;
};
const discPoints = (kind) => {
  const { at, r } = BAY_LAYOUT[kind], edge = r + 0.18;
  return boxPoints(new THREE.Vector3(at[0], 0, at[2]), edge, 0.15, edge);
};
const starPosition = (kind) => new THREE.Vector3(BAY_LAYOUT[kind].at[0], BAY_LAYOUT[kind].height + 1.5, BAY_LAYOUT[kind].at[2]);
const parkedPosition = (kind) => {
  const { at, r } = BAY_LAYOUT[kind];
  const inward = new THREE.Vector3(-at[0], 0, -at[2]).normalize();
  return new THREE.Vector3(at[0], 1, at[2]).addScaledVector(inward, r + 2.4);
};

export function mapPoints(here = 'island', suggested = null) {
  const points = SEA_ORDER.flatMap((kind) => {
    const { at, r, height } = BAY_LAYOUT[kind];
    return [...discPoints(kind), ...boxPoints(new THREE.Vector3(at[0], height / 2, at[2]), r, height / 2, r)];
  });
  points.push(...boxPoints(parkedPosition(here), 1.4, 1.5, 1.7));
  if (suggested && PLACES[suggested]?.stop !== false) points.push(...boxPoints(starPosition(suggested), 1.1, 1.1, 0.2));
  return points;
}

export function mapView(width, height, here = 'island', suggested = null, fov = 42) {
  return fitView(mapPoints(here, suggested), width, height, face, FORWARD, fov);
}

function makeIsland(r) {
  const g = new THREE.Group();
  g.add(patch(r, '#a5f3fc'));
  const base = new THREE.Group();
  base.add(mesh(new THREE.CylinderGeometry(r * 0.82, r, 0.55, 32), mat('#f4d88f', { roughness: 1 }), { y: 0.3, shadow: false }));
  base.add(mesh(new THREE.CylinderGeometry(r * 0.66, r * 0.78, 0.5, 32), mat('#6fcf62', { roughness: 1 }), { y: 0.75, shadow: false }));
  base.add(makeHome({ wall: '#f4d88f', at: [-r * 0.25, 1, r * 0.12], scale: r * 0.25 }));
  g.add(base);
  for (const [x, z, scale, type, seed] of [[0.42, -0.26, 0.62, 'round', 5], [0.02, -0.46, 0.5, 'birch', 2], [0.5, 0.2, 0.4, 'apple', 7]]) {
    const tree = makeTree({ type, scale: r * scale * 0.5, seed });
    tree.position.set(x * r, 0.95, z * r);
    base.add(tree);
  }
  const bush = makeBush({ scale: r * 0.18, seed: 3 });
  bush.position.set(-r * 0.05, 0.98, r * 0.42);
  base.add(bush);
  paintWhole(base);
  return g;
}

function makeBuoy(r) {
  const g = new THREE.Group();
  g.add(patch(r, '#a5f3fc'));
  const bob = makeChannelBuoy();
  bob.scale.set(r * 1.78, r * 1.4, r * 1.78);
  bob.userData.dynamic = true;
  g.add(bob);
  g.userData.bob = bob;
  return g;
}

function makeShallows(r) {
  const g = new THREE.Group();
  g.add(patch(r, '#fde68a'));
  const shimmer = mesh(new THREE.RingGeometry(r * 0.45, r * 0.96, 36),
    new THREE.MeshBasicMaterial({ color: '#67e8f9', transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }),
    { y: 0.08, rx: -Math.PI / 2, shadow: false });
  shimmer.userData.patch = true;
  g.add(shimmer);
  const ball = new THREE.Group();
  ball.position.set(-r * 0.52, r * 0.45, -r * 0.15);
  ball.add(mesh(new THREE.SphereGeometry(r * 0.45, 20, 14), mat('#f8fafc', { roughness: 0.5 }), { shadow: false }));
  for (const [i, color] of ['#ef4444', '#2563eb', '#f59e0b'].entries()) {
    ball.add(mesh(new THREE.TorusGeometry(r * 0.45, r * 0.05, 8, 24), mat(color),
      { rx: i === 1 ? Math.PI / 2 : 0, ry: i === 2 ? Math.PI / 2 : 0, shadow: false }));
  }
  g.add(ball);
  const duck = new THREE.Group();
  duck.position.set(r * 0.52, r * 0.16, r * 0.1);
  duck.rotation.y = -0.35;
  duck.add(mesh(new THREE.SphereGeometry(r * 0.36, 18, 12), mat('#facc15'), { y: r * 0.26, s: [1.3, 0.8, 1], shadow: false }));
  duck.add(mesh(new THREE.SphereGeometry(r * 0.24, 16, 12), mat('#facc15'), { y: r * 0.62, z: r * 0.24, shadow: false }));
  duck.add(mesh(new THREE.ConeGeometry(r * 0.1, r * 0.22, 10), mat('#f97316'), { y: r * 0.6, z: r * 0.5, rx: Math.PI / 2, shadow: false }));
  for (const x of [-r * 0.07, r * 0.07]) duck.add(mesh(new THREE.SphereGeometry(r * 0.025, 8, 6), mat('#0f172a'), { x, y: r * 0.68, z: r * 0.44, shadow: false }));
  g.add(duck);
  g.userData.shimmer = shimmer;
  g.userData.toys = [ball, duck];
  return g;
}

/** A low rock of a few boulders, flat enough on top to lie on. */
function makeSkerry(r, seed) {
  const g = new THREE.Group(), stone = mat('#9a9184', { roughness: 1 }), wet = mat('#6f695f', { roughness: 0.8 });
  g.add(mesh(new THREE.CylinderGeometry(r * 0.94, r * 0.99, r * 0.1, 26), wet, { y: r * 0.05, shadow: false }));
  for (const [x, z, sx, sy, sz] of [[0, 0, 0.88, 0.32, 0.72], [-0.48, 0.24, 0.46, 0.26, 0.42], [0.5, 0.2, 0.44, 0.24, 0.44], [0.3, -0.42, 0.5, 0.36, 0.4], [-0.36, -0.42, 0.5, 0.3, 0.4]]) {
    g.add(mesh(new THREE.DodecahedronGeometry(r, 1), stone, { x: x * r, y: r * 0.06, z: z * r, s: [sx, sy, sz], ry: seed + x * 4, shadow: false }));
  }
  return g;
}

function makeSeal(r) {
  const g = new THREE.Group();
  g.add(patch(r, '#7dd3fc'), makeSkerry(r, 1));
  const seal = sealModel();
  seal.position.set(-r * 0.02, r * 0.3, r * 0.06);
  seal.rotation.y = 0.14;
  seal.scale.setScalar(r * 0.78);
  seal.userData.dynamic = true;
  g.add(seal);
  g.userData.seal = seal;
  return g;
}

function makeLighthouse(r) {
  const g = new THREE.Group();
  g.add(patch(r, '#bae6fd'));
  const base = new THREE.Group();
  base.add(mesh(new THREE.SphereGeometry(r * 0.85, 20, 14), mat('#a8a29e', { roughness: 0.95 }), { y: 0.12, s: [1.18, 0.55, 1], shadow: false }));
  base.add(mesh(new THREE.CylinderGeometry(r * 0.28, r * 0.41, r * 1.95, 20), mat('#f8fafc', { roughness: 0.7 }), { y: r * 1.02, shadow: false }));
  g.add(base);
  const bands = new THREE.Group();
  for (const y of [0.5, 1.05, 1.6]) bands.add(mesh(new THREE.CylinderGeometry(r * (0.36 - y * 0.045), r * (0.4 - y * 0.045), r * 0.23, 20), mat('#ef4444'), { y: r * y, shadow: false }));
  g.add(bands);
  g.add(mesh(new THREE.CylinderGeometry(r * 0.4, r * 0.4, r * 0.1, 20), mat('#475569'), { y: r * 2.05, shadow: false }));
  const lamp = mesh(new THREE.CylinderGeometry(r * 0.27, r * 0.27, r * 0.4, 18), new THREE.MeshStandardMaterial({ color: '#fff4c0', emissive: '#ffd84a', emissiveIntensity: 2.5, roughness: 0.4 }), { y: r * 2.3, shadow: false });
  g.add(lamp);
  bands.add(mesh(new THREE.ConeGeometry(r * 0.36, r * 0.33, 18), mat('#ef4444'), { y: r * 2.65, shadow: false }));
  g.userData.lamp = lamp;
  return g;
}

function makeGulls(r) {
  const g = new THREE.Group();
  g.add(patch(r, '#a5f3fc'), makeSkerry(r, 2));
  const resting = new THREE.Group();
  for (const [x, z, turn, scale] of [[-0.42, 0.22, -0.7, 0.86], [0.3, -0.18, 0.35, 0.8]]) {
    const one = makeGull();
    for (const wing of one.userData.parts.wings) wing.removeFromParent();
    one.position.set(x * r, r * 0.33, z * r);
    one.rotation.y = turn;
    one.scale.setScalar(r * scale);
    resting.add(one);
  }
  paintWhole(resting); // (they stand still)
  const flying = makeGull();
  flying.userData.pose({ spread: true });
  for (const o of [flying.userData.parts.folded, ...flying.userData.parts.legs]) o.removeFromParent();
  flying.scale.setScalar(r * 0.72);
  flying.position.set(r * 0.1, r * 1.05, r * 0.1);
  flying.userData.dynamic = true;
  g.add(resting, flying);
  g.userData.flying = flying;
  return g;
}

function makeReef(r) {
  const g = new THREE.Group();
  g.add(patch(r, '#67e8f9'));
  const coral = new THREE.Group();
  const colors = ['#fb7185', '#fb923c', '#f472b6'];
  for (const [i, color] of colors.entries()) {
    const x = (i - 1) * r * 0.58;
    const h = r * (0.55 + (i % 2) * 0.25);
    coral.add(mesh(new THREE.CylinderGeometry(r * 0.07, r * 0.12, h, 8), mat(color), { x, y: h * 0.5, z: (i - 1) * r * 0.2, rz: (i - 1) * 0.25, shadow: false }));
    for (const side of [-1, 1]) coral.add(mesh(new THREE.CylinderGeometry(r * 0.05, r * 0.08, h * 0.6, 8), mat(color), { x: x + side * r * 0.24, y: h * 0.75, z: (i - 1) * r * 0.2, rz: side * 0.65, shadow: false }));
    coral.add(mesh(new THREE.SphereGeometry(r * 0.11, 10, 8), mat(color), { x, y: h, z: (i - 1) * r * 0.2, shadow: false }));
  }
  g.add(coral);
  const crab = makeCrab();
  paintWhole(crab);
  crab.position.set(0, r * 0.02, r * 0.52);
  crab.scale.setScalar(r * 0.62);
  crab.userData.dynamic = true;
  g.add(crab);
  const shell = star('#fb923c', r * 0.12, 0.05);
  shell.position.set(-r * 0.55, 0.12, -r * 0.4);
  shell.rotation.x = -Math.PI / 2;
  g.add(shell);
  g.userData.crab = crab;
  return g;
}

function makePort(r) {
  const g = new THREE.Group();
  g.add(patch(r, '#7dd3fc'));
  const base = new THREE.Group();
  base.add(mesh(rbox(r * 2.05, r * 0.18, r * 0.42, 0.05), mat('#b45309', { roughness: 0.9 }), { y: r * 0.3, z: -r * 0.1, shadow: false }));
  for (const x of [-r * 0.8, 0, r * 0.8]) base.add(mesh(new THREE.CylinderGeometry(r * 0.05, r * 0.05, r * 0.5, 8), mat('#92400e'), { x, y: r * 0.04, z: -r * 0.1, shadow: false }));
  g.add(base);
  const boats = [];
  for (const [i, x] of [-r * 0.62, 0, r * 0.62].entries()) {
    const b = new THREE.Group(), boat = makeLittleBoat(['#ef4444', '#2563eb', '#f59e0b'][i]);
    boat.rotation.y = -Math.PI / 2; // (its bow to the open water)
    boat.scale.setScalar(r * 0.74);
    b.userData.dynamic = true;
    b.add(boat);
    b.position.set(x, 0.1, r * 0.38);
    g.add(b);
    boats.push(b);
  }
  g.userData.boats = boats;
  return g;
}

const BUILD = {
  island: makeIsland, buoy: makeBuoy, shallows: makeShallows, seal: makeSeal,
  lighthouse: makeLighthouse, gulls: makeGulls, reef: makeReef, port: makePort,
};

function portraitTexture() {
  return paint(128, 128, (c, w, h) => {
    const bg = c.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#2f6db0'); bg.addColorStop(1, '#173c74');
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    c.fillStyle = '#f6c9a8'; c.beginPath(); c.arc(42, 68, 22, 0, TAU); c.fill();
    c.fillStyle = '#6b3a1e'; c.beginPath(); c.arc(42, 58, 23, Math.PI, TAU); c.fill();
    c.fillStyle = '#22c55e'; c.fillRect(58, 46, 12, 6);
    c.fillStyle = '#3b2414'; c.beginPath(); c.arc(34, 69, 3, 0, TAU); c.arc(50, 69, 3, 0, TAU); c.fill();
    c.fillStyle = '#cf8a45'; c.beginPath(); c.arc(88, 72, 20, 0, TAU); c.fill();
    c.fillStyle = '#5b3216'; c.beginPath(); c.moveTo(72, 58); c.lineTo(80, 42); c.lineTo(86, 58); c.fill();
    c.beginPath(); c.moveTo(90, 58); c.lineTo(101, 40); c.lineTo(106, 58); c.fill();
    c.fillStyle = '#1f55c9'; c.fillRect(72, 48, 32, 7);
    c.fillStyle = '#140c07'; c.beginPath(); c.arc(81, 72, 3, 0, TAU); c.arc(96, 72, 3, 0, TAU); c.fill();
  });
}

function makeCruiser() {
  const g = new THREE.Group();
  g.add(mesh(rbox(1.5, 0.62, 2.9, 0.24), mat('#1e4fbf', { roughness: 0.45 }), { y: 0.4, shadow: false }));
  g.add(mesh(rbox(1.3, 0.18, 2.5, 0.06), mat('#f8fafc', { roughness: 0.5 }), { y: 0.72, shadow: false }));
  g.add(mesh(rbox(1.05, 0.85, 1.0, 0.16), mat('#f8fafc', { roughness: 0.5 }), { y: 1.15, z: -0.4, shadow: false }));
  g.add(mesh(rbox(1.08, 0.16, 1.05, 0.05), mat('#ef4444'), { y: 1.6, z: -0.4, shadow: false }));
  const window = mesh(new THREE.CircleGeometry(0.3, 24), new THREE.MeshBasicMaterial({ color: '#8edbff' }), { y: 1.18, z: 0.115, shadow: false });
  g.add(window);
  g.add(mesh(new THREE.TorusGeometry(0.34, 0.05, 8, 24), mat('#fbbf24', { metalness: 0.3 }), { y: 1.18, z: 0.13, shadow: false }));
  g.add(mesh(new THREE.ConeGeometry(0.16, 0.35, 10), mat('#fbbf24'), { y: 1.85, z: -0.35, shadow: false }));
  g.add(mesh(new THREE.TorusGeometry(0.3, 0.07, 8, 20), mat('#f97316'), { x: 0.77, y: 0.55, z: 0.2, rz: Math.PI / 2, shadow: false }));
  g.userData.window = window;
  return g;
}

function lifeJacket(parent, radius, height, y) {
  const g = new THREE.Group();
  g.position.y = y;
  g.add(mesh(new THREE.CylinderGeometry(radius, radius * 1.06, height, 20, 1, true), mat('#f97316', { side: THREE.DoubleSide }), { shadow: false }));
  g.add(mesh(new THREE.TorusGeometry(radius * 0.96, 0.045, 8, 20), mat('#fde047'), { y: height * 0.34, rx: Math.PI / 2, shadow: false }));
  parent.add(g);
  return g;
}

const SEA = {
  kind: 'sea-map',
  area: 'sea',
  home: 'island',
  order: SEA_ORDER,
  layout: BAY_LAYOUT,
  lines: SEA_LINES,
  to: SEA_TO,
  facts: SEA_FACTS,
  shows: SEA_SHOWS,
  invite: SEA_INVITE,
  decide: mapDecision,
  suggest: (session, road, here, visited, games) => suggestStop(session, road, here, visited, games, 'island'),
};

export class Bay extends AreaMap {
  constructor(game, opts = {}) {
    super(game, SEA, opts);
  }

  addBackdrop() {
    this.scene.background = new THREE.Color('#8fdcff');
    this.scene.add(new THREE.HemisphereLight('#f2fbff', '#6fb7a3', 1.6));
    const sun = new THREE.DirectionalLight('#fff2cf', 2.1);
    sun.position.set(-12, 28, 18);
    this.scene.add(sun);
    const water = smoothWater({ repeat: 20, flow: [0.008, 0.005], scale: 0.42,
      stops: [[0, '#8ff7ee'], [0.4, '#5fe6f0'], [1, '#45d9e8']], radial: true });
    const sea = mesh(new THREE.PlaneGeometry(170, 150), water.material, { y: -0.35, z: -3, rx: -Math.PI / 2, shadow: false });
    sea.userData.tick = water.update;
    this.scene.add(sea);
    const hills = makeHills({ radius: 58, count: 7, height: [4, 9], color: '#5cbf5a', seed: 8, trees: false });
    hills.position.y = -1.6;
    this.scene.add(hills);
    for (let i = 0; i < 2; i++) {
      const cloud = makeCloud({ seed: i + 12, scale: 1.7 });
      cloud.position.set(i ? 15 : -12, 13 + i * 4, -8 - i * 6);
      this.scene.add(cloud);
    }
  }

  orient() { return { face: face.clone(), right: RIGHT.clone(), up: UP.clone() }; }

  makeRoad(curve) {
    const g = new THREE.Group();
    g.userData.bakeInside = true;
    const red = mat('#ef4444'), white = mat('#f8fafc');
    const len = curve.getLength();
    let i = 0;
    for (let d = 1.2; d < len; d += 3.1, i++) {
      const p = curve.getPointAt(d / len);
      if (SEA_ORDER.some((kind) => Math.hypot(p.x - BAY_LAYOUT[kind].at[0], p.z - BAY_LAYOUT[kind].at[2]) < BAY_LAYOUT[kind].r + 0.8)) continue;
      const color = i % 2 ? red : white;
      g.add(mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.55, 10), color, { x: p.x, y: 0.28, z: p.z, shadow: false }));
      g.add(mesh(new THREE.ConeGeometry(0.18, 0.3, 10), color, { x: p.x, y: 0.7, z: p.z, shadow: false }));
    }
    return g;
  }

  makeStop(kind) {
    const { at, r, height } = BAY_LAYOUT[kind];
    const g = BUILD[kind](r);
    g.position.set(at[0], 0, at[2]);
    g.userData.foot = r;
    g.userData.top = height;
    return g;
  }

  makeVehicle() {
    this.cruiser = makeCruiser();
    this.cruiser.userData.dynamic = true;
    this.vehicle = this.cruiser;
    this.scene.add(this.cruiser);
    this.crewTex = portraitTexture();
  }

  onVehicleReady() {
    this.cruiser.userData.window.material.map = this.crewTex;
    this.cruiser.userData.window.material.color.set('#ffffff');
    this.cruiser.userData.window.material.needsUpdate = true;
  }

  /** The first trip of the session: life jackets and boarding. A later one: the crew is aboard, the horn is there. */
  startLaunch(first) {
    this.map.visible = false;
    this.buildLaunch();
    this.quick = !first;
    if (first) this.prepareBoarding();
    else { this.board(); wait(WIPE_MS).then(() => { if (this.alive) this.offerHorn(); }); }
  }

  padView() { return PAD_VIEW; }

  viewFor(width, height, here, suggested) { return mapView(width, height, here, suggested, camera.fov); }

  parkedPosition(kind) { return parkedPosition(kind); }

  suggestionPosition(kind) { return starPosition(kind); }

  positionVehicle(index) {
    this.routeIndex = index;
    const t = Math.min(0.999, index / (this.order.length - 1));
    this.curve.getPoint(t, this.cruiser.position);
    this.cruiser.position.y += 1.05;
    const tangent = this.curve.getTangentAt(t);
    this.heading = Math.atan2(tangent.x, tangent.z);
  }

  rotateVehicle() { this.cruiser.rotation.set(0, this.heading || 0, 0); }

  parkVehicle() {
    const index = Math.max(0, this.order.indexOf(this.at));
    const t = Math.min(0.999, index / (this.order.length - 1));
    const tangent = this.curve.getTangentAt(t);
    this.vehicle.rotation.set(0, Math.atan2(tangent.x, tangent.z), 0);
    this.vehicle.scale.setScalar(this.parkScale());
    this.stopFlight();
    this.vehicle.position.copy(this.parkedPosition(this.at));
  }

  parkScale() { return 1.25; }

  startFlight() {}
  stopFlight() {}

  shrinkVehicle(t) { this.vehicle.scale.setScalar(1.25 - t * 0.55); }

  resetVehicleLook() {
    this.cruiser.userData.window.material.map = this.crewTex;
    this.cruiser.userData.window.material.color.set('#ffffff');
  }

  showMap() {
    this.endVisit();
    super.showMap();
  }

  hideOtherStops(kind) {
    this.road.visible = false;
    Object.entries(this.bodies).forEach(([k, g]) => { g.visible = k === kind; });
    this.hideMarker(kind);
    this.cruiser.visible = false;
  }

  /** From the front right and above. The stop stands a little over the middle, clear of its name above and its card below. */
  visitView(kind) {
    const { height, r } = BAY_LAYOUT[kind], sin = Math.sin(VISIT_ANGLE), cos = Math.cos(VISIT_ANGLE);
    const seen = (height * cos + 2 * r * sin) / 0.6; // (how much of the world the screen shows from top to bottom)
    const distance = seen / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    const look = this.bodies[kind].position.clone();
    look.y = (height - r * Math.tan(VISIT_ANGLE)) / 2 - seen * ABOVE_MIDDLE / cos;
    const side = FLAT_RIGHT.clone().multiplyScalar(0.82).addScaledVector(FLAT_FORWARD, 0.57).normalize();
    const pos = look.clone().addScaledVector(side, cos * distance);
    pos.y += sin * distance;
    return { pos, look, minWidth: r * (VISIT_WIDTH[kind] ?? 2.5) };
  }

  /** What a picture is made from: the size of the stop, and copies of the stops as they are on the map, one unit in radius. */
  artOf(kind) {
    return {
      r: BAY_LAYOUT[kind].r,
      copy: (k) => {
        const inner = new THREE.Group(), body = this.bodies[k];
        inner.add(...body.children.filter((o) => o !== body.userData.hit && o !== this.frame && !o.isSprite && !o.userData.patch).map((o) => o.clone()));
        inner.traverse((o) => { o.visible = true; });
        inner.scale.setScalar(1 / BAY_LAYOUT[k].r);
        return new THREE.Group().add(inner);
      },
    };
  }

  /**
   * A framed picture faces her and fills the room between the name and the card. It stands halfway to her, so all of it
   * is over the water. The others happen on the water, round the stop or where it stood, going from left to right.
   */
  fitShow() {
    const { look, pos } = this.view, { framed, alone } = this.show.userData, kind = this.visiting, stop = this.bodies[kind].position;
    const high = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.distanceTo(look), wide = high * camera.aspect; // (what the screen shows halfway to her)
    if (!framed) {
      const { height, r } = BAY_LAYOUT[kind], back = alone ? (height - r * Math.tan(VISIT_ANGLE)) / 2 / Math.tan(VISIT_ANGLE) : 0;
      this.frame.position.copy(look).sub(pos).setY(0).setLength(back); // (up the screen, to the middle of the room)
      this.frame.rotation.set(0, Math.atan2(pos.x - look.x, pos.z - look.z), 0);
      this.frame.scale.setScalar(alone ? Math.min(1.35, 2 * wide / (r * VISIT_WIDTH[kind])) : 1);
      return;
    }
    const opens = Math.min(1, (performance.now() - this.showStart) / 260);
    this.frame.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(pos, look, new THREE.Vector3(0, 1, 0)));
    this.frame.position.copy(look).lerp(camera.position, 0.5).sub(stop)
      .addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(this.frame.quaternion), high * ABOVE_MIDDLE);
    this.frame.scale.setScalar(Math.min(high * 0.645 / FRAME.height, wide * 0.94 / FRAME.width) * (0.85 + 0.15 * ease.out(opens)));
  }

  react() {
    sfx.pop();
    this.showFact();
    if (this.show) return;
    if (this.visiting === 'port') sfx.toot();
    this.stirUntil = performance.now() + 1500; // (the seal lifts its head, the boats rock)
  }

  showHud() {
    const stop = this.visiting, nextStop = stop && (this.order[this.order.indexOf(stop) + 1] ?? null);
    this.hud = spaceHud({
      area: 'sea', stop, name: SEA_NAMES[stop], lines: SEA_FACTS[stop], next: nextStop && { label: SEA_TO[nextStop], icon: 'boat' }, visiting: !!stop,
      onHome: () => this.returnHome(), onBack: () => this.backToMap(),
      ...this.cardButtons(stop, nextStop),
    });
  }

  animateWorld(dt, t, now) {
    const stirs = now < (this.stirUntil || 0) ? 1 : 0;
    this.stir = THREE.MathUtils.lerp(this.stir ?? 0, stirs, Math.min(1, dt * 6));
    const { buoy, port, shallows, seal, gulls } = Object.fromEntries(Object.entries(this.bodies).map(([k, g]) => [k, g.userData]));
    if (buoy) { buoy.bob.position.y = Math.sin(t * 2.2) * 0.09; buoy.bob.rotation.z = Math.sin(t * 1.5) * 0.04; }
    if (port) port.boats.forEach((b, i) => {
      const k = 0.04 + this.stir * 0.14;
      b.rotation.z = Math.sin(t * 3 + i) * k;
      b.position.y = 0.3 + Math.sin(t * 2.4 + i) * k * 0.3;
    });
    if (shallows) shallows.shimmer.material.opacity = 0.28 + Math.sin(t * 2.4) * 0.07;
    if (seal) { // it breathes, and now and then looks round
      const { body, head, flippers, tail } = seal.seal.userData.parts;
      body.scale.y = 1 + Math.sin(t * 1.5) * 0.018;
      head.rotation.y = Math.sin(t * 0.45) * 0.45;
      head.rotation.z = -0.08 + Math.sin(t * 1.5) * 0.02 + this.stir * 0.3;
      flippers[0].rotation.x = -0.35 - this.stir * Math.sin(t * 9) * 0.5;
      tail.rotation.y = Math.sin(t * 0.8) * 0.12 + this.stir * Math.sin(t * 8) * 0.3;
    }
    if (gulls) { // one flies round over the two that rest
      const { flying } = gulls, r = BAY_LAYOUT.gulls.r, a = t * 0.55;
      flying.position.set(Math.cos(a) * r * 0.42, r * 1.05 + Math.sin(t * 0.9) * r * 0.06, -Math.sin(a) * r * 0.3);
      flying.rotation.set(0.22, a + Math.PI / 2, 0, 'YXZ');
      flying.userData.pose({ spread: true, flap: 0.12 + Math.sin(t * 6) * 0.38 * (0.4 + 0.6 * Math.max(0, Math.sin(t * 0.7))) });
    }
    this.moveShow(now);
  }

  releaseWorld() {
    this.launchUi?.remove();
    this.releaseShows();
    this.crewTex?.dispose();
  }

  buildLaunch() {
    this.launchRoot = new THREE.Group();
    this.launchRoot.userData.bakeInside = true;
    this.scene.add(this.launchRoot);
    this.scene.background.set('#9fe8ff');
    const water = smoothWater({ repeat: 8, flow: [0.01, 0.006], scale: 0.45,
      stops: [[0, '#8ff7ee'], [0.5, '#5fe6f0'], [1, '#45d9e8']], radial: true });
    this.launchRoot.add(mesh(new THREE.PlaneGeometry(90, 70), water.material, { y: WATER_Y, rx: -Math.PI / 2, shadow: false }));
    const island = LAUNCH.island;
    this.launchRoot.add(mesh(new THREE.CylinderGeometry(island.r, island.r * 1.08, 0.7, 36), mat('#f4d88f', { roughness: 1 }), { y: WATER_Y + 0.05, z: island.z, shadow: false }));
    this.launchRoot.add(mesh(new THREE.CylinderGeometry(island.r * 0.72, island.r * 0.78, 0.5, 36), mat('#6fcf62', { roughness: 1 }), { y: WATER_Y + 0.2, z: island.z - 0.6, shadow: false }));
    this.launchRoot.add(mesh(rbox(2.0, 0.22, 7.6, 0.06), mat('#b45309', { roughness: 0.9 }), { y: WATER_Y + 0.44, z: -1.8, shadow: false }));
    for (const x of [-0.9, 0.9]) for (const z of [-4.4, -2.2, 0.2, 1.9]) {
      this.launchRoot.add(mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.1, 8), mat('#92400e'), { x, y: WATER_Y + 0.2, z, shadow: false }));
    }
    this.cruiser.position.set(LAUNCH.boat.x, LAUNCH.boat.y, LAUNCH.boat.z);
    this.cruiser.scale.setScalar(LAUNCH.boat.scale);
    this.cruiser.rotation.set(0, 0, 0);
    this.crew = new THREE.Group();
    this.crew.userData.dynamic = true;
    this.girl = makeGirl();
    this.pup = makePup();
    this.crew.add(this.girl, this.pup);
    this.girl.position.set(-1.2, 0.35, -6.2);
    this.pup.position.set(-2.5, 0.35, -6.0);
    lifeJacket(this.girl.userData.parts.body, 0.36, 0.48, 0.35);
    lifeJacket(this.pup, 0.55, 0.5, 0.62);
    this.launchRoot.add(this.crew);
    this.launchRoot.userData.water = WATER_Y;
    this.launchRoot.userData.island = { ...island };
    this.launchRoot.userData.pier = { x: 0, z: -1.8, length: 7.6, width: 2 };
    this.launchUi = boatHud();
  }

  async prepareBoarding() {
    await wait(800);
    if (!this.alive) return;
    await Promise.all([say(SEA_LINES.jackets), hop(this.girl, 0.3, 600), hop(this.pup, 0.3, 600)]);
    if (!this.alive) return;
    const from = [this.girl.position.clone(), this.pup.position.clone()];
    await Promise.all([say(SEA_LINES.board), animate(2200, (t) => {
      [this.girl, this.pup].forEach((who, i) => {
        who.position.lerpVectors(from[i], new THREE.Vector3(i ? LAUNCH.boat.x + 0.35 : LAUNCH.boat.x - 0.35, 1.35, LAUNCH.boat.z - 0.1), t);
        who.position.y += Math.sin(t * Math.PI) * 0.55;
        who.scale.setScalar(1 - t * 0.8);
        who.userData.idle(performance.now() / 1000);
      });
    })]);
    if (!this.alive) return;
    this.board();
    this.offerHorn();
  }

  /** The crew is in the boat: their faces in its window. */
  board() {
    this.crew.visible = false;
    this.cruiser.userData.window.material.map = this.crewTex;
    this.cruiser.userData.window.material.color.set('#ffffff');
    this.cruiser.userData.window.material.needsUpdate = true;
  }

  offerHorn() {
    this.launchUi.start(() => {
      if (!this.alive || this.state !== 'launch') return;
      unlockAudio();
      this.inviteAt = null;
      this.launchUi.remove();
      this.castOff();
    });
    this.inviteAt = performance.now() + 10000;
    say(SEA_LINES.start);
  }

  async castOff() {
    say(SEA_LINES.cast);
    sfx.toot();
    const sky = new THREE.Color('#9fe8ff'), bay = new THREE.Color('#8fdcff');
    await animate(this.quick ? 2400 : 4200, (t) => {
      this.cruiser.position.z = LAUNCH.boat.z + t * 17;
      this.cruiser.position.y = LAUNCH.boat.y + t * 0.9 + Math.sin(t * Math.PI) * 1.4;
      this.view.look.lerpVectors(PAD_VIEW.look, new THREE.Vector3(0, 7, -9), t);
      this.view.pos.lerpVectors(PAD_VIEW.pos, new THREE.Vector3(0, 27, 12), t);
      this.scene.background.copy(sky).lerp(bay, t);
    }, ease.inOut);
    if (!this.alive) return;
    if (!this.quick) await wait(500);
    if (!this.alive) return;
    const { pawWipe } = await import('../fx/transition.js');
    await pawWipe(() => {
      if (!this.alive) return;
      this.launchRoot.visible = false;
      this.map.visible = true;
      this.parkVehicle();
      this.changeState('waiting');
      this.showHud();
      this.direct(SEA_LINES.map);
    });
  }
}
