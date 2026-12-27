// The island's little stories (adventure/events.js): why she could go to the place Chase suggests, shown at that place.
// The balloons fly off, ants march to the picnic, a car has lost a wheel. A tap on what she sees goes there, as a tap
// on the star does. Never a lock: every other place can be tapped just the same.
import * as THREE from 'three';
import { hop } from '../engine.js';
import { makeKitten, makeBalloon, mat, mesh } from '../models.js';
import { makeTree } from '../world/nature.js';
import { makeSeal } from '../world/sea-life.js';
import { makeSongbird } from '../world/island-life.js';
import { labelTexture, keep } from '../textures.js';
import { mergeModel } from '../fx/optimize.js';
import { sfx } from '../audio.js';
import { makeCar, makeParcel } from './hub-world.js';

// a tree of its own for the lost kitten, where the island's random trees never grow (always in view)
// (front left, between Balloon Hill and the Name Train: in frame on any screen, off the roads)
const KITTEN_TREE = new THREE.Vector3(-9.8, 0, 11.2);
const BALLOON_HILL = new THREE.Vector3(-13.5, 0, 8);

/**
 * Show a story. Returns { focus?, nudge() }: where the paw goes (the place's star otherwise), and what it does when she
 * has been quiet for a while.
 */
export function addStory(hub, event) {
  const go = () => hub.go(event.mission), place = hub.placeGroups[event.mission];
  return STORIES[event.id](hub, go, place) ?? { nudge() {} };
}

let alertTex = null;
/** A white speech bubble with a red "!" (drawn once). */
function alertTexture() {
  if (alertTex) return alertTex;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.strokeStyle = '#ef4444'; g.lineWidth = 14;
  g.beginPath(); g.arc(128, 116, 96, 0, Math.PI * 2); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(104, 206); g.lineTo(128, 246); g.lineTo(152, 206); g.closePath(); g.fillStyle = '#ef4444'; g.fill(); // the bubble's tail
  g.fillStyle = '#ef4444'; g.font = '700 150px Fredoka, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('!', 128, 124);
  alertTex = keep(new THREE.CanvasTexture(c));
  alertTex.colorSpace = THREE.SRGBColorSpace;
  return alertTex;
}

/** "!" in a speech bubble, bobbing over something. */
function alertBubble(hub, at, go) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: alertTexture(), depthTest: false }));
  sp.scale.setScalar(1.3);
  sp.renderOrder = 5;
  sp.userData.tapHeight = 0;
  sp.userData.tick = (dt, t) => { sp.position.set(at.x, at.y + Math.sin(t * 3) * 0.15, at.z); sp.scale.setScalar(1.3 + Math.max(0, Math.sin(t * 6)) * 0.12); sp.material.depthTest = !!hub.living?.open; }; // (behind an open picture)
  hub.scene.add(sp);
  hub.tappable(sp, go);
  return sp;
}

function lostKitten(hub, go) {
  const tree = makeTree({ type: 'round', scale: 1.05, seed: 77, season: hub.season });
  tree.position.copy(KITTEN_TREE);
  hub.scene.add(tree);
  const top = new THREE.Box3().setFromObject(tree).max.y;
  const perch = KITTEN_TREE.clone().setY(top - 0.35);
  const k = makeKitten();
  k.scale.setScalar(1.4);
  k.position.copy(perch);
  k.rotation.y = 0.4;
  k.userData.tapHeight = 0.6;
  k.userData.tick = (dt, t) => { k.userData.idle(t); k.rotation.z = Math.sin(t * 2.2) * 0.08; }; // a bit wobbly up there
  hub.scene.add(k);
  hub.tappable(k, go);
  setTimeout(() => hub.alive && sfx.meow(), 1200);
  return { focus: { marker: k, paw: { size: 1.4, at: [0, 1.72] } }, nudge: () => sfx.meow() };
}

function escapingBalloons(hub, go) {
  const cols = ['#ef4444', '#3b82f6', '#f59e0b'];
  cols.forEach((c, i) => {
    const b = makeBalloon(c, labelTexture('ABC'[i]));
    b.scale.setScalar(0.8);
    b.userData.tapHeight = 0;
    const phase = i / cols.length;
    b.userData.tick = (dt, t) => {
      const k = (t / 9 + phase) % 1; // rise for 9 s, then a new one comes up
      const a = i * 2.1 + k * 3;
      b.position.set(BALLOON_HILL.x + Math.cos(a) * (1 + k * 1.5), 3 + k * 6.5, BALLOON_HILL.z + Math.sin(a) * (1 + k * 1.2));
      b.scale.setScalar(0.8 * Math.min(1, k * 8, (1 - k) * 6));
      b.rotation.z = Math.sin(t * 1.5 + i) * 0.15;
    };
    hub.scene.add(b);
    hub.tappable(b, go);
  });
  return { nudge: () => sfx.pop() };
}

function lookoutAlarm(hub, go) {
  const g = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: '#ff2a2a', emissive: '#ff2a2a', emissiveIntensity: 3, roughness: 0.3 });
  const beacon = mesh(new THREE.SphereGeometry(0.5, 16, 12), red, { y: 12.6, shadow: false });
  g.add(beacon);
  // a red band flashing round the top deck: easy to see from anywhere on the island
  g.add(mesh(new THREE.TorusGeometry(2.72, 0.16, 8, 48), red, { y: 9.9, rx: Math.PI / 2, shadow: false }));
  g.add(mesh(new THREE.TorusGeometry(3.3, 0.14, 8, 48), red, { y: 2.6, rx: Math.PI / 2, shadow: false }));
  g.position.set(0, 0, -10.5);
  g.userData.tapHeight = 9;
  g.userData.tick = (dt, t) => {
    const on = Math.sin(t * 9) > 0;
    red.emissiveIntensity = on ? 4.5 : 0.3;
    beacon.scale.setScalar(on ? 1.2 : 1);
  };
  hub.scene.add(g);
  hub.tappable(g, go);
  alertBubble(hub, new THREE.Vector3(4.4, 8.6, -9.4), go);
  setTimeout(() => hub.alive && sfx.siren(2), 900);
  // Chase hears it: a bark and a hop, ready for action
  setTimeout(() => { if (!hub.alive || !hub.pup) return; sfx.bark(); hop(hub.pup, 0.5); hub.pup.userData.setHappy(2.5); }, 1700);
  return { nudge: () => sfx.siren(1) };
}

const TAU = Math.PI * 2;
/** Something small at a place: it moves (tick) and a tap on it goes there. at: place-local. */
function put(hub, place, obj, [x, y, z], go, tick) {
  obj.position.set(x, y, z);
  if (tick) obj.userData.tick = tick; else obj.userData.dynamic = true;
  (place ?? hub.scene).add(obj);
  if (go) hub.tappable(obj, go);
  return obj;
}

const STEAM = new THREE.SphereGeometry(1, 10, 8);
STEAM.userData.shared = true;
/** Steam that rises and thins out. wide: how far it spreads. */
function steam(hub, place, at, { wide = 0.5, high = 1.8, size = 0.3, n = 5 } = {}) {
  const g = new THREE.Group(), puffs = Array.from({ length: n }, () => {
    const p = new THREE.Mesh(STEAM, new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, roughness: 1, depthWrite: false }));
    p.userData.dynamic = true;
    g.add(p);
    return p;
  });
  return put(hub, place, g, at, null, (dt, t) => puffs.forEach((p, i) => {
    const k = (t * 0.32 + i / n) % 1, a = i * 2.4;
    p.position.set(Math.cos(a) * wide * k, high * k, Math.sin(a) * wide * k);
    p.scale.setScalar(size * (0.4 + k * 1.3));
    p.material.opacity = 0.8 * Math.min(1, k * 6) * (1 - k);
  }));
}

/** The name train is under steam and waits for its letters. */
function trainWaits(hub, go, place) {
  steam(hub, place, [-2.2, 1.9, 0]);
  setTimeout(() => hub.alive && sfx.toot(), 1200);
  return { nudge: () => sfx.toot() };
}

/** A car stands before the cones and edges to and fro. */
function carBlocked(hub, go, place) {
  const car = makeCar(mat('#16a34a', { roughness: 0.35 }));
  car.scale.setScalar(1.1);
  mergeModel(car);
  put(hub, place, car, [-3.4, 0, 0.35], go, (dt, t) => { car.position.x = -3.4 + Math.max(0, Math.sin(t * 1.3)) * 0.3; });
  setTimeout(() => hub.alive && sfx.honk(), 1200);
  return { nudge: () => { sfx.honk(); hop(car, 0.2, 380); } };
}

function makeDuck(color, bill) {
  const g = new THREE.Group(), down = mat(color, { roughness: 0.8 }), part = (geo, m, o) => g.add(mesh(geo, m, { shadow: false, ...o }));
  part(new THREE.SphereGeometry(0.5, 18, 14), down, { y: 0.24, s: [1.2, 0.7, 0.85] });
  part(new THREE.ConeGeometry(0.2, 0.4, 10), down, { x: -0.62, y: 0.4, rz: 0.9 });
  part(new THREE.SphereGeometry(0.27, 16, 12), down, { x: 0.4, y: 0.76 });
  part(new THREE.SphereGeometry(0.14, 12, 8), mat(bill), { x: 0.68, y: 0.71, s: [1.3, 0.4, 0.9] });
  for (const z of [-0.18, 0.18]) part(new THREE.SphereGeometry(0.045, 8, 6), mat('#1f2937'), { x: 0.52, y: 0.86, z });
  mergeModel(g);
  return g;
}

/** A duck swims round the river, her ducklings behind her. They hatch in spring: later in the year they are grown. */
function ducklings(hub, go, place) {
  const little = hub.season === 'spring' || hub.season === 'summer';
  const family = [makeDuck('#a9744a', '#f59e0b'), ...Array.from({ length: 3 }, () => (little ? makeDuck('#ffe066', '#f97316') : makeDuck('#b98a5e', '#f59e0b')))], all = new THREE.Group();
  family.forEach((d, i) => { d.scale.setScalar(!i ? 1 : little ? 0.62 : 0.85); d.userData.dynamic = true; all.add(d); });
  put(hub, place, all, [0, 0.12, 0], go, (dt, t) => family.forEach((d, i) => {
    const a = t * 0.32 - (i ? 0.2 + i * 0.32 : 0);
    d.position.set(Math.cos(a) * 2.45, Math.sin(t * 2.4 + i) * 0.03, Math.sin(a) * 2.45);
    d.rotation.y = -a - Math.PI / 2;
  }));
  all.userData.tapHeight = 0.3;
  const quack = () => sfx.quack();
  setTimeout(() => hub.alive && quack(), 1200);
  return { nudge: quack };
}

let thought = null;
/** A thought bubble with a bone in it (drawn once). */
function thoughtTexture() {
  if (thought) return thought;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d'), disc = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
  g.fillStyle = '#ffffff';
  for (const [x, y, r] of [[92, 92, 62], [160, 84, 66], [190, 120, 48], [70, 126, 44], [130, 134, 58], [66, 204, 18], [40, 236, 10]]) disc(x, y, r);
  g.save();
  g.translate(130, 108); g.rotate(-0.5); g.fillStyle = '#e8c48f';
  g.fillRect(-42, -13, 84, 26);
  for (const x of [-44, 44]) for (const y of [-13, 13]) disc(x, y, 18);
  g.restore();
  thought = keep(new THREE.CanvasTexture(c));
  thought.colorSpace = THREE.SRGBColorSpace;
  return thought;
}

/** Chase, in the cruiser, thinks of a bone. */
function hungryChase(hub, go) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: thoughtTexture(), depthTest: false, transparent: true })), head = new THREE.Vector3();
  s.renderOrder = 5;
  s.userData.tapHeight = 0;
  put(hub, null, s, [0, 0, 0], go, (dt, t) => {
    hub.pup.userData.parts.head.getWorldPosition(head);
    s.position.set(head.x + 1.7, head.y + 1.9 + Math.sin(t * 2) * 0.08, head.z);
    s.scale.setScalar(2.5);
    s.visible = !hub.busy;
    s.material.depthTest = !!hub.living?.open; // (behind an open picture)
  });
  return { nudge: () => { sfx.bark(); hop(hub.pup, 0.4); } };
}

/** Parcels lie about in front of the post office; one still rolls. */
function parcelsLost(hub, go, place) {
  const lie = [[-2.5, 0.1, 2.5, 0.4, 0], [-0.4, 0.1, 3.4, 1.9, 0], [2.0, 0.55, 2.9, 0.9, Math.PI / 2], [3.4, 0.1, 1.2, 2.6, 0]].map(([x, y, z, ry, rz]) => {
    const p = makeParcel();
    p.scale.setScalar(1.35);
    p.rotation.set(0, ry, rz);
    mergeModel(p);
    return put(hub, place, p, [x, y, z], go);
  });
  const rolls = lie[2];
  rolls.userData.tick = (dt, t) => { rolls.rotation.z = Math.PI / 2 + Math.sin(t * 1.8) * 0.22; };
  return { nudge: () => { sfx.pop(); lie.forEach((p, i) => setTimeout(() => hub.alive && hop(p, 0.4, 340), i * 120)); } };
}

/** Ants walk in a line across the grass to the picnic basket. */
function ants(hub, go, place) {
  const N = 8, body = new THREE.SphereGeometry(0.1, 8, 6), way = new THREE.CatmullRomCurve3([[-4.3, 3.1], [-2.6, 2.5], [-1.4, 1.5], [0, 1.45], [0.95, 0.25]].map(([x, z]) => new THREE.Vector3(x, 0.2, z)));
  const all = new THREE.Group(), black = mat('#3b2418', { roughness: 0.5 }), parts = [[-0.17, 1.35], [0, 0.8], [0.15, 1]].map(([x, s]) => {
    const m = new THREE.InstancedMesh(body, black, N);
    m.frustumCulled = false;
    m.userData = { x, s, dynamic: true };
    all.add(m);
    return m;
  });
  const ant = new THREE.Object3D(), bit = new THREE.Object3D(), at = new THREE.Vector3(), ahead = new THREE.Vector3();
  ant.add(bit);
  put(hub, place, all, [0, 0, 0], null, (dt, t) => {
    for (let i = 0; i < N; i++) {
      const k = (t * 0.035 + i / N) % 1;
      way.getPointAt(k, at); way.getPointAt(Math.min(1, k + 0.01), ahead);
      ant.position.copy(at);
      ant.rotation.y = Math.atan2(at.z - ahead.z, ahead.x - at.x) + Math.sin(t * 9 + i * 2) * 0.12;
      ant.scale.setScalar(1.25 * Math.min(1, k * 12, (1 - k) * 12) + 0.001);
      for (const m of parts) {
        bit.position.set(m.userData.x, 0, 0); bit.scale.setScalar(m.userData.s);
        ant.updateMatrixWorld(true);
        m.setMatrixAt(i, bit.matrixWorld);
      }
    }
    for (const m of parts) m.instanceMatrix.needsUpdate = true;
  });
  // (a finger is much bigger than an ant: the whole line takes the tap)
  const line = new THREE.Mesh(new THREE.BoxGeometry(5, 0.8, 1.6), new THREE.MeshBasicMaterial({ visible: false }));
  line.rotation.y = 0.4;
  line.userData.tapHeight = 0;
  put(hub, place, line, [-1.8, 0.4, 1.9], go);
  return { nudge: () => sfx.rustle() };
}

/** In winter a bird has come for the crumbs: it hops about on the blanket and pecks. */
function birdGuest(hub, go, place) {
  const bird = makeSongbird();
  bird.scale.setScalar(2);
  bird.userData.tapHeight = 0.4;
  put(hub, place, bird, [-0.3, 0.42, 0.5], go, (dt, t) => {
    const step = Math.floor(t / 1.6), k = Math.min(1, (t / 1.6 - step) * 3), spot = (i) => -0.9 + ((i * 0.618) % 1) * 1.3;
    bird.position.x = THREE.MathUtils.lerp(spot(step), spot(step + 1), k);
    bird.position.y = 0.42 + Math.sin(k * Math.PI) * 0.22;
    bird.rotation.y = spot(step + 1) < spot(step) ? Math.PI : 0;
    bird.userData.pose({ nod: k < 1 ? 0 : Math.max(0, Math.sin(t * 9)) });
  });
  setTimeout(() => hub.alive && sfx.chirp(), 1200);
  return { nudge: () => sfx.chirp() };
}

/** A car has lost a wheel: it leans on that corner, and the wheel lies beside it. */
function wheelLost(hub, go, place) {
  const car = makeCar(mat('#f59e0b', { roughness: 0.35 }), 3), lean = new THREE.Group();
  mergeModel(car);
  car.rotation.set(0.12, 0, -0.13);
  lean.add(car);
  lean.scale.setScalar(1.15);
  lean.rotation.y = 0.2;
  lean.userData.tapHeight = 0.8;
  put(hub, place, lean, [-0.9, 0.1, 2.3], go, (dt, t) => { car.rotation.z = -0.13 + Math.sin(t * 2.2) * 0.015; });
  const wheel = mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.2, 18), mat('#1f2937'), { shadow: false });
  wheel.add(mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.22, 12), mat('#cbd5e1'), { shadow: false }));
  wheel.rotation.set(0.2, 0, 0.1);
  put(hub, place, wheel, [0.75, 0.24, 2.9], go);
  return { nudge: () => { sfx.honk(); hop(lean, 0.2, 380); } };
}

/** The Lookout's lift goes up and down its tower, its window lit. */
function liftRuns(hub, go) {
  const cabin = new THREE.Group();
  cabin.add(mesh(new THREE.BoxGeometry(1.15, 1.15, 0.5), mat('#2563eb', { roughness: 0.4 }), { shadow: false }),
    mesh(new THREE.BoxGeometry(0.8, 0.75, 0.52), new THREE.MeshStandardMaterial({ color: '#fff3b0', emissive: '#ffd84a', emissiveIntensity: 0.9 }), { y: 0.05, shadow: false }));
  cabin.userData.tapHeight = 0;
  put(hub, null, cabin, [0, 3.6, -9.1], go, (dt, t) => { cabin.position.y = 5.6 - Math.cos(t * 0.8) * 2.1; });
  setTimeout(() => hub.alive && sfx.ding(), 1200);
  return { nudge: () => sfx.ding() };
}

/** Steam rolls out from under the rocket. */
function rocketReady(hub, go, place) {
  steam(hub, place, [0, 0.5, 0.6], { wide: 3, high: 1.1, size: 0.75, n: 7 });
  setTimeout(() => hub.alive && sfx.whoosh(), 1200);
  return { nudge: () => sfx.whoosh() };
}

/** A seal has come up on the sand by the pier. It looks round and lifts its tail. */
function sealVisits(hub, go, place) {
  const seal = makeSeal(), g = new THREE.Group();
  seal.scale.setScalar(1.7);
  seal.rotation.y = -0.75; // (it looks at the island)
  g.add(seal);
  g.userData.tapHeight = 1;
  put(hub, place, g, [-1.5, 0.16, 1.3], go, (dt, t) => { seal.rotation.y = -0.75 + Math.sin(t * 0.6) * 0.18; seal.rotation.z = Math.max(0, Math.sin(t * 1.1)) * 0.05; });
  setTimeout(() => hub.alive && sfx.splash(), 1200);
  return { nudge: () => hop(g, 0.25, 400) };
}

const STORIES = {
  'lost-kitten': lostKitten, 'balloons-escaping': escapingBalloons, 'lookout-alarm': lookoutAlarm,
  'train-waits': trainWaits, 'car-blocked': carBlocked, ducklings, 'hungry-chase': hungryChase, 'parcels-lost': parcelsLost,
  ants, 'bird-guest': birdGuest, 'wheel-lost': wheelLost, 'lift-runs': liftRuns, 'rocket-ready': rocketReady, 'seal-visits': sealVisits,
};
