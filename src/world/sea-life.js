// The animals and small boats of the bay, shared by the stops on the map and by the pictures of their facts.
// Everything looks along +x and stands on y = 0 (what swims or flies has its middle there). About 2 units long.
import * as THREE from 'three';
import { mat, mesh } from '../models.js';
import { mergeModel } from '../fx/optimize.js';

const TAU = Math.PI * 2;
const smooth = THREE.MathUtils.smoothstep;
export const ball = (r, seg = 16) => new THREE.SphereGeometry(r, seg, Math.round(seg * 0.7));
export const rod = (from, to, r, material, seg = 6) => {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
  const m = mesh(new THREE.CylinderGeometry(r, r, a.distanceTo(b), seg), material, { shadow: false });
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return m;
};

/** A value along a body, from [[t, value], ...], without corners. */
function along(table, t) {
  let i = 1;
  while (i < table.length - 1 && t > table[i][0]) i++;
  const [t0, a] = table[i - 1], [t1, b] = table[i];
  return a + (b - a) * smooth(t, t0, t1);
}

/**
 * One smooth body along a line of points in the x-y plane. radius: [[t, r], ...] from its first point to its last.
 * color(t, up, side) paints it: up is 1 on the back and -1 on the belly.
 */
export function bodyGeometry(points, radius, color, { rings = 40, round = 20, flat = 1 } = {}) {
  const line = new THREE.CatmullRomCurve3(points.map(([x, y]) => new THREE.Vector3(x, y, 0)));
  const at = [], paint = [], index = [], c = new THREE.Color();
  for (let i = 0; i <= rings; i++) {
    const t = i / rings, p = line.getPointAt(t), d = line.getTangentAt(t), r = along(radius, t);
    for (let j = 0; j < round; j++) {
      const a = (j / round) * TAU, up = Math.cos(a), side = Math.sin(a);
      at.push(p.x - d.y * up * r, p.y + d.x * up * r, side * r * flat);
      c.set(color(t, up, side));
      paint.push(c.r, c.g, c.b);
      if (i === rings) continue;
      const here = i * round + j, beside = i * round + (j + 1) % round;
      index.push(here, beside, here + round, beside, beside + round, here + round);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(paint, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
const skin = () => mat('#ffffff', { vertexColors: true, roughness: 0.6 });

/** Dark blotches, always in the same places. */
const blotch = (x, y, size = 1) => Math.sin(x * 23 * size + 1.3) * Math.sin(y * 7 * size + x * 11 * size) > 0.42;

/** A grey seal with a pale belly and dark spots. swim: stretched out in the water, else resting with its head up. */
export function makeSeal({ swim = false } = {}) {
  const g = new THREE.Group(), body = new THREE.Group();
  const line = swim ? [[-1, 0], [-0.4, 0.02], [0.2, 0.02], [0.62, 0.03], [0.86, 0.05]]
    : [[-1, 0.13], [-0.5, 0.25], [0.05, 0.36], [0.45, 0.46], [0.66, 0.68], [0.8, 0.84]];
  const thick = [[0, 0.05], [0.16, 0.15], [0.46, 0.35], [0.66, 0.31], [0.84, 0.2], [1, 0.17]];
  body.add(mesh(bodyGeometry(line, thick, (t, up, side) => (up < -0.35 ? '#dfe6ee' : up > 0.05 && blotch(t * 2.2, Math.atan2(side, up)) ? '#66758a' : '#9fb0c4'),
    { rings: 56, round: 28, flat: 1.12 }), skin(), { shadow: false }));
  const grey = mat('#9fb0c4', { roughness: 0.6 }), pale = mat('#e6ecf3', { roughness: 0.6 }), dark = mat('#1b2433', { roughness: 0.25 });
  const head = new THREE.Group();
  head.position.set(swim ? 0.92 : 0.86, swim ? 0.07 : 0.92, 0);
  if (!swim) head.rotation.z = -0.08;
  head.add(mesh(ball(0.235, 22), grey, { s: [1.08, 0.95, 1], shadow: false }));
  for (const side of [-1, 1]) {
    head.add(mesh(ball(0.105, 14), pale, { x: 0.19, y: -0.07, z: side * 0.062, s: [0.95, 0.8, 1], shadow: false })); // its whisker cushions
    head.add(mesh(ball(0.058, 14), dark, { x: 0.155, y: 0.075, z: side * 0.137, shadow: false }));
    head.add(mesh(ball(0.018, 8), mat('#ffffff'), { x: 0.2, y: 0.103, z: side * 0.152, shadow: false }));
    for (const [y, z] of [[-0.03, 0.2], [-0.08, 0.23], [-0.13, 0.21]]) head.add(rod([0.22, y * 0.6 - 0.04, side * 0.1], [0.23, y - 0.01, side * (z + 0.03)], 0.0035, mat('#d5dde8'), 4));
  }
  head.add(mesh(ball(0.042, 12), dark, { x: 0.275, y: -0.018, s: [0.7, 0.75, 1.15], shadow: false }));
  head.userData.dynamic = true;
  const flippers = [];
  for (const side of [-1, 1]) {
    const flipper = new THREE.Group();
    flipper.position.set(swim ? 0.34 : 0.32, swim ? -0.12 : 0.2, side * 0.27);
    flipper.rotation.set(side * 0.35, side * 0.5, swim ? -0.35 : -0.2);
    flipper.userData.dynamic = true;
    flipper.add(mesh(ball(0.2, 14), grey, { x: -0.1, y: -0.05, z: side * 0.08, s: [1.05, 0.22, 0.52], shadow: false }));
    flippers.push(flipper);
    body.add(flipper);
  }
  const tail = new THREE.Group();
  tail.position.set(-0.95, swim ? 0 : 0.12, 0);
  tail.userData.dynamic = true;
  for (const side of [-1, 1]) {
    for (const spread of [0.1, 0.42]) tail.add(mesh(ball(0.2, 12), grey, { x: -0.17, y: 0.01, z: side * (0.05 + spread * 0.24), ry: side * spread, s: [1.05, 0.16, 0.34], shadow: false }));
  }
  body.add(head, tail);
  g.add(body);
  g.userData.parts = { body, head, flippers, tail };
  mergeModel(g);
  return g;
}

/** One wing of a gull, spread: grey with a black tip and a white edge. It turns about its shoulder. */
function wing(side) {
  const g = new THREE.Group();
  g.userData.dynamic = true;
  const plate = (points, color, lift) => {
    const shape = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, z)));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.022, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.01, bevelSegments: 1, curveSegments: 4 });
    geo.rotateX(Math.PI / 2);
    g.add(mesh(geo, mat(color, { roughness: 0.7 }), { y: lift, s: [1, 1, side], shadow: false }));
  };
  plate([[0.2, 0], [0.27, 0.45], [0.12, 0.86], [-0.06, 0.8], [-0.12, 0.42], [-0.2, 0]], '#bcc8d5', 0);
  plate([[-0.18, 0], [-0.11, 0.42], [-0.05, 0.8], [-0.1, 0.82], [-0.2, 0.44], [-0.29, 0]], '#ffffff', -0.004);
  plate([[0.12, 0.84], [-0.06, 0.78], [-0.2, 1.18], [-0.13, 1.22]], '#27303d', 0.002);
  return g;
}

/** A white gull with a grey back, a yellow beak with a red spot, and webbed feet. pose(flying): wings spread or folded. */
export function makeGull() {
  const g = new THREE.Group(), body = new THREE.Group();
  body.position.y = 0.42;
  body.userData.dynamic = true;
  const white = mat('#ffffff', { roughness: 0.65 }), dark = mat('#1b2433', { roughness: 0.3 }), pink = mat('#f2a3a0');
  body.add(mesh(bodyGeometry([[-0.62, 0.05], [-0.3, 0], [0.1, -0.01], [0.36, 0.09], [0.47, 0.27]], [[0, 0.03], [0.2, 0.12], [0.55, 0.215], [0.8, 0.16], [1, 0.115]],
    (t, up) => (t > 0.16 && t < 0.72 && up > 0.45 ? '#a9b7c6' : '#ffffff'), { rings: 26, round: 18 }), skin(), { shadow: false }));
  const head = new THREE.Group();
  head.position.set(0.5, 0.36, 0);
  head.userData.dynamic = true;
  head.add(mesh(ball(0.145, 18), white, { s: [1.08, 0.98, 0.95], shadow: false }));
  const yellow = mat('#ffc531', { roughness: 0.4 });
  head.add(mesh(new THREE.ConeGeometry(0.052, 0.24, 10), yellow, { x: 0.235, y: -0.022, rz: -Math.PI / 2 - 0.12, s: [1, 1, 0.75], shadow: false }));
  head.add(mesh(ball(0.02, 8), mat('#ef4444'), { x: 0.275, y: -0.052, s: [1.2, 1, 1.6], shadow: false }));
  for (const side of [-1, 1]) {
    head.add(mesh(ball(0.028, 10), dark, { x: 0.082, y: 0.035, z: side * 0.118, shadow: false }));
    head.add(mesh(ball(0.009, 6), white, { x: 0.1, y: 0.046, z: side * 0.137, shadow: false }));
  }
  const folded = new THREE.Group();
  for (const side of [-1, 1]) {
    folded.add(mesh(ball(0.24, 16), mat('#a9b7c6', { roughness: 0.7 }), { x: -0.08, y: 0.035, z: side * 0.15, s: [1.5, 0.62, 0.38], rz: 0.1, shadow: false }));
    folded.add(mesh(ball(0.1, 12), dark, { x: -0.5, y: 0.02, z: side * 0.085, s: [1.9, 0.42, 0.42], rz: 0.06, shadow: false }));
  }
  folded.userData.dynamic = true;
  const wings = [wing(-1), wing(1)];
  wings.forEach((w, i) => { w.position.set(0.04, 0.1, i ? 0.1 : -0.1); });
  const legs = [-1, 1].map((side) => {
    const leg = new THREE.Group();
    leg.position.set(0.02, -0.16, side * 0.08);
    leg.userData.dynamic = true;
    leg.add(rod([0, 0, 0], [0, -0.25, 0], 0.016, pink, 8));
    const web = new THREE.Shape([[0, 0], [0.17, 0.085], [0.145, 0], [0.17, -0.085]].map(([x, z]) => new THREE.Vector2(x, z)));
    const foot = new THREE.ExtrudeGeometry(web, { depth: 0.018, bevelEnabled: false });
    foot.rotateX(Math.PI / 2);
    leg.add(mesh(foot, pink, { x: -0.03, y: -0.24, shadow: false }));
    return leg;
  });
  body.add(head, folded, ...wings, ...legs);
  g.add(body);
  g.userData.parts = { body, head, folded, wings, legs };
  /** spread: the wings are out, and flap (radians) lifts their tips. swimming and flying gulls tuck their legs away. */
  g.userData.pose = ({ spread = false, flap = 0, legs: down = !spread } = {}) => {
    folded.visible = !spread;
    wings.forEach((w, i) => { w.visible = spread; w.rotation.x = (i ? -1 : 1) * flap; });
    legs.forEach((l) => { l.visible = down; });
  };
  g.userData.pose();
  mergeModel(g);
  return g;
}

/** A gull's chick: a grey ball of down with dark spots. */
export function makeChick() {
  const g = new THREE.Group();
  const down = '#b9b2a4', spots = '#5c5349';
  const fluff = (x, y, r, long, size) => {
    const table = [[0, 0.02], [0.12, r * 0.62], [0.5, r], [0.88, r * 0.62], [1, 0.02]];
    return mesh(bodyGeometry([[x - r * long, y], [x, y], [x + r * long, y]], table, (t, up, side) => (up > -0.2 && blotch(t * 1.7, Math.atan2(side, up), size) ? spots : down), { rings: 26, round: 24 }),
      mat('#ffffff', { vertexColors: true, roughness: 1 }), { shadow: false });
  };
  const head = new THREE.Group();
  head.position.set(0.16, 0.42, 0);
  head.userData.dynamic = true;
  head.add(fluff(0, 0, 0.125, 1, 1.4));
  head.add(mesh(new THREE.ConeGeometry(0.036, 0.13, 8), mat('#4b4039'), { x: 0.16, y: -0.02, rz: -Math.PI / 2, shadow: false }));
  for (const side of [-1, 1]) {
    head.add(mesh(ball(0.024, 8), mat('#1b2433', { roughness: 0.3 }), { x: 0.075, y: 0.03, z: side * 0.093, shadow: false }));
    g.add(rod([0.02, 0.12, side * 0.06], [0.03, 0, side * 0.06], 0.014, mat('#c58d86'), 6));
    g.add(mesh(ball(0.05, 8), mat('#c58d86'), { x: 0.06, y: 0.012, z: side * 0.06, s: [1.2, 0.25, 0.9], shadow: false }));
  }
  g.add(fluff(0, 0.23, 0.17, 1.2, 1), head);
  g.userData.parts = { head };
  mergeModel(g);
  return g;
}

/** A crab looking at her (along +z): four legs and a claw on each side, eyes on stalks. */
export function makeCrab() {
  const g = new THREE.Group(), body = new THREE.Group();
  const red = mat('#ef4f43', { roughness: 0.5 }), deep = mat('#c22f33', { roughness: 0.6 }), dark = mat('#1b2433', { roughness: 0.3 });
  body.position.y = 0.3;
  body.userData.dynamic = true;
  body.add(mesh(ball(0.36, 24), red, { s: [1.3, 0.62, 0.95], shadow: false }));
  body.add(mesh(ball(0.3, 16), mat('#ffb59a', { roughness: 0.6 }), { y: -0.09, z: 0.08, s: [1.15, 0.45, 0.95], shadow: false }));
  for (const [x, z] of [[-0.16, -0.06], [0.14, -0.1], [0.02, 0.04]]) body.add(mesh(ball(0.035, 8), deep, { x, y: 0.205, z, s: [1, 0.4, 1], shadow: false }));
  const legs = [], claws = [];
  for (const side of [-1, 1]) {
    body.add(rod([side * 0.12, 0.14, 0.2], [side * 0.14, 0.31, 0.27], 0.022, red, 8));
    body.add(mesh(ball(0.066, 14), mat('#ffffff', { roughness: 0.3 }), { x: side * 0.14, y: 0.35, z: 0.28, shadow: false }));
    body.add(mesh(ball(0.035, 10), dark, { x: side * 0.135, y: 0.355, z: 0.327, shadow: false }));
    for (let i = 0; i < 4; i++) {
      const leg = new THREE.Group(), z = 0.16 - i * 0.13;
      leg.position.set(side * 0.34, -0.04, z);
      leg.userData.dynamic = true;
      const out = (0.27 + (i % 3) * 0.03) * side, back = (i - 1.2) * -0.05;
      leg.add(rod([0, 0, 0], [out, 0.1, back], 0.034, red, 8), rod([out, 0.1, back], [out * 1.62, -0.25, back * 1.6], 0.022, deep, 8), mesh(ball(0.036, 8), red, { x: out, y: 0.1, z: back, shadow: false }));
      legs.push(leg);
      body.add(leg);
    }
    const claw = new THREE.Group();
    claw.position.set(side * 0.4, 0.05, 0.2);
    claw.userData.dynamic = true;
    claw.add(rod([0, 0, 0], [side * 0.2, 0.12, 0.12], 0.045, red, 8));
    claw.add(mesh(ball(0.13, 14), red, { x: side * 0.27, y: 0.2, z: 0.14, s: [1, 1.05, 0.7], shadow: false }));
    for (const jaw of [-1, 1]) claw.add(mesh(new THREE.ConeGeometry(0.055, 0.2, 8), jaw > 0 ? red : deep, { x: side * 0.27 + jaw * 0.055, y: 0.35, z: 0.14, rz: jaw * -0.12 + 0.1 * side, shadow: false }));
    claws.push(claw);
    body.add(claw);
  }
  body.add(mesh(new THREE.TorusGeometry(0.07, 0.012, 6, 12, Math.PI), dark, { y: 0.03, z: 0.335, rz: Math.PI, rx: -0.15, shadow: false }));
  g.add(body);
  g.userData.parts = { body, legs, claws };
  /** The legs of one side step in turn while it goes sideways. */
  g.userData.step = (phase, going = 1) => {
    legs.forEach((leg, i) => { leg.rotation.z = Math.sin(phase + (i % 4) * 2.1 + (i > 3 ? 1 : 0)) * 0.22 * going; });
    body.position.y = 0.3 + Math.abs(Math.sin(phase)) * 0.025 * going;
    claws.forEach((c, i) => { c.rotation.z = Math.sin(phase * 0.5 + i * 2) * 0.1; });
  };
  mergeModel(g);
  return g;
}

/** An octopus looking at her (along +z), its eight arms spread like a fan so each can be counted. */
export function makeOctopus() {
  const g = new THREE.Group(), arms = [];
  const skinTone = mat('#a78bfa', { roughness: 0.5 }), dark = mat('#1b2433', { roughness: 0.3 });
  for (let i = 0; i < 8; i++) {
    const arm = new THREE.Group(), out = (i - 3.5) / 3.5, side = Math.sign(out);
    const from = out * 0.27, reach = out * 0.86, low = -0.68 + Math.abs(out) * 0.42;
    const own = new THREE.MeshStandardMaterial({ color: '#a78bfa', roughness: 0.5 });
    own.userData.own = true; // (each arm is counted in its own colour)
    const line = new THREE.CatmullRomCurve3([[from, 0], [from + out * 0.12, -0.22], [reach * 0.86, low], [reach + side * 0.13, low - 0.02], [reach + side * 0.16, low + 0.12]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
    const tube = new THREE.TubeGeometry(line, 20, 0.075, 10), p = tube.attributes.position;
    const middle = new THREE.Vector3(), v = new THREE.Vector3(); // (each arm gets thinner to its tip)
    for (let k = 0; k <= 20; k++) {
      line.getPointAt(k / 20, middle);
      for (let j = 0; j <= 10; j++) { const n = k * 11 + j; v.fromBufferAttribute(p, n).sub(middle).multiplyScalar(1.1 - 0.72 * (k / 20)).add(middle); p.setXYZ(n, v.x, v.y, v.z); }
    }
    arm.add(mesh(tube, own, { shadow: false }), mesh(ball(0.03, 8), own, { x: reach + side * 0.16, y: low + 0.12, shadow: false }));
    arm.position.z = (i % 2) * 0.06;
    arm.userData.dynamic = true;
    arms.push(arm);
    g.add(arm);
  }
  const head = new THREE.Group();
  head.userData.dynamic = true;
  head.add(mesh(ball(0.36, 26), skinTone, { y: 0.32, s: [0.98, 1.12, 0.9], shadow: false }), mesh(ball(0.3, 20), skinTone, { y: 0.03, s: [1.05, 0.62, 0.8], shadow: false }));
  for (const side of [-1, 1]) {
    head.add(mesh(ball(0.09, 16), mat('#ffffff', { roughness: 0.3 }), { x: side * 0.135, y: 0.2, z: 0.29, shadow: false }));
    head.add(mesh(ball(0.05, 12), dark, { x: side * 0.13, y: 0.2, z: 0.355, shadow: false }));
  }
  head.add(mesh(new THREE.TorusGeometry(0.07, 0.014, 6, 12, Math.PI), dark, { y: 0.08, z: 0.3, rz: Math.PI, shadow: false }));
  g.add(head);
  g.userData.parts = { head, arms };
  mergeModel(g);
  return g;
}

/** A small fish. */
export function makeFish(color = '#fb923c', fin = '#fde68a') {
  const g = new THREE.Group();
  g.add(mesh(bodyGeometry([[-0.2, 0], [0, 0], [0.24, 0]], [[0, 0.035], [0.55, 0.125], [0.85, 0.09], [1, 0.02]], (t, up) => (up < -0.4 ? '#fff3dc' : color), { rings: 16, round: 14, flat: 0.55 }), skin(), { shadow: false }));
  const tail = new THREE.Group();
  tail.position.x = -0.18;
  tail.userData.dynamic = true;
  tail.add(mesh(new THREE.ConeGeometry(0.1, 0.16, 8), mat(fin), { x: -0.06, rz: -Math.PI / 2, s: [1, 1, 0.25], shadow: false }));
  for (const side of [-1, 1]) g.add(mesh(ball(0.02, 8), mat('#1b2433', { roughness: 0.3 }), { x: 0.15, y: 0.025, z: side * 0.052, shadow: false }));
  g.add(mesh(ball(0.05, 8), mat(fin), { y: 0.12, s: [1.5, 0.6, 0.3], shadow: false }), tail);
  g.userData.parts = { tail };
  mergeModel(g);
  return g;
}

/** A little boat with a cabin. Its window is its own, so it can light up at night. The water line is at y = 0. */
export function makeLittleBoat(color = '#ef4444') {
  const g = new THREE.Group();
  const hull = new THREE.Shape();
  hull.moveTo(-0.5, 0.16);
  hull.quadraticCurveTo(-0.47, -0.17, -0.3, -0.17);
  hull.lineTo(0.28, -0.17);
  hull.quadraticCurveTo(0.5, -0.12, 0.64, 0.22);
  hull.quadraticCurveTo(0.1, 0.13, -0.5, 0.16);
  const geo = new THREE.ExtrudeGeometry(hull, { depth: 0.26, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.06, bevelSegments: 3, curveSegments: 10 });
  geo.translate(0, 0, -0.13);
  const cream = mat('#fff8ea', { roughness: 0.5 });
  g.add(mesh(geo, mat(color, { roughness: 0.5 }), { shadow: false }));
  g.add(mesh(new THREE.BoxGeometry(0.4, 0.27, 0.24), cream, { x: -0.1, y: 0.28, shadow: false }));
  g.add(mesh(new THREE.BoxGeometry(0.48, 0.05, 0.3), mat('#27466f', { roughness: 0.5 }), { x: -0.1, y: 0.435, shadow: false }));
  g.add(mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.17, 10), mat('#f59e0b'), { x: -0.2, y: 0.53, shadow: false }));
  const pane = new THREE.MeshBasicMaterial({ color: '#8edbff' });
  g.userData.pane = pane;
  for (const side of [-1, 1]) for (const x of [-0.19, 0]) {
    const w = mesh(new THREE.CircleGeometry(0.062, 18), pane, { x, y: 0.29, z: side * 0.123, ry: side < 0 ? Math.PI : 0, shadow: false });
    g.add(w);
  }
  mergeModel(g);
  return g;
}

/** A channel buoy: a round float, a slim tower and a lamp. Its water line is at y = 0. */
export function makeChannelBuoy(color = '#e5383b') {
  const g = new THREE.Group();
  const paint = mat(color, { roughness: 0.5 }), white = mat('#fff8ea', { roughness: 0.5 }), iron = mat('#475569', { roughness: 0.6 });
  g.add(mesh(new THREE.CylinderGeometry(0.5, 0.42, 0.34, 28), paint, { y: 0.06, shadow: false }));
  g.add(mesh(new THREE.TorusGeometry(0.49, 0.045, 10, 32), white, { y: 0.2, rx: Math.PI / 2, shadow: false }));
  g.add(mesh(new THREE.CylinderGeometry(0.13, 0.36, 0.78, 24), paint, { y: 0.62, shadow: false }));
  g.add(mesh(new THREE.CylinderGeometry(0.215, 0.275, 0.2, 24), white, { y: 0.62, s: [1.02, 1, 1.02], shadow: false }));
  g.add(mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.045, 20), iron, { y: 1.03, shadow: false }));
  const glass = mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.2, 18), new THREE.MeshStandardMaterial({ color: '#fff4c0', emissive: '#ffd84a', emissiveIntensity: 0.9, roughness: 0.4 }), { y: 1.15, shadow: false });
  g.add(glass, mesh(new THREE.ConeGeometry(0.15, 0.13, 20), iron, { y: 1.31, shadow: false }));
  g.userData.lamp = glass.material;
  mergeModel(g);
  return g;
}

/** The lighthouse on its rock. */
export function makeTower(r) {
  const g = new THREE.Group();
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

/** A bush of coral with its open mouths at the tips. */
export function makeCoral() {
  const g = new THREE.Group(), red = mat('#f0646c', { roughness: 0.7 }), tip = mat('#ffc2cb', { roughness: 0.6 });
  for (const [ax, ay, bx, by, r] of [[0, -0.9, 0, 0.5, 0.17], [0, -0.55, -0.62, 0.35, 0.13], [0, -0.55, 0.62, 0.42, 0.13], [-0.36, -0.08, -0.32, 0.72, 0.1], [0.36, -0.02, 0.3, 0.8, 0.1], [-0.5, 0.18, -0.95, 0.4, 0.09], [0.5, 0.22, 0.95, 0.36, 0.09]]) {
    g.add(rod([ax, ay, 0], [bx, by, 0], r, red, 12), mesh(ball(r * 1.25, 12), tip, { x: bx, y: by, shadow: false }));
  }
  g.add(mesh(ball(0.3, 16), red, { y: -0.92, s: [1.5, 0.45, 1], shadow: false }));
  mergeModel(g);
  return g;
}
