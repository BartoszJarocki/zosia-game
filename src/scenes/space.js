import * as THREE from 'three';
import { animate, ease, hop, wait, camera, renderer } from '../engine.js';
import { mat, mesh, star, starShape } from '../models.js';
import { makeGirl, makePup } from '../characters.js';
import { paint, surface, starField } from '../world/space-art.js';
import { makeCloud } from '../world/nature.js';
import { makeRocket, makeLaunchPad } from '../world/rocket.js';
import { FACT_SHOWS } from '../world/space-facts.js';
import { sparkle } from '../fx/particles.js';
import { bakeInside } from '../fx/optimize.js';
import { say, sfx, hush, unlockAudio, preload, atHand } from '../audio.js';
import { T, SPACE_LINES, SPACE_INVITE, SPACE_TO, SPACE_FACTS } from '../lang/pl.js';
import { PLANETS } from '../levels/telescope.js';
import { PLACES, placesIn } from '../places.js';
import { mapDecision, suggestStop } from '../session/map.js';
import { spaceHud, launchHud } from '../ui.js';
import { AreaMap, fitView, makeHome, WIPE_MS } from './area-map.js';
export { MOVES, nextState, flightMs } from './area-map.js';

const TAU = Math.PI * 2;
const ORBIT = ['sun', ...PLANETS];

// RingGeometry uses planar UVs.
const ringTexture = (stops) => paint(512, 512, (c) => {
  for (const [f0, f1, col] of stops) { c.strokeStyle = col; c.lineWidth = (f1 - f0) * 256; c.beginPath(); c.arc(256, 256, ((f0 + f1) / 2) * 256, 0, TAU); c.stroke(); }
});

let haloTex = null;
const halo = () => (haloTex ||= paint(128, 128, (c) => {
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.4, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 128, 128);
}));
const glowSprite = (color, size, opacity) => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.setScalar(size);
  s.userData.decorative = true;
  s.raycast = () => {}; // (a glow must never take a tap meant for the planet in front of it)
  return s;
};

function makePlanet(b, face, r) {
  const g = new THREE.Group();
  const axis = new THREE.Group();
  axis.quaternion.copy(face).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...(b.tilt || [0.11, 0, 0.12]))));
  g.add(axis);
  const body = mesh(new THREE.SphereGeometry(r, 40, 28), new THREE.MeshStandardMaterial({ map: surface(b.id), roughness: 0.75 }), { shadow: false });
  axis.add(body);
  if (b.ring) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(b.ring.inner * r, b.ring.outer * r, 96, 1),
      new THREE.MeshStandardMaterial({ map: ringTexture(b.ring.stops), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8 }));
    ring.rotation.x = -Math.PI / 2;
    axis.add(ring);
  }
  g.add(glowSprite(b.glow, r * 3.5, 0.5));
  body.userData.dynamic = true;
  g.userData.spinner = body;
  g.userData.foot = r * (b.ring?.outer ?? 1);
  return g;
}

export function makeBlackHole(face, R) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.SphereGeometry(R, 40, 28), new THREE.MeshBasicMaterial({ color: '#150b2e' }), { shadow: false }));
  const front = new THREE.Group();
  front.quaternion.copy(face);
  front.userData.dynamic = true;
  g.add(front);
  front.add(mesh(new THREE.TorusGeometry(R * 1.03, R * 0.07, 10, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd27a').multiplyScalar(1.3) }), { shadow: false }));
  g.userData.ring = front.children[0];
  const tilt = new THREE.Group();
  tilt.rotation.set(-1.18, 0, 0.18);
  front.add(tilt);
  const diskTex = paint(512, 512, (c) => {
    const grad = c.createRadialGradient(256, 256, 256 * 0.52, 256, 256, 256);
    grad.addColorStop(0, 'rgba(255,246,200,1)'); grad.addColorStop(0.25, 'rgba(255,180,60,1)'); grad.addColorStop(0.55, 'rgba(255,100,70,0.9)');
    grad.addColorStop(0.8, 'rgba(210,80,220,0.6)'); grad.addColorStop(1, 'rgba(120,60,220,0)');
    c.fillStyle = grad; c.fillRect(0, 0, 512, 512);
    c.strokeStyle = 'rgba(255,245,210,0.55)'; c.lineCap = 'round';
    for (let arm = 0; arm < 5; arm++) {
      c.lineWidth = 9;
      c.beginPath();
      for (let f = 0.54; f <= 0.98; f += 0.01) {
        const a = (arm / 5) * TAU + 3.2 * Math.log(f / 0.54);
        const x = 256 + Math.cos(a) * f * 256, y = 256 + Math.sin(a) * f * 256;
        f === 0.54 ? c.moveTo(x, y) : c.lineTo(x, y);
      }
      c.stroke();
    }
  });
  const disk = new THREE.Mesh(new THREE.RingGeometry(R * 1.25, R * 2.4, 96, 1),
    new THREE.MeshBasicMaterial({ map: diskTex, color: new THREE.Color(1, 1, 1), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  tilt.add(disk);
  g.add(glowSprite('#c084fc', R * 4.2, 0.28));
  disk.userData.dynamic = true;
  g.userData.spinner = disk;
  g.userData.spinAxis = 'z';
  g.userData.foot = R * 2.4;
  return g;
}

const LANDSCAPE = {
  sun: { at: [-20, 0, 13], r: 2.7, disc: 3.8 },
  mercury: { at: [-11.5, 0, 13], r: 2.18, disc: 2.9 },
  venus: { at: [-3.5, 0, 13], r: 2.18, disc: 3 },
  earth: { at: [4.5, 0, 13], r: 2.18, disc: 3 },
  moon: { at: [12.5, 0, 13], r: 2.18, disc: 2.9 },
  mars: { at: [20, 0, 6], r: 2.28, disc: 3 },
  jupiter: { at: [10, 0, 0], r: 2.8, disc: 3.9 },
  saturn: { at: [-3, 0, 0], r: 2.43, disc: 4.3 },
  uranus: { at: [-18, 0, -4], r: 2.43, disc: 3.6 },
  neptune: { at: [-11, 0, -15], r: 2.65, disc: 3.4 },
  pluto: { at: [1, 0, -15], r: 2.4, disc: 3 },
  blackhole: { at: [17, 0, -23], r: 1.6, disc: 4.2, far: true },
  comet: { at: [30, 0, -19], r: 1.8, disc: 3.6, far: true },
  stars: { at: [33, 0, -5], r: 2.4, disc: 4, far: true },
};
export const ROAD_ORDER = Object.keys(LANDSCAPE);

const PAD_VIEW = { pos: new THREE.Vector3(0, 7, 16), look: new THREE.Vector3(-0.7, 2.5, 0), minWidth: 12 };
// The first trip of a sitting: where she and Chase stand on the pad, their seats at the rocket's window, and times in ms.
const PAD_SPOTS = [new THREE.Vector3(-2, 0.35, 1.3), new THREE.Vector3(-3.8, 0.35, 1.1)];
const SEATS = [new THREE.Vector3(-0.35, 2.5, 0.9), new THREE.Vector3(0.35, 2.5, 0.9)];
const STROLL = new THREE.Vector3(1.2, 0, 0.4);
const HOVER = 1.25;       // how high a helmet waits over its head
const LEAD_MS = 300;      // the paw wipe is nearly open
const HELMETS_MS = 1500;  // her time to tap the helmets on after "Zakładamy kaski!", before they go on by themselves
const WALK_MS = 3000;     // the stroll to the rocket and the hop aboard
const LEAP_MS = 2200;     // …of which the hop
// "Wsiadamy do rakiety!" follows an air line no longer than this. After a longer one there is no time for it:
// START would come more than 3 s later than it did before the air line.
const BOARD_FITS_MS = 4200;
const LOOK_MS = 400;      // her time to tap a numeral before it says itself
const COUNT = [5, 4, 3, 2, 1];
const EARTH_BIG = 0.5;    // how much of its full size Earth has when the lines about it begin
const RINGS = {
  saturn: { tilt: [0.5, 0, -0.32], ring: { inner: 1.3, outer: 2.1, stops: [[0.62, 0.72, '#c9a25e'], [0.72, 0.84, '#f4dc9c'], [0.87, 0.96, '#e3bf78'], [0.96, 1, '#f6e7bf']] } },
  uranus: { tilt: [0.1, 0.65, -1.77], ring: { inner: 1.45, outer: 1.75, stops: [[0.83, 0.88, '#e6fbff'], [0.94, 1, '#e6fbff']] } },
};
const noShadows = (root) => root.traverse((o) => { o.castShadow = false; o.receiveShadow = false; });
const forward = (q) => new THREE.Vector3(0, 0, 1).applyQuaternion(q);
const mapAim = new THREE.PerspectiveCamera();
mapAim.position.set(0, 54, 38);
mapAim.lookAt(0, 0, 0);
const MAP_FACE = mapAim.quaternion.clone();
const MAP_RIGHT = new THREE.Vector3(1, 0, 0).applyQuaternion(MAP_FACE);
const MAP_UP = new THREE.Vector3(0, 1, 0).applyQuaternion(MAP_FACE);
const MAP_FORWARD = forward(MAP_FACE);

// Held upright, per stop: where it is (right and up from the middle) and where the rocket waits, as right and up from the stop.
// The road winds up a plane that faces her, so a stop at the top is as big as one at the bottom.
// A lifted name sits higher under its stop, to leave room for the suggestion star of the stop below.
const UPRIGHT = {
  sun: { at: [-5.5, -20], park: [-4.2, 0] },
  mercury: { at: [4.5, -18.5], park: [-3.8, 0] },
  venus: { at: [10, -11.5], park: [-3.8, 0] },
  earth: { at: [0.5, -10], park: [-3.8, 0] },
  moon: { at: [-9.5, -11.5], park: [-3.8, 0] },
  mars: { at: [-10.5, -2.5], park: [-3.8, 0] },
  jupiter: { at: [-1, -0.5], park: [-4.4, 1.2] },
  saturn: { at: [9, -1.5], park: [-2.4, 3.8] },
  uranus: { at: [10, 10], park: [-4, 0] },
  neptune: { at: [0, 9], park: [-4.2, 0], lift: 0.6 },
  pluto: { at: [-10, 10], park: [-4, 0] },
  blackhole: { at: [-9.5, 19], park: [-2.4, 3.2], lift: 0.6 },
  comet: { at: [0.5, 18.5], park: [-3.4, 0] },
  stars: { at: [10, 18], park: [4.4, 0], lift: 1.6 },
};

/** One table for each shape of screen, with the same stops in the same order, each as big in both. */
export const LAYOUTS = {
  landscape: LANDSCAPE,
  portrait: Object.fromEntries(Object.entries(UPRIGHT).map(([kind, { at: [right, up], park, lift = 0 }]) => {
    const { r, far } = LANDSCAPE[kind];
    // Rows are close, so the clear ground round a stop, its room on screen and the height of its star follow its ball, not its ring or glow.
    return [kind, { r, far, disc: r, room: 1.45 * r, star: r + 1.2, park, lift, at: [right, MAP_UP.y * up, MAP_UP.z * up] }];
  })),
};
export const layoutFor = (width, height) => (width > height ? LAYOUTS.landscape : LAYOUTS.portrait);

export function checkLayout(kinds = placesIn('space'), layout = LAYOUTS.landscape) {
  for (const kind of kinds) {
    if (PLACES[kind]?.stop === false) continue;
    if (!layout[kind]) throw new Error(`Missing space layout for ${kind}`);
  }
}
Object.values(LAYOUTS).forEach((layout) => checkLayout(undefined, layout));

const bodyPosition = (kind, layout) => new THREE.Vector3(layout[kind].at[0], layout[kind].at[1] + layout[kind].r * 0.55, layout[kind].at[2]);
const footprint = (kind) => LANDSCAPE[kind].r * (RINGS[kind]?.ring.outer ?? ({ blackhole: 2.4, comet: 2, stars: 1.3 }[kind] || 1));
const starPosition = (kind, layout) => bodyPosition(kind, layout).addScaledVector(MAP_UP, layout[kind].star ?? footprint(kind) + 1.4);

function labelPosition(kind, layout) {
  const edge = kind === 'uranus' ? footprint(kind) : Math.max(2.4, layout[kind].r * 1.15);
  return bodyPosition(kind, layout).addScaledVector(MAP_UP, (layout[kind].lift || 0) - edge - 0.96);
}

function mapLabels(view, layout) {
  const projection = new THREE.PerspectiveCamera(camera.fov, innerWidth / innerHeight, 0.1, 500);
  projection.position.copy(view.pos);
  projection.lookAt(view.look);
  projection.updateMatrixWorld();
  return ROAD_ORDER.map((kind) => {
    const p = labelPosition(kind, layout).project(projection);
    return { kind, x: (1 + p.x) * 50, y: (1 - p.y) * 50 };
  });
}

function corners(min, max) {
  const points = [];
  for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) points.push(new THREE.Vector3(x, y, z));
  return points;
}

function faceBox(center, x, y, z = 0) {
  return corners(new THREE.Vector3(-x, -y, -z), new THREE.Vector3(x, y, z)).map((p) => p.applyQuaternion(MAP_FACE).add(center));
}

function discPoints(kind, layout) {
  const { at, disc } = layout[kind], r = disc + 0.18;
  return corners(new THREE.Vector3(at[0] - r, at[1] - 0.06, at[2] - r), new THREE.Vector3(at[0] + r, at[1], at[2] + r));
}

export function parkedPosition(kind, layout = LAYOUTS.landscape) {
  const center = bodyPosition(kind, layout);
  const beside = (right, up) => center.clone().addScaledVector(MAP_RIGHT, right).addScaledVector(MAP_UP, up);
  if (layout[kind].park) return beside(...layout[kind].park);
  const obstacles = ROAD_ORDER.flatMap((k) => [
    discPoints(k, layout), faceBox(bodyPosition(k, layout), footprint(k), footprint(k)),
    faceBox(starPosition(k, layout), 1.1, 1.3), faceBox(labelPosition(k, layout), k === 'blackhole' ? 5 : 3.2, 1.1),
  ]).map((points) => {
    const xs = points.map((p) => p.dot(MAP_RIGHT)), ys = points.map((p) => p.dot(MAP_UP));
    return { left: Math.min(...xs), right: Math.max(...xs), bottom: Math.min(...ys), top: Math.max(...ys) };
  });
  for (let radius = layout[kind].disc + 1.8; ; radius += 0.5) {
    for (const angle of [0, Math.PI, Math.PI / 4, 3 * Math.PI / 4, -Math.PI / 4, -3 * Math.PI / 4]) {
      const p = beside(Math.cos(angle) * radius, Math.sin(angle) * radius);
      const x = p.dot(MAP_RIGHT), y = p.dot(MAP_UP);
      if (obstacles.every((b) => x + 1.8 < b.left || x - 1.8 > b.right || y + 2.2 < b.bottom || y - 2.2 > b.top)) return p;
    }
  }
}

export function mapPoints(here = 'earth', suggested = null, layout = LAYOUTS.landscape) {
  const points = ROAD_ORDER.flatMap((kind) => {
    const r = Math.max(footprint(kind), layout[kind].room ?? layout[kind].r * (kind === 'sun' ? 2.5 : kind === 'comet' ? 3 : 1.45));
    return [...discPoints(kind, layout), ...faceBox(bodyPosition(kind, layout), r, r, layout[kind].r)];
  });
  points.push(...faceBox(parkedPosition(here, layout), 1.2, 1.6, 0.8));
  if (suggested && PLACES[suggested]?.stop !== false) points.push(...faceBox(starPosition(suggested, layout), 0.9, 1.1, 0.2));
  return points;
}

export function mapView(width, height, here = 'earth', suggested = null, fov = 42) {
  return fitView(mapPoints(here, suggested, layoutFor(width, height)), width, height, MAP_FACE, MAP_FORWARD, fov);
}

function makeSun(r) {
  const g = new THREE.Group();
  const body = mesh(new THREE.SphereGeometry(r, 40, 28), new THREE.MeshBasicMaterial({ map: surface('sun') }), { shadow: false });
  g.add(body, glowSprite('#ffcf57', r * 3.6, 0.65), glowSprite('#ffad61', r * 5, 0.3));
  body.userData.dynamic = true;
  g.userData.spinner = body;
  g.userData.foot = r;
  return g;
}

function makeComet(face, r) {
  const g = new THREE.Group();
  const tail = paint(256, 128, (c, w, h) => {
    const grad = c.createLinearGradient(0, h, w, 0);
    grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.3, '#b5efff'); grad.addColorStop(1, 'rgba(189,222,255,0)');
    c.fillStyle = grad;
    c.beginPath(); c.moveTo(12, h - 12); c.quadraticCurveTo(w * 0.3, h * 0.25, w, 0); c.quadraticCurveTo(w * 0.65, h * 0.9, 12, h - 12); c.fill();
  });
  const plume = new THREE.Sprite(new THREE.SpriteMaterial({ map: tail, transparent: true, depthWrite: false }));
  plume.scale.set(r * 4, r * 2, 1);
  plume.position.copy(new THREE.Vector3(r, r * 0.4, 0).applyQuaternion(face));
  g.add(plume);
  const body = mesh(new THREE.SphereGeometry(r * 0.65, 24, 18), mat('#e3faff'), { shadow: false });
  g.add(body, glowSprite('#b3efff', r * 2.2, 0.55));
  body.userData.dynamic = true;
  g.userData.spinner = body;
  g.userData.foot = r * 2;
  return g;
}

export function makeSpacePlace(kind, face, r) {
  const b = { id: kind, glow: '#bfcdff', ...RINGS[kind] };
  return kind === 'sun' ? makeSun(r) : kind === 'blackhole' ? makeBlackHole(face, r)
    : kind === 'comet' ? makeComet(face, r) : kind === 'stars' ? makeStars(face, r) : makePlanet(b, face, r);
}

function makeStars(face, r) {
  const g = new THREE.Group();
  g.quaternion.copy(face);
  const points = [[-1, 0.1], [-0.6, 0.5], [-0.1, 0.35], [0.3, 0], [1, 0.15], [0.8, -0.5], [0.15, -0.5]];
  const v = points.map(([x, y]) => new THREE.Vector3(x * r, y * r, 0));
  const edges = [0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 3].map((i) => v[i]);
  g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(edges), new THREE.LineBasicMaterial({ color: '#ded6ff' })));
  for (const p of v) {
    const s = star('#fff1a3', r * 0.18, 0.08);
    s.position.copy(p);
    g.add(s);
  }
  g.userData.foot = r * 1.3;
  return g;
}

function makeSky() {
  const backdrop = mesh(new THREE.PlaneGeometry(460, 230), new THREE.MeshBasicMaterial({ map: starField() }), { shadow: false });
  backdrop.quaternion.copy(MAP_FACE);
  backdrop.position.copy(MAP_FORWARD).multiplyScalar(-140);
  return backdrop;
}

function addSpace(scene) {
  scene.background = new THREE.Color('#101944');
  scene.add(new THREE.HemisphereLight('#f0ebff', '#8977c8', 1.65));
  const light = new THREE.DirectionalLight('#fff0d9', 2.45);
  light.position.set(-20, 32, 1);
  const rim = new THREE.DirectionalLight('#9be5ff', 2.2);
  rim.position.set(17, -10, -22);
  scene.add(light, rim);
}

function buildRoad(curve, layout) {
  const g = new THREE.Group();
  g.userData.bakeInside = true;
  const lastPlanet = ROAD_ORDER.indexOf('neptune') / (ROAD_ORDER.length - 1);
  const n = 450, pos = [], idx = [], points = curve.getSpacedPoints(n);
  for (let i = 0; i <= n; i++) {
    const t = curve.getTangentAt(i / n);
    const side = new THREE.Vector3(-t.z, 0, t.x).normalize().multiplyScalar(0.16);
    const p = points[i];
    pos.push(p.x + side.x, p.y - 0.06, p.z + side.z, p.x - side.x, p.y - 0.06, p.z - side.z);
    if (i < n && curve.getUtoTmapping((i + 1) / n) <= lastPlanet) {
      idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
  }
  const lane = new THREE.BufferGeometry();
  lane.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  lane.setIndex(idx);
  lane.computeVertexNormals();
  g.add(mesh(lane, new THREE.MeshBasicMaterial({ color: '#959ee8', side: THREE.DoubleSide }), { shadow: false }));
  const starGeo = new THREE.ShapeGeometry(starShape(0.39, 0.19));
  const starMat = new THREE.MeshBasicMaterial({ color: '#ffde78', side: THREE.DoubleSide });
  // Held upright the road climbs, so its stars face her (lying flat, the lane would cut them), and past Neptune it is a
  // line of big round beads: the small soft dots were lost among the stars of the sky.
  const upright = layout === LAYOUTS.portrait;
  const bead = upright && new THREE.CircleGeometry(0.2, 16), beadMat = upright && new THREE.MeshBasicMaterial({ color: '#c4e6ff' });
  const len = curve.getLength(), dots = [];
  const beyond = (d) => curve.getUtoTmapping(d / len) > lastPlanet;
  for (let d = 0.5; d < len; d += upright && beyond(d) ? 0.8 : 1.57) {
    const p = curve.getPointAt(d / len);
    if (Object.values(layout).some((s) => p.distanceTo(new THREE.Vector3(...s.at)) < s.disc)) continue;
    const at = { x: p.x, y: p.y + 0.02, z: p.z, rx: upright ? mapAim.rotation.x : -Math.PI / 2, shadow: false };
    if (!beyond(d)) g.add(mesh(starGeo, starMat, { ...at, rz: d * 0.3 }));
    else if (upright) g.add(mesh(bead, beadMat, at));
    else dots.push(at.x, at.y, at.z);
  }
  if (dots.length) {
    g.add(new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(dots, 3)),
      new THREE.PointsMaterial({ color: '#c4e6ff', size: 7, sizeAttenuation: false, map: halo(), transparent: true, depthWrite: false })));
  }
  g.position.addScaledVector(MAP_FORWARD, -4);
  return g;
}

function helmet(who, radius) {
  const g = new THREE.Group();
  g.userData.dynamic = true;
  g.add(mesh(new THREE.SphereGeometry(radius, 32, 20), new THREE.MeshStandardMaterial({ color: '#d5f6ff', transparent: true, opacity: 0.16, roughness: 0.12, depthWrite: false }), { shadow: false }));
  g.add(mesh(new THREE.TorusGeometry(radius * 0.7, 0.055, 8, 32), mat('#f3f7ff'), { y: -radius * 0.65, rx: Math.PI / 2, shadow: false }));
  who.userData.parts.head.add(g);
  return g;
}

function crewPortrait(girl, pup) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#244b87');
  scene.add(new THREE.HemisphereLight('#ffffff', '#a8c8ee', 2.4));
  const key = new THREE.DirectionalLight('#fff3dd', 2.5);
  key.position.set(-3, 4, 6);
  scene.add(key);
  const saved = [girl, pup].map((g) => ({ parent: g.parent, position: g.position.clone(), scale: g.scale.clone() }));
  [girl, pup].forEach((g, i) => { scene.add(g); g.scale.setScalar(0.8); g.position.set(i ? 0.48 : -0.48, i ? -1.24 : -1.4, 0); });
  const cam = new THREE.OrthographicCamera(-1.1, 1.1, 1.1, -1.1, 0.1, 10);
  cam.position.set(0, 0, 5);
  const target = new THREE.WebGLRenderTarget(256, 256);
  const previous = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  renderer.render(scene, cam);
  renderer.setRenderTarget(previous);
  [girl, pup].forEach((g, i) => { saved[i].parent.add(g); g.position.copy(saved[i].position); g.scale.copy(saved[i].scale); });
  return target;
}

const SPACE = {
  kind: 'space-map',
  area: 'space',
  home: 'earth',
  visitFirst: true,
  order: ROAD_ORDER,
  layout: LAYOUTS.landscape,
  lines: SPACE_LINES,
  to: SPACE_TO,
  facts: SPACE_FACTS,
  invite: SPACE_INVITE,
  decide: mapDecision,
  suggest: suggestStop,
};

export class Space extends AreaMap {
  constructor(game, opts = {}) {
    super(game, SPACE, opts);
    this.shows = new Map(); // the pictures of facts heard on this trip, kept so hearing one again is instant
    this.show = null;
    this.frame = new THREE.Group(); // where a picture is shown: in the middle of the stop, facing her
  }

  addBackdrop() { addSpace(this.scene); }

  orient() { return { face: MAP_FACE.clone(), right: MAP_RIGHT.clone(), up: MAP_UP.clone() }; }

  enter() {
    this.layout = layoutFor(innerWidth, innerHeight);
    super.enter();
  }

  makeRoad(curve) {
    this.map.add(makeSky());
    return buildRoad(curve, this.layout);
  }

  /** The same stops on the road for this shape of screen. The planets move as they are, and only the road is built again. */
  lay(layout) {
    if (layout === this.layout) return false;
    this.layout = layout;
    for (const [kind, body] of Object.entries(this.bodies)) body.position.copy(bodyPosition(kind, layout));
    this.curve = this.makeCurve();
    const road = buildRoad(this.curve, layout);
    bakeInside(road);
    road.visible = this.road.visible;
    this.road.removeFromParent();
    this.road.traverse((o) => o.geometry?.dispose());
    this.map.add(this.road = road);
    return true;
  }

  /**
   * She turned the iPad. A visit shows one planet alone, so the map behind it waits until she leaves (showMap):
   * her planet and its picture stay where they are.
   */
  reshape() {
    if (!this.road.visible || !this.lay(layoutFor(innerWidth, innerHeight))) return;
    // (on the launch pad the rocket is not on the road. In flight it goes on along the new road from where it has
    // got to, or waits there for her line to end)
    if (this.state !== 'launch') {
      if (this.rocket.userData.flame.visible) this.positionVehicle(this.routeIndex);
      else this.parkVehicle();
    }
    if (this.state === 'returning' && !this.cameraMove) this.view = this.viewFor(innerWidth, innerHeight, this.at, this.suggested);
  }

  makeStop(kind) {
    const { r } = this.layout[kind];
    const g = makeSpacePlace(kind, this.face, r);
    g.position.copy(bodyPosition(kind, this.layout));
    if (kind === 'earth') {
      const home = makeHome({ scale: r * 0.3 });
      home.quaternion.copy(this.face);
      home.position.copy(this.right).multiplyScalar(r * 0.42).addScaledVector(this.up, -r * 0.46).addScaledVector(forward(this.face), r * 0.74);
      g.add(home);
    }
    return g;
  }

  makeBadge(kind, stop) {
    const badge = super.makeBadge(kind, stop);
    if (!badge) return null;
    const r = this.layout[kind].r;
    const left = kind === 'saturn' ? 1.36 : kind === 'stars' ? 1.15 : 0.83;
    badge.position.copy(this.right).multiplyScalar(-left * r).addScaledVector(this.up, -0.65 * r).addScaledVector(MAP_FORWARD, stop.userData.foot);
    badge.scale.setScalar(Math.max(1.9, 0.85 * r));
    return badge;
  }

  makeVehicle() {
    this.rocket = makeRocket();
    this.rocket.userData.dynamic = true;
    this.vehicle = this.rocket;
    this.scene.add(this.rocket);
    this.makeCrew();
  }

  onVehicleReady() {
    this.rocket.userData.window.material.map = this.portrait.texture;
    this.rocket.userData.window.material.color.set('#ffffff');
    this.rocket.userData.window.material.needsUpdate = true;
  }

  /** The first trip of the session: helmets, boarding and the countdown. A later one: the crew is aboard, START is there. */
  startLaunch(first) {
    this.map.visible = false;
    this.buildPad();
    this.quick = !first;
    if (first) this.prepareLaunch();
    else { this.board(); wait(WIPE_MS).then(() => { if (this.alive) this.offerStart(); }); }
  }

  padView() { return PAD_VIEW; }

  viewFor(width, height, here, suggested) { return mapView(width, height, here, suggested, camera.fov); }

  parkedPosition(kind) { return parkedPosition(kind, this.layout); }

  suggestionPosition(kind) { return starPosition(kind, this.layout); }

  positionVehicle(index) {
    this.routeIndex = index;
    this.curve.getPoint(index / (this.order.length - 1), this.rocket.position);
    // Above the lane and in front of the stops, never through a planet or the dark centre.
    this.rocket.position.y += 4.2;
    this.rocket.position.z += 4.5;
  }

  parkScale() { return 1.05; }

  startFlight() { this.rocket.userData.flame.visible = true; }

  stopFlight() { this.rocket.userData.flame.visible = false; }

  parkRocket() { this.parkVehicle(); }

  shrinkVehicle(t) { this.vehicle.scale.setScalar(1.05 - t * 0.5); }

  showMap() {
    this.hud?.remove();
    this.hud = null;
    this.clearShow();
    if (this.marker) this.marker.visible = true;
    const planet = this.bodies[this.at], from = planet.position.clone();
    if (this.lay(layoutFor(innerWidth, innerHeight))) { // (turned during the visit: the camera goes with her planet, so it does not jump)
      const moved = planet.position.clone().sub(from);
      this.view.pos.add(moved);
      this.view.look.add(moved);
    }
    super.showMap();
  }

  hideOtherStops(kind) {
    this.hud?.remove();
    this.hud = null;
    this.road.visible = false;
    Object.entries(this.bodies).forEach(([k, g]) => { g.visible = k === kind; });
    this.marker = this.bodies[kind].children.find((o) => o.userData.badge || o.userData.home);
    if (this.marker) this.marker.visible = false;
    this.rocket.visible = kind === 'sun';
  }

  visitView(kind) {
    const body = this.bodies[kind], r = body.userData.foot;
    const look = body.position.clone().addScaledVector(this.up, -r * 0.16);
    if (kind === 'sun') {
      look.addScaledVector(this.right, r * 0.65);
      this.rocket.position.copy(body.position).addScaledVector(this.right, r * 2.5).addScaledVector(this.up, -r * 0.7);
      this.rocket.scale.setScalar(r * 0.55);
    }
    const distance = r * (kind === 'sun' ? 6 : kind === 'saturn' ? 4.1 : 5.55);
    const minWidth = kind === 'sun' ? 6.3 : kind === 'mars' || kind === 'earth' ? 3.95 : 2.9;
    return { pos: look.clone().addScaledVector(forward(this.face), distance), look, minWidth: r * minWidth };
  }

  /** What a picture is made from: copies of the stops themselves, so a planet looks the same in every picture. */
  artOf(kind) {
    const upright = this.face.clone().invert(), ball = this.bodies[kind].userData.spinner;
    return {
      ball,
      tilt: upright.clone().multiply(ball.parent.quaternion),
      copy: (k) => {
        const body = this.bodies[k], { spinner } = body.userData, copy = new THREE.Group(), inner = new THREE.Group();
        const parts = spinner.parent === body ? body.children.filter((o) => o === spinner || o.userData.decorative) : [spinner.parent];
        inner.add(...parts.map((o) => o.clone()));
        inner.traverse((o) => {
          if (o.isSprite) o.raycast = () => {};
          if (o.geometry === spinner.geometry) o.rotation.set(0, 0, 0); // (the side she knows it by: Africa and Europe, the red storm)
        });
        inner.quaternion.copy(upright);
        inner.scale.setScalar(1 / this.layout[k].r);
        return copy.add(inner);
      },
    };
  }

  /** The picture of the fact she hears now takes the place of the last one. */
  showFact() {
    this.clearShow();
    this.hud?.fact(this.factIndex);
    const kind = this.visiting, build = FACT_SHOWS[kind]?.[this.factIndex], key = `${kind} ${this.factIndex}`;
    if (!build) return;
    if (!this.shows.has(key)) this.shows.set(key, build(this.artOf(kind)));
    this.show = this.shows.get(key);
    this.showStart = performance.now();
    this.show.userData.move(0);
    this.frame.quaternion.copy(this.face);
    this.bodies[kind].add(this.frame.add(this.show));
    this.fitShow();
    if (this.show.userData.alone) this.standAside(true);
  }

  clearShow() {
    if (!this.show) return;
    if (this.show.userData.alone) this.standAside(false);
    this.show.removeFromParent();
    this.show = null;
  }

  /** The planet makes room for a picture that shows it in another place or size, and comes back after it. */
  standAside(aside) {
    const body = this.frame.parent;
    for (const o of body.children) if (o !== this.frame && o !== this.marker) o.visible = !aside;
    this.rocket.visible = !aside && body === this.bodies.sun;
  }

  /** On a narrow screen a wide picture shrinks until it fits. */
  fitShow() {
    const { r } = this.layout[this.visiting], { wide = 0 } = this.show.userData;
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.distanceTo(this.view.look) * camera.aspect / r;
    this.frame.scale.setScalar(r * Math.min(1, half / wide));
  }

  react() {
    const kind = this.visiting, body = this.bodies[kind];
    sfx.pop();
    this.showFact();
    if (this.show) return;
    if (kind === 'sun') {
      hop(this.rocket, 0.18, 500);
    } else if (kind === 'blackhole') {
      const glow = body.children.find((o) => o.isSprite);
      animate(1100, (t) => { glow.material.opacity = 0.28 + Math.sin(t * Math.PI) * 0.22; });
    } else {
      hop(body, this.layout[kind].r * 0.12, 600);
      sparkle(this, body.position.clone().addScaledVector(forward(this.face), this.layout[kind].r * 1.2), { count: 8, size: 0.15, speed: 1.5 });
    }
  }

  showHud() {
    const stop = this.visiting;
    const index = ORBIT.indexOf(stop);
    const nextPlanet = index < 0 ? null : ORBIT[index + 1];
    const active = () => this.alive && this.visiting === stop && !this.cameraMove;
    this.hud = spaceHud({
      labels: stop ? null : mapLabels(this.view, this.layout), onStop: (kind) => this.tapStop(kind),
      stop, orbit: ORBIT, nextPlanet, visiting: !!stop, suggested: this.suggested === 'telescope',
      onHome: () => this.returnHome(), onBack: () => this.backToMap(), onTelescope: () => this.openTelescope(),
      onNext: () => {
        if (!active()) return;
        if (this.factIndex < this.facts[stop].length - 1) return this.fact();
        return this.backToMap(nextPlanet);
      },
      onReplay: () => { if (active()) this.replay(); },
      onPlay: PLACES[stop]?.game ? () => { if (active()) this.game.startMission(stop); } : null,
      onLand: stop === this.home ? () => { if (active()) return this.returnHome(); } : null,
    });
  }

  openTelescope() {
    if (!this.alive || this.state !== 'waiting' || this.cameraMove) return;
    hush();
    this.game.startMission('telescope');
  }

  animateWorld(dt, t, now) {
    for (const [kind, g] of Object.entries(this.bodies)) {
      const spin = g.userData.spinner;
      if (!spin) continue;
      if (kind === 'jupiter' || kind === 'pluto') spin.rotation.y = Math.sin(t * 0.3) * 0.22 - 0.12;
      else spin.rotation[g.userData.spinAxis || 'y'] += dt * (kind === 'venus' ? -0.07 : 0.12);
    }
    this.rocket.userData.flame.scale.y = 1 + Math.sin(t * 24) * 0.15;
    if (this.show) {
      this.fitShow();
      this.show.userData.move((now - this.showStart) / 1000);
    }
  }

  releaseWorld() {
    this.launchUi?.remove();
    this.portrait.dispose();
    for (const show of this.shows.values()) this.scene.add(show); // (so the ones not on screen are freed with the rest)
    const textures = new Set();
    this.scene.traverse((o) => {
      for (const m of [o.material].flat().filter(Boolean)) {
        for (const t of [m.map, m.emissiveMap]) if (t?.userData.space && t !== haloTex) textures.add(t);
      }
    });
    textures.forEach((t) => t.dispose());
  }

  makeCrew() {
    this.crew = new THREE.Group();
    this.crew.userData.dynamic = true;
    this.girl = makeGirl();
    this.pup = makePup();
    this.crew.add(this.girl, this.pup);
    this.scene.add(this.crew);
    this.helmets = [helmet(this.girl, 0.76), helmet(this.pup, 0.9)];
    noShadows(this.crew);
    this.portrait = crewPortrait(this.girl, this.pup);
    this.crew.visible = false;
  }

  buildPad() {
    this.launchRoot = new THREE.Group();
    this.launchRoot.userData.bakeInside = true;
    this.scene.add(this.launchRoot);
    this.scene.background.set('#9cddff');
    this.launchRoot.add(makeLaunchPad({ rocket: false }));
    this.launchRoot.add(mesh(new THREE.CylinderGeometry(9, 10, 0.6, 64), mat('#72c95a'), { y: -0.3, shadow: false }));
    this.launchRoot.add(mesh(new THREE.CircleGeometry(90, 64), mat('#65cde3'), { y: -0.65, rx: -Math.PI / 2, shadow: false }));
    for (let i = 0; i < 5; i++) {
      const cloud = makeCloud({ seed: i + 3, scale: 1.6 });
      cloud.position.set(i % 2 ? 6 : -6, 9 + i * 4, -5 - i);
      this.launchRoot.add(cloud);
    }
    this.rocket.position.set(0, 2.8, 0);
    this.rocket.scale.setScalar(1.8);
    this.launchRoot.add(this.crew);
    this.crew.visible = true;
    this.girl.position.copy(PAD_SPOTS[0]);
    this.pup.position.copy(PAD_SPOTS[1]);
    this.helmets.forEach((h) => { h.visible = false; });
    this.launchEarth = makePlanet({ id: 'earth', glow: '#a8ddff' }, camera.quaternion, 5);
    this.launchEarth.position.set(-4.5, 22, -12);
    this.launchEarth.visible = false;
    this.launchRoot.add(this.launchEarth);
    this.rocket.userData.window.material.map = null;
    this.rocket.userData.window.material.color.set('#8edbff');
    this.launchUi = launchHud({ onNumber: () => this.onNumber?.() });
  }

  async prepareLaunch() {
    // (the map's stops lie unseen round the pad, and one of them would take a tap meant for a helmet)
    this.mapTaps = this.tappables;
    this.tappables = [];
    preload(COUNT.flatMap((n) => T.number(n))); // (for a tap in the countdown, also before the app has stored them)
    const helmetsOn = this.offerHelmets();
    await wait(LEAD_MS);
    if (!this.alive) return;
    await Promise.all([say(SPACE_LINES.helmets), hop(this.girl, 0.3, 600), hop(this.pup, 0.3, 600)]);
    if (!this.alive) return;
    const began = performance.now();
    const why = say(SPACE_LINES.air);
    await wait(HELMETS_MS);
    if (!this.alive) return;
    helmetsOn();
    // (the walk runs under the line, and their faces are in the window as soon as they are aboard)
    const aboard = this.walkAboard().then(() => {
      if (!this.alive) return;
      this.board();
      this.tappables = [];
    });
    await why;
    if (this.alive && performance.now() - began <= BOARD_FITS_MS) await say(SPACE_LINES.board);
    await aboard;
    if (!this.alive) return;
    await this.countdown();
    if (!this.alive) return;
    this.offerStart();
  }

  /** A helmet waits over each head. A tap on a hero, or on the helmet, puts it on. Returns what puts the rest on. */
  offerHelmets() {
    const on = [false, false];
    const wear = (i) => {
      if (on[i]) return;
      on[i] = true;
      const helmet = this.helmets[i], glass = helmet.children[0].material, from = helmet.position.y;
      glass.opacity = 0.16;
      animate(300, (t) => { helmet.position.y = from * (1 - t); }, ease.in);
    };
    [this.girl, this.pup].forEach((who, i) => {
      const helmet = this.helmets[i];
      helmet.visible = true;
      helmet.position.y = HOVER;
      helmet.children[0].material.opacity = 0.35; // (brighter while it waits for her)
      who.userData.tapHeight = 2.4;
      this.tappable(who, () => {
        if (on[i]) return;
        sfx.pop();
        wear(i);
        hop(who, 0.25);
      });
    });
    const still = this.onUpdate((dt, t) => {
      if (on[0] && on[1]) return still();
      this.helmets.forEach((helmet, i) => { if (!on[i]) helmet.position.y = HOVER + Math.sin(t * 3 + i * 2) * 0.08; });
    });
    return () => [0, 1].forEach(wear);
  }

  /** A stroll to the rocket and the hop aboard. */
  walkAboard() {
    return animate(WALK_MS, (t) => {
      const at = t * WALK_MS, stroll = ease.inOut(Math.min(1, at / (WALK_MS - LEAP_MS))), leap = ease.inOut(Math.max(0, at - (WALK_MS - LEAP_MS)) / LEAP_MS);
      [this.girl, this.pup].forEach((who, i) => {
        const foot = PAD_SPOTS[i].clone().add(STROLL);
        if (leap) {
          who.position.lerpVectors(foot, SEATS[i], leap);
          who.position.y += Math.sin(leap * Math.PI) * 0.55;
        } else {
          who.position.lerpVectors(PAD_SPOTS[i], foot, stroll);
          who.position.y += Math.abs(Math.sin(stroll * Math.PI * 3)) * 0.15;
        }
        who.scale.setScalar(1 - leap * 0.8);
        who.userData.idle(performance.now() / 1000);
      });
    }, ease.linear);
  }

  /**
   * Five to one. Left alone, one line counts them all. Once she taps a numeral, that line stops and each number from
   * then on is said on its own, once: under her finger, or by itself if she only looks. Until those numbers are in
   * memory a tap leaves the line alone.
   */
  async countdown() {
    let numeral = 0, since = 0, hers = false, talk = say(SPACE_LINES.countdown);
    const said = new Set();
    const tell = () => { said.add(numeral); talk = say(T.number(numeral)); };
    this.onNumber = () => {
      if (!numeral || said.has(numeral)) return;
      // (numbers still loading would cut each other off: the long line goes on instead)
      if (!hers && !atHand(COUNT.slice(-numeral).flatMap((n) => T.number(n)))) return;
      hers = true;
      tell();
    };
    await animate(6200, (t) => {
      const ms = t * 6200;
      const n = Math.max(1, 5 - Math.floor(Math.max(0, ms / 1000 - 1.2)));
      if (n !== numeral) { numeral = n; since = ms; this.launchUi.number(n); }
      if (hers && !said.has(n) && ms - since >= LOOK_MS) tell();
    }, ease.linear);
    // (the last number is heard out before "Naciśnij START!")
    for (let heard; this.alive && heard !== talk;) await (heard = talk);
    this.onNumber = null;
  }

  /** The crew is in the rocket: their faces in its window. */
  board() {
    this.crew.visible = false;
    this.rocket.userData.window.material.map = this.portrait.texture;
    this.rocket.userData.window.material.color.set('#ffffff');
    this.rocket.userData.window.material.needsUpdate = true;
  }

  offerStart() {
    this.launchUi.start(() => {
      if (!this.alive || this.state !== 'launch') return;
      unlockAudio();
      this.inviteAt = null;
      this.launchUi.remove();
      this.liftOff();
    });
    this.inviteAt = performance.now() + 10000;
    say(SPACE_LINES.start);
  }

  async liftOff() {
    const go = say(SPACE_LINES.lift);
    let seeEarth;
    const earthBig = new Promise((resolve) => { seeEarth = resolve; });
    // (both lines about Earth are said while it is big on the screen, the rocket still climbing)
    const told = this.quick ? null : go.then(() => earthBig).then(() => this.alive && say(SPACE_LINES.earth))
      .then(() => this.alive && say(SPACE_LINES.round));
    sfx.whoosh();
    this.rocket.userData.flame.visible = true;
    const blue = new THREE.Color('#9cddff'), violet = new THREE.Color('#101944');
    await animate(this.quick ? 2400 : 5200, (t) => {
      this.rocket.position.y = 2.8 + t * 27;
      this.scene.background.copy(blue).lerp(violet, t);
      this.view.look.lerpVectors(PAD_VIEW.look, new THREE.Vector3(-1, 27, 0), t);
      this.view.pos.lerpVectors(PAD_VIEW.pos, new THREE.Vector3(0, 33, 22), t);
      this.launchEarth.visible = t > 0.45;
      const size = Math.max(0.01, (t - 0.45) / 0.55);
      if (size >= EARTH_BIG) seeEarth();
      this.launchEarth.scale.setScalar(size);
    }, ease.inOut);
    if (!this.alive) return;
    if (!this.quick) {
      await told;
      await wait(700);
      if (!this.alive) return;
    }
    const { pawWipe } = await import('../fx/transition.js');
    await pawWipe(() => {
      if (!this.alive) return;
      this.launchRoot.visible = false;
      this.map.visible = true;
      if (this.mapTaps) this.tappables = this.mapTaps;
      this.parkVehicle();
      this.changeState('waiting');
      this.direct(SPACE_LINES.map);
    });
  }
}
