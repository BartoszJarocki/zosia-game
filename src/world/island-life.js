// Small living things of the island, shared by the island itself and by the pictures of its facts.
// The bird and the butterfly look along +x; a flower stands on y = 0 and looks towards her.
import * as THREE from 'three';
import { mat, mesh } from '../models.js';
import { mergeModel } from '../fx/optimize.js';
import { ball, rod } from './sea-life.js';

const TAU = Math.PI * 2;
const moving = (o) => { o.userData.dynamic = true; return o; };
const part = (geo, material, opts) => mesh(geo, material, { shadow: false, ...opts });

/** A flower about 1 high. userData.open(k): 0 a bud, 1 wide open. droop(k) hangs its head. */
export function makeFlower({ color = '#f472b6', heart = '#ffd23f', petals = 8, stem = 0.72 } = {}) {
  const g = new THREE.Group(), green = mat('#3f9b46', { roughness: 0.8 }), pink = mat(color, { roughness: 0.6 });
  const stalk = moving(new THREE.Group()), head = moving(new THREE.Group()), crown = moving(new THREE.Group());
  stalk.add(rod([0, 0, 0], [0, stem, 0], 0.03, green, 8));
  for (const side of [-1, 1]) stalk.add(part(ball(0.15, 12), green, { x: side * 0.14, y: stem * (0.3 + side * 0.06), s: [1, 0.32, 0.5], rz: side * 0.6 }));
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * TAU;
    crown.add(part(ball(0.13, 12), pink, { x: Math.cos(a) * 0.19, y: Math.sin(a) * 0.19, s: [1.2, 0.72, 0.34], rz: a }));
  }
  head.add(crown, part(ball(0.115, 16), mat(heart, { roughness: 0.8 }), { z: 0.03, s: [1, 1, 0.55] }));
  head.position.y = stem;
  head.rotation.x = -0.35;
  stalk.add(head);
  g.add(stalk);
  g.userData.parts = { stalk, head, crown };
  g.userData.open = (k) => { crown.scale.set(0.3 + 0.7 * k, 0.3 + 0.7 * k, 1 + (1 - k) * 1.2); };
  g.userData.droop = (k) => { stalk.rotation.z = -0.3 * k; head.rotation.z = -1.5 * k; head.position.y = stem - 0.05 * k; };
  mergeModel(g);
  return g;
}

/** A flower in the grass: one drawing for all that never moves in it, and one for the petals that open. Looks up at her. */
export function makeLawnFlower(color, heart) {
  const g = makeFlower({ color, heart, stem: 0.5 });
  g.userData.parts.head.rotation.x = -0.75;
  return g;
}

function wingShape(points) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  for (const [a, b, c, d, e, f] of points) s.bezierCurveTo(a, b, c, d, e, f);
  return new THREE.ShapeGeometry(s, 10);
}

/** A butterfly, 1 long. userData.pose({ wings, sip }): wings 0 closed over its back … 1 flat; sip 0 … 1 lets its tongue down. */
export function makeBigButterfly(color = '#fb923c', spot = '#fff1c9') {
  const g = new THREE.Group(), body = mat('#3b2a1a', { roughness: 0.7 });
  g.add(part(ball(0.07, 14), body, { s: [3, 0.9, 0.9] }), part(ball(0.075, 14), body, { x: 0.25, y: 0.03 }));
  for (const side of [-1, 1]) g.add(rod([0.29, 0.07, side * 0.03], [0.44, 0.27, side * 0.1], 0.009, body, 6), part(ball(0.02, 8), body, { x: 0.44, y: 0.27, z: side * 0.1 }));
  const dark = mat('#4a2c17', { side: THREE.DoubleSide, roughness: 0.7 }), bright = mat(color, { side: THREE.DoubleSide, roughness: 0.6 }), pale = mat(spot, { side: THREE.DoubleSide, roughness: 0.6 });
  const fore = wingShape([[0.08, 0.3, 0.34, 0.62, 0.52, 0.56], [0.62, 0.5, 0.44, 0.12, 0, 0]]);
  const hind = wingShape([[-0.05, 0.28, -0.3, 0.46, -0.42, 0.34], [-0.54, 0.2, -0.32, 0.0, 0, 0]]);
  const wings = [-1, 1].map((side) => {
    const w = moving(new THREE.Group());
    w.position.set(0.04, 0.05, side * 0.03);
    for (const [geo, x] of [[fore, 0.02], [hind, -0.02]]) {
      w.add(part(geo, dark, { x }));
      for (const z of [-0.006, 0.006]) w.add(part(geo, bright, { x: x * 2, y: 0.03, z, s: 0.84 }));
    }
    for (const [x, y, r] of [[0.36, 0.44, 0.035], [0.27, 0.33, 0.028], [-0.29, 0.27, 0.04]]) for (const z of [-0.011, 0.011]) w.add(part(new THREE.CircleGeometry(r, 14), pale, { x, y, z }));
    g.add(w);
    return w;
  });
  const tongue = moving(new THREE.Group());
  tongue.position.set(0.31, 0.01, 0);
  tongue.add(rod([0, 0, 0], [0.05, -0.27, 0], 0.012, body, 6));
  g.add(tongue);
  g.userData.parts = { wings, tongue };
  g.userData.pose = ({ wings: k = 0.4, sip = 0 } = {}) => {
    wings.forEach((w, i) => { w.rotation.x = (i ? 1 : -1) * (0.12 + k * 1.3); });
    tongue.scale.setScalar(Math.max(0.001, sip));
  };
  g.userData.pose();
  mergeModel(g);
  return g;
}

/** A songbird, 1 long, brown with a speckled breast. userData.pose({ fly, hop, open }): fly beats its wings (radians). */
export function makeSongbird() {
  const g = new THREE.Group(), brown = mat('#8a6242', { roughness: 0.85 }), cream = mat('#fbe9cc', { roughness: 0.85 }), dark = mat('#2b1d14', { roughness: 0.4 }), beak = mat('#f2a33a', { roughness: 0.5 });
  g.add(part(ball(0.25, 20), brown, { y: 0.34, s: [1.35, 0.95, 0.9], rz: 0.25 }), part(ball(0.21, 18), cream, { x: 0.09, y: 0.29, s: [1.18, 0.95, 0.94], rz: 0.35 }));
  for (const [x, y, z] of [[0.24, 0.32, 0.12], [0.2, 0.24, 0.15], [0.12, 0.18, 0.16], [0.28, 0.25, 0.08], [0.14, 0.27, 0.185]]) for (const side of [-1, 1]) g.add(part(ball(0.017, 8), brown, { x, y, z: z * side }));
  const head = moving(new THREE.Group());
  head.position.set(0.27, 0.56, 0);
  head.add(part(ball(0.165, 20), brown), part(ball(0.12, 16), cream, { x: 0.05, y: -0.06, s: [1, 0.8, 0.95] }));
  for (const side of [-1, 1]) head.add(part(ball(0.027, 10), dark, { x: 0.1, y: 0.03, z: side * 0.118 }), part(ball(0.009, 6), mat('#ffffff'), { x: 0.115, y: 0.042, z: side * 0.137 }));
  head.add(part(new THREE.ConeGeometry(0.038, 0.13, 10), beak, { x: 0.215, y: -0.01, rz: -Math.PI / 2 }));
  const tail = part(ball(0.11, 12), brown, { x: -0.42, y: 0.29, s: [1.9, 0.28, 0.75], rz: 0.1 });
  const wings = [-1, 1].map((side) => {
    const w = moving(new THREE.Group());
    w.position.set(-0.02, 0.42, side * 0.17);
    w.add(part(ball(0.2, 14), mat('#6f4c32', { roughness: 0.85 }), { x: -0.08, y: -0.05, z: side * 0.02, s: [1.25, 0.62, 0.3], rz: 0.2 }));
    g.add(w);
    return w;
  });
  const out = [-1, 1].map((side) => { // the wings when it flies: long, to the side
    const w = moving(new THREE.Group());
    w.position.set(-0.02, 0.44, side * 0.14);
    w.add(part(ball(0.3, 14), mat('#6f4c32', { roughness: 0.85 }), { z: side * 0.28, s: [0.62, 0.1, 1.15] }));
    g.add(w);
    return w;
  });
  const legs = moving(new THREE.Group());
  for (const side of [-1, 1]) legs.add(rod([0.03, 0.14, side * 0.07], [0.05, 0, side * 0.07], 0.012, beak, 6), rod([0.05, 0.005, side * 0.07], [0.13, 0.005, side * 0.07], 0.011, beak, 6));
  g.add(head, tail, legs);
  g.userData.parts = { head, wings, out, legs };
  g.userData.pose = ({ fly = null, nod = 0 } = {}) => {
    const flies = fly !== null;
    wings.forEach((w) => { w.visible = !flies; });
    out.forEach((w, i) => { w.visible = flies; w.rotation.x = (i ? -1 : 1) * (fly ?? 0); });
    legs.visible = !flies;
    head.rotation.z = -nod;
  };
  g.userData.pose();
  mergeModel(g);
  return g;
}

/** A nest, about 1 across, its rim at y = 0.3. full: how much of it is built, in rounds of straw (userData.rounds). */
export function makeNest() {
  const g = new THREE.Group(), straws = ['#b98b4e', '#a87a42', '#c9a063'].map((c) => mat(c, { roughness: 1 }));
  const rounds = Array.from({ length: 5 }, (_, n) => {
    const round = new THREE.Group(), r = 0.27 + n * 0.045;
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * TAU + n * 0.7, tilt = ((i * 7 + n * 3) % 5 - 2) * 0.09;
      round.add(part(new THREE.CylinderGeometry(0.02, 0.02, 0.36, 5), straws[(i + n) % 3], { x: Math.cos(a) * r, y: 0.03 + n * 0.06, z: Math.sin(a) * r, rz: Math.PI / 2 + tilt, ry: -a + Math.PI / 2 }));
    }
    if (!n) round.add(part(new THREE.CylinderGeometry(0.28, 0.22, 0.08, 20), straws[1], { y: 0.03 }));
    round.userData.dynamic = true;
    g.add(round);
    return round;
  });
  g.userData.rounds = rounds;
  return g;
}

/** A chick in the nest: a downy head on a thin neck, its beak wide open. */
export function makeNestling() {
  const g = new THREE.Group(), skin = mat('#d9a38f', { roughness: 0.8 }), down = mat('#a58a74', { roughness: 1 }), yellow = mat('#ffd23f', { roughness: 0.5 });
  g.add(rod([0, -0.1, 0], [0, 0.12, 0], 0.045, skin, 8), part(ball(0.1, 14), skin, { y: 0.18 }), part(ball(0.06, 10), down, { x: -0.03, y: 0.25, s: [1, 0.7, 1] }));
  for (const side of [-1, 1]) g.add(part(ball(0.02, 8), mat('#2b1d14'), { x: 0.02, y: 0.2, z: side * 0.09 }));
  const beak = moving(new THREE.Group());
  beak.position.set(0.05, 0.22, 0);
  for (const side of [-1, 1]) beak.add(part(new THREE.ConeGeometry(0.052, 0.13, 8), yellow, { x: 0.05, y: 0.045 + side * 0.035, rz: -0.75 - side * 0.38 }));
  beak.add(part(ball(0.034, 8), mat('#ef6a5a'), { x: 0.045, y: 0.05 }));
  g.add(beak);
  g.userData.beak = beak;
  mergeModel(g);
  return g;
}
