// The third and fourth fact of the island's living things, each on its little stage (island-facts.js has the first two).
import * as THREE from 'three';
import { mat, makeKitten } from '../models.js';
import { makeGirl } from '../characters.js';
import { TAU, mix, smooth, bump, V, moving, flat, at, grade, disc, stage, glow } from './fact-stage.js';
import { GRASS, NEST, branch, drops, grey, makeApple, meadow, part, pop, sunny, treetop } from './island-art.js';
import { ball, rod } from './sea-life.js';
import { makeBigButterfly, makeFlower, makeNest, makeNestling, makeSongbird } from './island-life.js';
import { makeCloud, makeTree } from './nature.js';
import { makeBoat } from './props.js';

const own = (material) => { material.userData.own = true; return material; }; // (its colour changes)
/** A rod of any length between two points that move (its cylinder is 1 long). */
const span = (o, a, b) => { const d = b.clone().sub(a); o.position.copy(a).add(b).multiplyScalar(0.5); o.scale.set(1, d.length(), 0.6); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); };
const tint = (material, from, to, k) => material.color.set(from).lerp(new THREE.Color(to), k);

// ---------- the windmill ----------
/** Flour becomes dough, the dough goes into the hot oven, and a brown loaf comes out. */
export const BREAD = { dough: [0.5, 1.6], into: [2, 3], bakes: [3.2, 6], out: [6.3, 7.3], loop: 10 };
export function flourToBread() {
  const TOP = -0.42, OVEN = 0.68, g = stage({ sand: TOP, ground: '#c58f58', draw: (c, { x, y }) => {
    c.fillStyle = grade(c, y, -y, ['#fff1d6', '#f7d9ae']); c.fillRect(-x, -y, 2 * x, 2 * y);
    disc(c, '#c96f4a', OVEN, TOP, 0.8, 1.16); // a brick oven with an arched mouth
    c.strokeStyle = 'rgba(255,235,215,0.5)'; c.lineWidth = 0.016;
    for (let i = 1; i < 6; i++) { c.beginPath(); c.ellipse(OVEN, TOP, 0.8 - 0.02 * i, 1.16 - i * 0.2, 0, 0, Math.PI); c.stroke(); }
    c.fillStyle = '#8f4a30'; c.beginPath(); c.ellipse(OVEN, TOP, 0.54, 0.74, 0, 0, TAU); c.fill();
    c.fillStyle = grade(c, TOP + 0.66, TOP, ['#2a120c', '#7a2c12']); c.beginPath(); c.ellipse(OVEN, TOP, 0.46, 0.66, 0, 0, TAU); c.fill();
  } }), { box } = g.userData;
  const sack = part(new THREE.LatheGeometry([[0, 0], [0.26, 0], [0.31, 0.12], [0.28, 0.36], [0.31, 0.43], [0.28, 0.44], [0.25, 0.36]].map(([x, y]) => new THREE.Vector2(x, y)), 28), mat('#d9b98a', { roughness: 1, side: THREE.DoubleSide }), { x: -1.08, y: TOP, z: 0.24, s: [1, 1, 0.7] });
  box.add(sack, part(ball(0.25, 18), mat('#fffdf6', { roughness: 1 }), { x: -1.08, y: TOP + 0.4, z: 0.24, s: [1, 0.5, 0.7] }));
  const crust = own(mat('#fff0d0', { roughness: 0.8 }).clone()), loaf = moving(new THREE.Group()), cuts = own(mat('#fff6e0').clone());
  loaf.add(part(ball(0.27, 22), crust, { s: [1.3, 0.8, 0.6] }));
  for (const x of [-0.16, 0, 0.16]) loaf.add(part(ball(0.03, 10), cuts, { x: x - 0.02, y: 0.13 - Math.abs(x) * 0.15, z: 0.13, s: [1, 2.6, 0.8], rz: -0.7 }));
  const dust = Array.from({ length: 8 }, () => { const o = moving(part(ball(0.026, 8), flat('#ffffff'))); box.add(o); return o; });
  const steam = [0, 1, 2].map((i) => { const s = moving(part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([0, 1, 2, 3].map((n) => V((n % 2 ? 1 : -1) * 0.03, n * 0.09, 0))), 16, 0.012, 6), flat('#ffffff', { transparent: true, opacity: 0, depthWrite: false }))); s.renderOrder = 3; box.add(s); return { s, i }; });
  const fire = glow('#ff8a2a', 0.95, 0.5);
  at(fire, OVEN, TOP + 0.22, 0.05);
  box.add(loaf, fire);
  Object.assign(g.userData, { loaf, crust, oven: OVEN, lasts: 8.5 });
  const HOME = -0.4;
  return g.userData.begin((t) => {
    const now = t % BREAD.loop, { dough, into, bakes, out } = BREAD, seen = smooth(now, ...dough) * (1 - smooth(now, 9.6, 10));
    const inside = smooth(now, ...into) - smooth(now, ...out), baked = smooth(now, ...bakes);
    pop(loaf, seen);
    loaf.scale.multiply(V(1, mix(0.72, 1.12, baked), 1));
    at(loaf, mix(HOME, OVEN, inside), TOP + 0.16 * seen + 0.05 * baked + Math.sin(inside * Math.PI) * 0.08, mix(0.3, 0.12, inside));
    tint(crust, '#fff0d0', '#8a4b20', baked); tint(cuts, '#fff6e0', '#e0b377', baked);
    fire.material.opacity = 0.4 + 0.14 * Math.sin(t * 9) * Math.sin(t * 5.3) + 0.2 * bump(now, 3, 4, 6.2);
    dust.forEach((o, i) => { const k = (now - 0.15 - i * 0.12) / 0.8; o.visible = k > 0 && k < 1; at(o, mix(-0.98, HOME + (i % 3 - 1) * 0.1, k), TOP + 0.5 + Math.sin(k * Math.PI) * 0.2 - k * 0.36, 0.34); });
    steam.forEach(({ s, i }) => { const k = (t * 0.5 + i / 3) % 1; at(s, HOME + (i - 1) * 0.16, TOP + 0.42 + k * 0.2, 0.32); s.material.opacity = 0.85 * bump(k, 0, 0.3, 1) * smooth(now, 7.2, 7.6) * (1 - smooth(now, 9.3, 9.7)); });
  });
}

/** The wind turns the tall white windmill, sparks run along the wire, and the lamp in the house lights up. */
export const POWER = { wind: 0.8, wire: [1.8, 3], light: 3, loop: 10 };
export function windToLight() {
  const FLOOR = -0.6, MILL = -0.82, HOUSE = 0.92, POLE = 0.12, g = stage({ sand: FLOOR, ground: '#4f8a57', draw: (c, { x, y }) => {
    c.fillStyle = grade(c, y, -0.5, ['#3c4a8c', '#8a6fae', '#f3a98b']); c.fillRect(-x, -y, 2 * x, 2 * y);
    disc(c, '#5d8f74', -0.95, -0.78, 1.2, 0.48); disc(c, '#55866c', 0.9, -0.82, 1.3, 0.5);
  } }), { box } = g.userData;
  const white = mat('#f8fafc', { roughness: 0.5 }), wood = mat('#6b4a33', { roughness: 0.9 }), HUB = 0.34;
  box.add(part(new THREE.CylinderGeometry(0.026, 0.05, HUB - FLOOR, 16), white, { x: MILL, y: (HUB + FLOOR) / 2, z: 0.14 }));
  const blades = moving(new THREE.Group());
  blades.add(part(ball(0.055, 14), white));
  for (let i = 0; i < 3; i++) { const arm = new THREE.Group(); arm.rotation.z = (i / 3) * TAU; arm.add(part(ball(0.25, 16), white, { y: 0.27, x: 0.01, s: [0.13, 1.05, 0.06] })); blades.add(arm); }
  at(blades, MILL, HUB, 0.22);
  box.add(blades);
  const ends = [[MILL, FLOOR + 0.42], [POLE, 0.02], [HOUSE - 0.32, 0.02]], wires = [0, 1].map((i) => {
    const [a, b] = [ends[i], ends[i + 1]];
    return new THREE.QuadraticBezierCurve3(V(a[0], a[1], 0.2), V((a[0] + b[0]) / 2, Math.min(a[1], b[1]) - 0.1, 0.2), V(b[0], b[1], 0.2));
  });
  for (const w of wires) box.add(part(new THREE.TubeGeometry(w, 24, 0.009, 6), mat('#2b2d42')));
  box.add(rod([POLE, FLOOR, 0.2], [POLE, 0.1, 0.2], 0.026, wood, 10), rod([POLE - 0.12, 0.03, 0.2], [POLE + 0.12, 0.03, 0.2], 0.018, wood, 8));
  const roof = new THREE.Shape([[-0.43, 0], [0.43, 0], [0, 0.34]].map(([x, y]) => new THREE.Vector2(x, y)));
  box.add(part(new THREE.BoxGeometry(0.7, 0.56, 0.24), mat('#f4d9a6', { roughness: 0.9 }), { x: HOUSE, y: FLOOR + 0.28, z: 0.18 }), part(new THREE.ExtrudeGeometry(roof, { depth: 0.28, bevelEnabled: false }), mat('#c2413a', { roughness: 0.8 }), { x: HOUSE, y: FLOOR + 0.55, z: 0.05 }), part(new THREE.BoxGeometry(0.16, 0.3, 0.02), mat('#7a4a2c'), { x: HOUSE + 0.2, y: FLOOR + 0.15, z: 0.31 }));
  const pane = own(flat('#3b4470')), light = glow('#ffd667', 0.75, 0);
  box.add(moving(part(new THREE.BoxGeometry(0.24, 0.22, 0.02), pane, { x: HOUSE - 0.13, y: FLOOR + 0.32, z: 0.31 })), rod([HOUSE - 0.13, FLOOR + 0.21, 0.325], [HOUSE - 0.13, FLOOR + 0.43, 0.325], 0.008, white, 6), rod([HOUSE - 0.25, FLOOR + 0.32, 0.325], [HOUSE - 0.01, FLOOR + 0.32, 0.325], 0.008, white, 6), at(light, HOUSE - 0.13, FLOOR + 0.32, 0.36));
  const sparks = Array.from({ length: 6 }, () => { const o = moving(part(ball(0.028, 10), flat('#ffe45c'))); box.add(o); return o; });
  const p = V(), air = [0, 1, 2, 3].map((i) => { const l = moving(part(new THREE.BoxGeometry(0.34, 0.012, 0.01), flat('#ffffff', { transparent: true, opacity: 0, depthWrite: false }))); l.renderOrder = 3; box.add(l); return { l, i }; });
  Object.assign(g.userData, { blades, pane, light, lasts: 7.5 });
  return g.userData.begin((t) => {
    const now = t % POWER.loop, whole = Math.floor(t / POWER.loop), end = 1 - smooth(now, 9.4, 10), turns = smooth(now, POWER.wind, POWER.wind + 1.4);
    const ran = Math.max(0, now - POWER.wind); // (it starts slowly, then goes evenly)
    blades.rotation.z = -(ran < 1.4 ? ran * ran / 2.8 : ran - 0.7) * 2.7 - whole;
    air.forEach(({ l, i }) => { const k = (t * 0.6 + i / 4) % 1; at(l, mix(-1.35, 0.1, k), 0.62 - i * 0.2, 0.4); l.material.opacity = 0.75 * bump(k, 0, 0.3, 1) * turns * end; });
    sparks.forEach((o, i) => {
      const k = ((t * 0.42 + i / 6) % 1) * 2, on = now > POWER.wire[0] + (k / 2) * (POWER.wire[1] - POWER.wire[0]) && now < 9.5;
      o.visible = turns > 0.5 && on;
      wires[k < 1 ? 0 : 1].getPoint(k % 1, p); at(o, p.x, p.y, 0.24);
    });
    const lit = smooth(now, POWER.light, POWER.light + 0.35) * end;
    tint(pane, '#3b4470', '#ffe382', lit); light.material.opacity = 0.75 * lit;
  });
}

// ---------- the butterfly ----------
/** Seen from above, with its wings spread: they light up one after another, and four dots count them. */
export const WINGS = { first: 1, each: 0.95, loop: 8 };
export function fourWings() {
  const g = stage({ draw: (c, { x, y }) => {
    c.fillStyle = grade(c, y, -y, ['#c9f2cf', '#8fd694']); c.fillRect(-x, -y, 2 * x, 2 * y);
    for (const [a, b, r] of [[-1.25, 0.55, 0.42], [1.2, -0.35, 0.5], [1.0, 0.8, 0.3], [-1.1, -0.65, 0.4]]) disc(c, 'rgba(255,255,255,0.2)', a, b, r);
  } }), { box } = g.userData;
  const fly = moving(makeBigButterfly()), lies = moving(new THREE.Group()), SIZE = 1.18, Y = 0.1;
  lies.add(fly); fly.rotation.x = Math.PI / 2; // (its back towards her)
  lies.rotation.z = Math.PI / 2; // (its head up)
  lies.scale.set(SIZE, SIZE, 0.4);
  at(lies, 0, Y, 0.2);
  box.add(lies);
  const spots = [[-0.35, 0.31], [0.35, 0.31], [0.22, -0.27], [-0.22, -0.27]].map(([x, y]) => { const s = glow('#fff6b0', 0.62, 0); at(s, x * SIZE, Y + y * SIZE, 0.42); box.add(s); return s; });
  const dots = spots.map((_, i) => {
    const x = (i - 1.5) * 0.26, y = -0.72, full = moving(part(new THREE.CircleGeometry(0.08, 24), flat('#ff9f1c'), { x, y, z: 0.4 }));
    box.add(part(new THREE.CircleGeometry(0.1, 24), flat('#ffffff'), { x, y, z: 0.38 }), full);
    return full;
  });
  Object.assign(g.userData, { spots, dots, lasts: 6.5 });
  return g.userData.begin((t) => {
    const now = t % WINGS.loop, end = 1 - smooth(now, WINGS.loop - 0.5, WINGS.loop - 0.1);
    fly.userData.pose({ wings: 0.93 + 0.06 * Math.sin(t * 2) });
    spots.forEach((s, i) => { const from = WINGS.first + i * WINGS.each; s.material.opacity = (bump(now, from, from + 0.25, from + WINGS.each) * 0.95 + 0.4 * bump(now, WINGS.first + 4 * WINGS.each, WINGS.first + 4 * WINGS.each + 0.3, WINGS.loop - 0.3)); });
    dots.forEach((d, i) => { const from = WINGS.first + i * WINGS.each; pop(d, smooth(now, from, from + 0.25) * end); });
  });
}

/** It lands on half an orange. Its feet touch the juice, and only then its tongue comes down to drink. */
export const TASTE = { lands: 1.6, feet: [1.9, 4], sips: 4.2, loop: 9 };
export function tastesWithItsFeet() {
  const FLOOR = -0.72, TOP = -0.3, g = stage({ sand: FLOOR, ground: '#e8c48f', draw: (c) => { sunny(c); meadow(c, -0.35); } }), { box } = g.userData;
  const fruit = new THREE.Group(), pulp = mat('#ffb43a', { roughness: 0.5 }), rind = mat('#f07d12', { roughness: 0.7 }), pith = mat('#fff3d6', { roughness: 0.8 });
  fruit.add(part(new THREE.SphereGeometry(0.72, 36, 14, 0, TAU, Math.PI / 2, Math.PI / 2), rind, { s: [1, 0.62, 1] }), part(new THREE.CylinderGeometry(0.72, 0.72, 0.03, 40), rind), part(new THREE.CylinderGeometry(0.67, 0.67, 0.03, 40), pith, { y: 0.008 }), part(new THREE.CylinderGeometry(0.61, 0.61, 0.03, 40), pulp, { y: 0.014 }));
  for (let i = 0; i < 5; i++) fruit.add(part(new THREE.BoxGeometry(1.2, 0.012, 0.03), pith, { y: 0.028, ry: (i / 5) * Math.PI }));
  at(fruit, 0, TOP, 0.24); fruit.rotation.x = 0.42; fruit.scale.z = 0.3;
  const fly = moving(makeBigButterfly()), legs = moving(new THREE.Group()), dark = mat('#3b2a1a', { roughness: 0.7 }), FEET = [-0.13, 0.03, 0.19];
  for (const x of FEET) for (const side of [-1, 1]) legs.add(rod([x * 0.7, 0, side * 0.03], [x - 0.03, -0.1, side * 0.09], 0.011, dark, 6), rod([x - 0.03, -0.1, side * 0.09], [x + 0.02, -0.24, side * 0.11], 0.01, dark, 6), part(ball(0.017, 8), dark, { x: x + 0.02, y: -0.24, z: side * 0.11 }));
  fly.add(legs);
  fly.scale.set(1.05, 1.05, 0.5);
  const rings = Array.from({ length: 6 }, (_, i) => { const r = moving(part(new THREE.RingGeometry(0.7, 1, 28), flat('#ffffff', { transparent: true, depthWrite: false }))); r.renderOrder = 3; box.add(r); return { r, i }; });
  box.add(fruit, fly);
  const REST = V(-0.1, TOP + 0.29, 0.26);
  Object.assign(g.userData, { fly, rings, lasts: 7 });
  return g.userData.begin((t) => {
    const now = t % TASTE.loop, comes = smooth(now, 0, TASTE.lands), goes = smooth(now, 7.8, 8.9), flies = comes < 1 || goes > 0;
    const tap = !flies && now > TASTE.feet[0] && now < TASTE.feet[1] ? Math.abs(Math.sin((now - TASTE.feet[0]) * 5)) : 0;
    fly.position.set(mix(-1.05, REST.x, comes) + goes * 0.95, mix(0.42, REST.y, comes) + goes * 0.5 + tap * 0.018 + (flies ? Math.sin(t * 9) * 0.02 : 0), REST.z);
    fly.scale.set(1.05 * smooth(now, 0, 0.2) * (1 - smooth(now, 8.7, 9)) + 0.001, 1.05, 0.5);
    fly.userData.pose({ wings: flies ? 0.42 + 0.4 * Math.sin(t * 26) : 0.12 + 0.1 * Math.sin(t * 2), sip: smooth(now, TASTE.sips, TASTE.sips + 0.5) * (1 - smooth(now, 7.2, 7.7)) });
    rings.forEach(({ r, i }) => {
      const k = ((now - TASTE.feet[0]) * 0.9 + i / 6) % 1, on = now > TASTE.feet[0] && now < TASTE.feet[1];
      r.visible = on && now - TASTE.feet[0] > (i / 6) * 0.3;
      at(r, REST.x + (FEET[i % 3] + 0.02) * 1.05, TOP + 0.035, 0.44); r.scale.set(0.02 + 0.13 * k, 0.012 + 0.055 * k, 1); r.material.opacity = 1 - k;
    });
  });
}

// ---------- the bird ----------
/** It flies in with a worm and puts it into an open beak; then the next one, until all three have eaten. */
export const FEED = { trip: 2.6, gives: 0.52, loop: 3 * 2.6 + 1.6 };
export function feedsTheChicks() {
  const g = stage({ draw: treetop }), { box } = g.userData;
  branch(box);
  const nest = makeNest(), bird = moving(makeSongbird()), TOP = NEST[1] + 0.4;
  at(nest, NEST[0], NEST[1], 0.24, 1.35); nest.scale.z = 0.5;
  const chicks = [-0.24, 0.02, 0.28].map((dx, i) => { const chick = moving(makeNestling()); if (i === 2) chick.rotation.y = Math.PI; at(chick, NEST[0] + dx, TOP + 0.03, 0.27, 1.05); box.add(chick); return chick; });
  const worm = moving(part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-0.02, -0.17), V(0.03, -0.08), V(-0.01, 0.0), V(0.03, 0.03), V(0.06, -0.05), V(0.03, -0.13)]), 24, 0.024, 8), mat('#8fcf3a', { roughness: 0.6 })));
  worm.position.set(0.25, -0.01, 0); worm.rotation.y = Math.PI / 2.6;
  bird.userData.parts.head.add(worm);
  box.add(nest, bird);
  Object.assign(g.userData, { chicks, worm, bird, lasts: 8.5 });
  return g.userData.begin((t) => {
    const now = t % FEED.loop, trip = Math.min(2, Math.floor(now / FEED.trip)), k = Math.min(1, (now - trip * FEED.trip) / FEED.trip), side = trip === 2 ? -1 : 1; // (to the last one from the right)
    const comes = smooth(k, 0, 0.34), goes = smooth(k, 0.72, 1), flying = k < 0.34 || goes > 0, X = NEST[0] + [-0.24, 0.02, 0.28][trip] - side * 0.4;
    bird.position.set(X - side * (1 - comes) * 1.0 - side * goes * 1.0, -0.02 + (1 - comes) * 0.55 + goes * 0.55, 0.14);
    if (side < 0) bird.position.x = Math.min(bird.position.x, 1.1);
    bird.rotation.y = (side < 0) !== (goes > 0) ? Math.PI : 0;
    bird.userData.pose({ fly: flying ? Math.sin(t * 20) * 0.8 : null, nod: bump(k, 0.38, 0.5, 0.68) * 0.75 });
    bird.scale.setScalar(0.72 * smooth(k, 0, 0.06) * (1 - smooth(k, 0.95, 1)) + 0.001);
    worm.visible = k < FEED.gives;
    chicks.forEach((c, i) => {
      const fed = now > (i + FEED.gives) * FEED.trip, asks = fed ? 0 : 1;
      c.userData.beak.scale.y = fed ? 0.3 + 0.12 * Math.max(0, Math.sin(t * 7)) * (now < (i + 1.2) * FEED.trip ? 1 : 0) : 0.8 + 0.35 * Math.abs(Math.sin(t * 6 + i));
      c.position.y = TOP + 0.01 + asks * (0.03 + Math.max(0, Math.sin(t * 6 + i * 2)) * 0.03);
    });
  });
}

/** Birds in a V fly from the yellow trees, over the sea, to the sun and a palm. */
export function flyToWarmLands() {
  const SEA = -0.55, g = stage({ draw: (c, { x, y }) => {
    const sky = c.createLinearGradient(-x, 0, x, 0);
    sky.addColorStop(0, '#b9c4d3'); sky.addColorStop(0.45, '#c6e2ee'); sky.addColorStop(1, '#8fdcf7');
    c.fillStyle = sky; c.fillRect(-x, -y, 2 * x, 2 * y);
    disc(c, 'rgba(255,240,150,0.5)', 1.12, 0.62, 0.3); disc(c, '#ffe15c', 1.12, 0.62, 0.2);
    c.fillStyle = '#3aa7d6'; c.fillRect(-x, -y, 2 * x, y + SEA);
    disc(c, '#a8894a', -1.25, -0.95, 0.85, 0.5); disc(c, '#f6dfa0', 1.25, -0.98, 0.85, 0.46);
  } }), { box } = g.userData;
  const bark = mat('#7a5236', { roughness: 0.95 }), palm = mat('#2f9e4f', { roughness: 0.8, side: THREE.DoubleSide });
  for (const [x, y, r, color] of [[-1.3, -0.12, 0.23, '#e2a02f'], [-0.86, -0.2, 0.19, '#d2662c']]) box.add(rod([x, -0.62, 0.14], [x, y, 0.14], 0.03, bark, 8), ...[[0, 0, 1], [-0.12, -0.08, 0.7], [0.13, -0.07, 0.72]].map(([dx, dy, s]) => part(ball(r, 16), mat(color, { roughness: 0.9 }), { x: x + dx, y: y + dy, z: 0.16, s: [s, s, s * 0.4] })));
  box.add(part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(1.2, -0.68, 0.16), V(1.16, -0.4, 0.16), V(1.22, -0.12, 0.16)]), 16, 0.035, 8), bark));
  for (const [a, l] of [[0.25, 0.34], [1.0, 0.3], [2.1, 0.3], [2.85, 0.36], [-0.35, 0.3], [3.5, 0.32]]) box.add(part(ball(l / 2, 12), palm, { x: 1.22 + Math.cos(a) * l * 0.48, y: -0.1 + Math.sin(a) * l * 0.4, z: 0.2, s: [1, 0.24, 0.2], rz: a }));
  const flock = moving(new THREE.Group()), dark = mat('#4a4f63', { roughness: 0.8 }), wingGeo = new THREE.ShapeGeometry(new THREE.Shape([[0, 0.035], [0.17, 0.012], [0.15, -0.012], [0, -0.035]].map(([x, y]) => new THREE.Vector2(x, y))));
  const birds = [[0, 0], [-0.19, 0.12], [-0.19, -0.12], [-0.38, 0.24], [-0.38, -0.24]].map(([x, y], i) => {
    const b = moving(new THREE.Group()), wings = [1, -1].map((s) => { const w = moving(part(wingGeo, mat('#5b6178', { side: THREE.DoubleSide }), { rz: s * 1.9 })); b.add(w); return w; });
    b.add(part(ball(0.036, 12), dark, { s: [2, 0.8, 0.8] }), part(ball(0.02, 10), dark, { x: 0.075, y: 0.008, s: [1.4, 1, 1] }));
    at(b, x, y, 0); flock.add(b);
    return { b, wings, i };
  });
  const leaves = Array.from({ length: 6 }, (_, i) => { const l = moving(part(ball(0.03, 8), mat(i % 2 ? '#e2a02f' : '#d2662c'), { s: [1.3, 0.6, 0.3] })); box.add(l); return l; });
  box.add(flock);
  Object.assign(g.userData, { flock, birds, lasts: 8 });
  return g.userData.begin((t) => {
    const k = (t % 9) / 9, go = smooth(k, 0.02, 0.95);
    at(flock, mix(-1.02, 1.12, k), 0.12 + Math.sin(go * Math.PI) * 0.22 + Math.sin(t * 1.5) * 0.02, 0.32);
    flock.scale.setScalar(smooth(k, 0, 0.05) * (1 - smooth(k, 0.94, 1)) + 0.001);
    birds.forEach(({ wings, i }) => wings.forEach((w, n) => { w.scale.x = 0.55 + 0.45 * Math.abs(Math.sin(t * 5 + i * 0.7)); w.rotation.z = (n ? -1 : 1) * (1.9 + 0.35 * Math.sin(t * 5 + i * 0.7)); }));
    leaves.forEach((l, i) => { const f = (t * 0.22 + i / 6) % 1; at(l, -1.35 + ((i * 0.7549) % 1) * 0.62 + Math.sin(t * 2 + i) * 0.05, mix(-0.12, -0.66, f), 0.26); l.rotation.z = t * 2 + i; });
  });
}

// ---------- the cloud ----------
/** A magnifying glass slides over the cloud: inside it, the cloud is droplets. */
export const LENS = { over: [0.8, 2.4], away: [8, 9.4], loop: 10 };
export function fullOfDroplets() {
  const g = stage({ draw: (c) => { sunny(c); disc(c, 'rgba(255,255,255,0.35)', -1.2, -0.7, 0.5, 0.12); disc(c, 'rgba(255,255,255,0.35)', 0.9, -0.62, 0.45, 0.1); } }), { box } = g.userData;
  const cloud = moving(makeCloud({ scale: 0.54, seed: 13 })), glass = moving(new THREE.Group()), R = 0.46;
  grey(cloud); cloud.scale.z = 0.12;
  const rim = mat('#7a4a2c', { roughness: 0.5 });
  glass.add(part(new THREE.CircleGeometry(R, 48), flat('#bfe3fa')), part(new THREE.TorusGeometry(R, 0.04, 12, 48), rim), rod([R * 0.74, -R * 0.74, 0], [R * 1.42, -R * 1.42, 0], 0.05, rim, 12));
  const water = mat('#4fb2ec', { roughness: 0.25 }), shine = flat('#ffffff');
  const all = Array.from({ length: 19 }, (_, i) => {
    const a = i * 2.39996, r = Math.sqrt((i + 0.5) / 19) * (R - 0.1), s = 0.036 + (i % 3) * 0.012, d = moving(new THREE.Group());
    d.add(part(ball(s, 14), water, { s: [1, 1, 0.5] }), part(ball(s * 0.28, 8), shine, { x: -s * 0.35, y: s * 0.4, z: s * 0.5 }));
    glass.add(d);
    return { d, x: Math.cos(a) * r, y: Math.sin(a) * r, i };
  });
  box.add(cloud, glass);
  Object.assign(g.userData, { glass, drops: all, radius: R, lasts: 7.5 });
  return g.userData.begin((t) => {
    const now = t % LENS.loop, over = smooth(now, ...LENS.over) * (1 - smooth(now, ...LENS.away));
    at(cloud, Math.sin(t * 0.5) * 0.04 - 0.15, 0.12, 0.14);
    at(glass, mix(0.6, -0.1, over), mix(-0.3, 0.06, over), 0.36);
    all.forEach(({ d, x, y, i }) => { pop(d, over); at(d, x + Math.sin(t * 1.3 + i * 2) * 0.02, y + Math.cos(t * 1.1 + i) * 0.02, 0.03); });
  });
}

/** It rains in front of her, the sun comes out behind her, and there is the rainbow. */
export const RAINBOW = { rain: 0.6, sun: [2, 3], arc: [3, 4.6], loop: 11 };
export function sunAndRain() {
  const FLOOR = -0.62, g = stage({ sand: FLOOR, ground: GRASS, draw: (c, { x, y }) => {
    c.fillStyle = grade(c, y, -y, ['#9cb8d2', '#dbe9f3']); c.fillRect(-x, -y, 2 * x, 2 * y);
    meadow(c, -0.42);
  } }), { box } = g.userData;
  const sun = moving(new THREE.Group()), rays = glow('#ffe88a', 0.95, 0);
  sun.add(part(new THREE.CircleGeometry(0.19, 36), flat('#ffe15c'))); at(sun, -1.18, 0.56, 0.03); at(rays, -1.18, 0.56, 0.08);
  const colors = ['#e8413c', '#f58a2a', '#fbdc3c', '#4fbf5b', '#3f8fe0', '#7a57c8'], W = 0.055, arcs = colors.map((color, i) => part(new THREE.RingGeometry(1.0 - (i + 1) * W, 1.0 - i * W, 60, 1, 0, Math.PI), flat(color, { transparent: true, opacity: 0, depthWrite: false }), { x: 0.5, y: FLOOR - 0.08, z: 0.04 + i * 0.001 }));
  arcs.forEach((a) => box.add(moving(a)));
  const cloud = moving(makeCloud({ scale: 0.32, seed: 13 })), tone = grey(cloud), girl = moving(makeGirl());
  tone.color.set('#a9b6c8'); tone.emissiveIntensity = 0.08;
  girl.scale.setScalar(0.32);
  box.add(sun, rays, cloud, girl);
  const rain = drops(box, 26, { from: 0.42, to: FLOOR + 0.02, x: [0.1, 1.3], size: 0.017 });
  Object.assign(g.userData, { arcs, sun, lasts: 8 });
  return g.userData.begin((t) => {
    const now = t % RAINBOW.loop, end = 1 - smooth(now, 10, 10.8), out = smooth(now, ...RAINBOW.sun) * end;
    at(cloud, 0.74 + Math.sin(t * 0.6) * 0.03, 0.6, 0.2); cloud.scale.set(0.34, 0.3, 0.12);
    rain(t, smooth(now, RAINBOW.rain, RAINBOW.rain + 0.8) * end);
    pop(sun, out); rays.material.opacity = 0.8 * out;
    arcs.forEach((a, i) => { a.material.opacity = 0.82 * smooth(now, RAINBOW.arc[0] + i * 0.12, RAINBOW.arc[1] + i * 0.12) * end; });
    at(girl, -0.82, FLOOR + 0.01, 0.24); girl.rotation.y = mix(0.4, 1.0, smooth(now, 2.6, 3.4) * end); girl.userData.idle(t);
  });
}

// ---------- the lighthouse ----------
/** Long ago: a stone tower with a fire on top, and a sailing boat that comes home by its light. */
export function fireOnTheTower() {
  const SEA = -0.42, X = -0.72, TOP = 0.2, g = stage({ night: true, level: SEA }), { box } = g.userData;
  const stone = ['#9a938a', '#857e76', '#a8a197'].map((c) => mat(c, { roughness: 1 }));
  box.add(part(ball(0.62, 22), stone[1], { x: X, y: -0.62, z: 0.2, s: [1, 0.5, 0.35] }));
  for (let row = 0; row < 7; row++) { // big stones, row on row, narrower towards the top
    const w = 0.56 - row * 0.026, n = 4, y = -0.36 + row * 0.082;
    for (let i = 0; i < n; i++) box.add(part(new THREE.BoxGeometry(w / n - 0.008, 0.074, 0.16), stone[(i + row * 2) % 3], { x: X - w / 2 + (w / n) * (i + 0.5) + (row % 2 ? 0.012 : -0.012), y, z: 0.22 }));
  }
  box.add(part(new THREE.BoxGeometry(0.52, 0.06, 0.2), stone[0], { x: X, y: TOP + 0.02, z: 0.22 }));
  const iron = mat('#3a3a46', { roughness: 0.7 }), wood = mat('#6b4423', { roughness: 0.95 });
  box.add(part(new THREE.CylinderGeometry(0.19, 0.12, 0.1, 12, 1, true), own(mat('#3a3a46', { roughness: 0.7, side: THREE.DoubleSide })), { x: X, y: TOP + 0.12, z: 0.22, s: [1, 1, 0.6] }), rod([X - 0.12, TOP + 0.13, 0.24], [X + 0.12, TOP + 0.2, 0.24], 0.024, wood, 8), rod([X - 0.12, TOP + 0.2, 0.22], [X + 0.12, TOP + 0.13, 0.22], 0.024, wood, 8), rod([X, TOP + 0.03, 0.22], [X, TOP + 0.08, 0.22], 0.03, iron, 8));
  const tongue = new THREE.LatheGeometry([[0, 0], [0.09, 0.05], [0.1, 0.12], [0.06, 0.24], [0, 0.4]].map(([x, y]) => new THREE.Vector2(x, y)), 16);
  const flames = [[0, '#ff7a1a', 1], [-0.075, '#ff9d2e', 0.72], [0.075, '#ff9d2e', 0.75], [0, '#ffe066', 0.58]].map(([dx, color, s], i) => { const f = moving(part(tongue, flat(color))); at(f, X + dx, TOP + 0.13, 0.26 + i * 0.02); box.add(f); return { f, s, i }; });
  const shine = glow('#ff9a3c', 1.2, 0.7); at(shine, X, TOP + 0.3, 0.4); box.add(shine);
  const sparks = Array.from({ length: 5 }, () => { const o = moving(part(ball(0.012, 6), flat('#ffc65c'))); box.add(o); return o; });
  const boat = moving(makeBoat('#7a4a2c')); boat.scale.set(-0.28, 0.28, 0.12); box.add(boat); // (it sails to the left, to the light)
  Object.assign(g.userData, { flames: flames.map(({ f }) => f), shine, boat, lasts: 7 });
  return g.userData.begin((t) => {
    const now = t % 12, burns = mix(0.35, 1, smooth(now, 0.3, 2)), seen = smooth(now, 0, 0.5) * (1 - smooth(now, 11.5, 12));
    flames.forEach(({ f, s, i }) => { f.scale.set(s * burns, s * burns * (0.95 + 0.16 * Math.sin(t * 11 + i * 2) + 0.08 * Math.sin(t * 17 + i)), s * 0.6); f.rotation.z = Math.sin(t * 5 + i * 1.7) * 0.07; });
    shine.material.opacity = burns * (0.62 + 0.08 * Math.sin(t * 9));
    sparks.forEach((o, i) => { const k = (t * 0.5 + i / 5) % 1; at(o, X + Math.sin(t * 2 + i * 3) * 0.08, TOP + 0.35 + k * 0.32, 0.3); o.visible = k < 0.85; });
    const x = mix(1.2, 0.18, smooth(now, 0.5, 11));
    at(boat, x, g.userData.water(x, t) + 0.05, 0.26); boat.rotation.z = Math.sin(t * 1.5) * 0.04;
    boat.scale.set(-0.28 * seen - 0.001, 0.28 * seen + 0.001, 0.12);
  });
}

// ---------- the apple tree ----------
function makeBee() {
  const g = new THREE.Group(), gold = mat('#ffc933', { roughness: 0.7 }), dark = mat('#3b2a1a', { roughness: 0.7 }), body = part(ball(0.12, 20), gold, { s: [1.35, 1, 1] });
  g.add(body, part(ball(0.08, 16), dark, { x: 0.17, y: 0.01 }), part(ball(0.02, 8), flat('#ffffff'), { x: 0.205, y: 0.035, z: 0.055 }));
  for (const [x, r] of [[-0.09, 0.096], [-0.015, 0.119], [0.06, 0.111]]) g.add(part(new THREE.CylinderGeometry(r, r, 0.032, 20), dark, { x, rz: Math.PI / 2, s: [1.02, 1, 1.02] }));
  for (const s of [-1, 1]) g.add(rod([0.2, 0.06, s * 0.03], [0.27, 0.14, s * 0.05], 0.007, dark, 5));
  const wings = [-1, 1].map((s) => { const w = moving(part(ball(0.1, 12), flat('#eef9ff', { transparent: true, opacity: 0.85 }), { x: -0.02, y: 0.17, z: s * 0.04, s: [0.62, 1.15, 0.12] })); w.renderOrder = 3; g.add(w); return w; });
  const dust = moving(new THREE.Group());
  for (let i = 0; i < 7; i++) dust.add(part(ball(0.022, 8), flat('#fff06a'), { x: -0.08 + (i % 4) * 0.05, y: -0.1 - (i % 2) * 0.025, z: 0.08 }));
  g.add(dust);
  g.userData.wings = wings; g.userData.dust = dust;
  return g;
}
/** The bee carries yellow dust from flower to flower. Where it has been, apples grow. */
export const BEE = { first: [1, 2.4], second: [3.4, 5], falls: [5.6, 6.6], grows: [6.2, 8.8], loop: 11.5 };
export function beesHelp() {
  const g = stage({ draw: (c) => { sunny(c); for (const [a, b, r] of [[-1.3, 0.85, 0.5], [-0.4, 1.0, 0.45], [0.55, 1.05, 0.4], [-1.55, -0.2, 0.35]]) disc(c, '#8fd08a', a, b, r); } }), { box } = g.userData;
  const wood = mat('#8a5a3a', { roughness: 0.9 }), leaf = mat('#4aa651', { roughness: 0.8 }), XS = [-0.62, 0.56], Y = -0.06;
  box.add(rod([-1.66, 0.62, 0.18], [1.1, 0.46, 0.2], 0.055, wood, 12));
  for (const x of XS) box.add(rod([x, 0.54, 0.2], [x, Y + 0.2, 0.22], 0.022, wood, 8));
  for (const [x, y, rz] of [[1.1, 0.62, 0.6], [0.95, 0.4, -0.4], [-0.05, 0.72, 0.9], [-0.1, 0.42, -0.5], [-1.1, 0.8, 1], [-1.05, 0.5, -0.5]]) box.add(part(ball(0.17, 14), leaf, { x, y, z: 0.14, s: [1.35, 0.55, 0.14], rz }));
  const petal = mat('#ffd9e6', { roughness: 0.6 }), heart = mat('#ffd23f');
  const buds = XS.map((x) => {
    const bloom = moving(new THREE.Group()), skin = own(mat('#8bc34a', { roughness: 0.35 }).clone()), apple = makeApple(skin);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + Math.PI / 2; bloom.add(part(ball(0.17, 14), petal, { x: Math.cos(a) * 0.21, y: Math.sin(a) * 0.21, s: [1.15, 0.85, 0.3], rz: a })); }
    bloom.add(part(ball(0.095, 12), heart, { z: 0.04, s: [1, 1, 0.5] }));
    box.add(bloom, apple);
    return { bloom, apple, skin, x };
  });
  const bee = moving(makeBee()), from = V(-1.3, -0.45, 0.4), spots = XS.map((x) => V(x - 0.06, Y + 0.1, 0.4)), off = V(1.25, -0.3, 0.4);
  box.add(bee);
  Object.assign(g.userData, { bee, buds, lasts: 9.5 });
  return g.userData.begin((t) => {
    const now = t % BEE.loop, end = 1 - smooth(now, 11, 11.5), { first, second, falls, grows } = BEE;
    const a = smooth(now, 0, first[0]), b = smooth(now, first[1], second[0]), c = smooth(now, second[1], 6.4), flying = !(now > first[0] && now < first[1]) && !(now > second[0] && now < second[1]);
    bee.position.copy(from).lerp(spots[0], a).lerp(spots[1], b).lerp(off, c);
    bee.position.y += Math.sin(b * Math.PI) * -0.22 + Math.sin(t * (flying ? 9 : 4)) * (flying ? 0.02 : 0.008);
    pop(bee, smooth(now, 0, 0.2) * (1 - smooth(now, 6.2, 6.6)), 1.2);
    bee.userData.wings.forEach((w, i) => { w.rotation.x = (i ? 1 : -1) * (0.35 + (flying ? 0.35 * Math.sin(t * 50) : 0)); });
    pop(bee.userData.dust, smooth(now, first[0] + 0.3, first[1]));
    buds.forEach(({ bloom, apple, skin, x }, i) => {
      const gone = smooth(now, falls[0] + i * 0.2, falls[1] + i * 0.2), k = smooth(now, grows[0] + i * 0.2, grows[1] + i * 0.2), size = mix(0.05, 0.34, k) * end;
      pop(bloom, smooth(now, 0, 0.3) * (1 - gone)); at(bloom, x, Y - gone * 0.3, 0.3);
      pop(apple, now > grows[0] ? 1 : 0, size); apple.scale.z = size * 0.55;
      at(apple, x, Y + 0.22 - size * 0.86, 0.24);
      tint(skin, '#8bc34a', '#e23b3b', smooth(now, 7.6, 9.4));
    });
  });
}

/** Year by year the tree grows, and its trunk gets one more ring. */
export const YEARS = { count: 5, each: 1.25, loop: 9 };
export function ringsOfTheTrunk() {
  const FLOOR = -0.62, X = -0.62, g = stage({ sand: FLOOR, ground: GRASS, draw: (c) => { sunny(c); meadow(c, -0.42); } }), { box } = g.userData, N = YEARS.count;
  const wood = mat('#8a5a3a', { roughness: 0.95 }), light = mat('#f0cf9f', { roughness: 0.9 }), line = mat('#b27b45', { roughness: 0.9 }), R = (n) => 0.1 + n * 0.095, Y = 0.1;
  const bark = moving(part(new THREE.CircleGeometry(1, 48), wood)); at(bark, X, Y, 0.3); box.add(bark);
  const rings = Array.from({ length: N }, (_, i) => { // the newest one lies behind the others
    const ring = moving(new THREE.Group());
    ring.add(part(new THREE.CircleGeometry(R(i), 48), line), part(new THREE.CircleGeometry(R(i) - 0.022, 48), light, { z: 0.004 }));
    at(ring, X, Y, 0.31 + (N - i) * 0.012); box.add(ring);
    return ring;
  });
  const tree = moving(new THREE.Group()), model = makeTree({ type: 'round', scale: 0.5, seed: 4 });
  tree.add(model); box.add(tree);
  const dots = rings.map((_, i) => { const d = moving(part(new THREE.CircleGeometry(0.06, 22), flat('#ff9f1c'))); at(d, X + (i - (N - 1) / 2) * 0.18, -0.77, 0.49); box.add(d); return d; });
  Object.assign(g.userData, { rings, dots, tree, lasts: 8 });
  return g.userData.begin((t) => {
    const now = t % YEARS.loop, end = 1 - smooth(now, YEARS.loop - 0.5, YEARS.loop - 0.05), age = (i) => smooth(now, 0.3 + i * YEARS.each, 0.9 + i * YEARS.each);
    let years = 0;
    rings.forEach((r, i) => { const k = age(i); years += k; r.visible = k > 0.01 && end > 0.01; r.scale.setScalar(Math.max(0.001, (i ? mix(R(i - 1) / R(i), 1, k) : k) * end)); pop(dots[i], k * end); });
    bark.scale.setScalar(Math.max(0.001, (R(Math.max(0, years - 1)) + 0.05) * Math.min(1, years) * end));
    const tall = mix(0.18, 1, years / N) * end;
    tree.scale.set(tall + 0.001, tall + 0.001, tall * 0.25 + 0.001); at(tree, 0.78, FLOOR + 0.01, 0.2);
    tree.rotation.z = Math.sin(t * 1.4) * 0.015;
  });
}

// ---------- the house with the kitten ----------
/** Something comes near from one side, then from the other. The whiskers feel it first, and the kitten turns to it. */
export const FEEL = { right: [0.8, 1.8], left: [4.2, 5.2], loop: 7.6 };
export function whiskersFeel() {
  const FLOOR = -0.84, SIZE = 1.35, g = stage({ sand: FLOOR, ground: '#e7b98a', draw: (c, { x, y }) => { c.fillStyle = grade(c, y, -y, ['#ffeccc', '#ffd2a3']); c.fillRect(-x, -y, 2 * x, 2 * y); disc(c, '#e77f73', 0, -0.88, 1.2, 0.12); } }), { box } = g.userData;
  const cat = moving(makeKitten('#9ca3af')), { head } = cat.userData.parts, white = mat('#ffffff', { roughness: 0.4 });
  at(cat, 0, FLOOR, 0.16, SIZE); cat.scale.z = 0.4;
  const whiskers = [1, -1].map((side) => {
    const w = moving(new THREE.Group());
    for (const a of [0.2, 0, -0.2]) w.add(rod([0, a * 0.2, 0], [side * 0.36, a * 0.62, 0], 0.0075, white, 5));
    w.position.set(side * 0.12, -0.075, 0.33); head.add(w);
    return w;
  });
  const feathers = [1, -1].map((side) => { // a feather on a stick
    const f = moving(new THREE.Group()), pink = mat(side > 0 ? '#f472b6' : '#60a5fa', { roughness: 0.8 });
    f.add(part(ball(0.13, 14), pink, { x: side * 0.17, s: [1.5, 0.52, 0.2] }));
    f.userData.stick = moving(rod([0, 0, 0.02], [side, 0, 0.02], 0.014, mat('#8a5a3a'), 6));
    box.add(f, f.userData.stick);
    return f;
  });
  const rings = [1, -1].map((side) => [0, 1].map((i) => { const r = moving(part(new THREE.RingGeometry(0.8, 1, 28), flat('#ffffff', { transparent: true, opacity: 0, depthWrite: false }))); r.renderOrder = 4; box.add(r); return { r, i, side }; })).flat();
  box.add(cat);
  Object.assign(g.userData, { whiskers, feathers, head, lasts: 7 });
  const HEAD = FLOOR + 0.7 * SIZE, TIP = 0.48 * SIZE;
  return g.userData.begin((t) => {
    cat.userData.idle(t);
    const now = t % FEEL.loop, near = [FEEL.right, FEEL.left].map(([a, b]) => smooth(now, a, b) * (1 - smooth(now, b + 1.3, b + 2.1))), felt = [FEEL.right, FEEL.left].map(([, b]) => bump(now, b - 0.12, b + 0.1, b + 1.6)), looks = [FEEL.right, FEEL.left].map(([, b]) => smooth(now, b + 0.2, b + 0.6) * (1 - smooth(now, b + 1.5, b + 2.1)));
    head.rotation.set(-0.12, (looks[0] - looks[1]) * 0.42, Math.sin(t * 1.6) * 0.02);
    feathers.forEach((f, i) => { const side = i ? -1 : 1; at(f, side * mix(1.24, TIP + 0.02, near[i]), HEAD - 0.09 + Math.sin(t * 5) * 0.012, 0.42); f.visible = near[i] > 0.01; const { stick } = f.userData; stick.visible = f.visible; stick.scale.y = Math.max(0.01, 1.58 - Math.abs(f.position.x) - 0.03); at(stick, side * (1.58 + Math.abs(f.position.x) + 0.03) / 2, f.position.y, 0.44); });
    whiskers.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * (0.06 * Math.sin(t * 2) + felt[i] * (0.3 + 0.12 * Math.sin(t * 24))); });
    rings.forEach(({ r, i, side }) => { const on = felt[side > 0 ? 0 : 1], k = (t * 1.3 + i / 2) % 1; r.visible = on > 0.05; at(r, side * TIP, HEAD - 0.09, 0.45); r.scale.setScalar(0.03 + 0.15 * k); r.material.opacity = on * (1 - k); });
  });
}

/** A hand strokes the kitten. It closes its eyes, trembles a little and purrs. */
export function purrs() {
  const FLOOR = -0.74, X = -0.18, SIZE = 1.2, g = stage({ sand: FLOOR, ground: '#c98f5f', draw: (c, { x, y }) => { c.fillStyle = grade(c, y, -y, ['#ffe3d3', '#ffc9b0']); c.fillRect(-x, -y, 2 * x, 2 * y); } }), { box } = g.userData;
  const cat = moving(makeKitten('#fb923c')), { head, eyes } = cat.userData.parts;
  at(cat, X, FLOOR + 0.09, 0.18, SIZE); cat.scale.z = 0.4;
  box.add(part(ball(0.62, 26), mat('#7c9be0', { roughness: 1 }), { x: X, y: FLOOR + 0.03, z: 0.22, s: [1.15, 0.24, 0.35] }), cat);
  const skin = mat('#ffd9b8', { roughness: 0.7 }), sleeve = mat('#f472b6', { roughness: 0.9 }), hand = moving(new THREE.Group());
  hand.add(part(ball(0.13, 18), skin, { s: [1.25, 0.62, 0.8] }), part(ball(0.045, 10), skin, { x: -0.02, y: -0.07, z: 0.07, s: [1.5, 0.8, 0.8] }));
  for (let i = 0; i < 4; i++) hand.add(part(ball(0.042, 10), skin, { x: -0.16, y: -0.02 + (i % 2) * 0.008, z: -0.06 + i * 0.045, s: [1.6, 0.8, 0.8] }));
  hand.scale.z = 0.6;
  const arm = moving(part(new THREE.CylinderGeometry(0.075, 0.075, 1, 14), skin)), cuff = moving(part(new THREE.CylinderGeometry(0.12, 0.115, 1, 16), sleeve)), wrist = V(), elbow = V(), shoulder = V(X + 0.88, 0.94, 0.34);
  const waves = [0, 1, 2].map((i) => { const w = moving(part(new THREE.RingGeometry(0.93, 1, 28, 1, Math.PI - 0.62, 1.24), flat('#e0672f', { transparent: true, opacity: 0, depthWrite: false }))); w.renderOrder = 3; box.add(w); return { w, i }; });
  box.add(hand, arm, cuff);
  Object.assign(g.userData, { eyes, hand, waves: waves.map(({ w }) => w), lasts: 6.5 });
  return g.userData.begin((t) => {
    cat.userData.idle(t * 0.5);
    const calm = smooth(t, 0.8, 1.8), k = (t % 2.6) / 2.6, strokes = smooth(k, 0.05, 0.6), back = smooth(k, 0.65, 1);
    cat.position.x = X + Math.sin(t * 55) * 0.0035 * calm; // (the purr)
    eyes.scale.y = mix(1, 0.08, calm);
    head.rotation.set(-0.16, 0.12, 0.1 * calm + Math.sin(t * 1.2) * 0.03);
    at(hand, X + mix(0.02, 0.3, strokes - back), FLOOR + 0.09 + 1.07 * SIZE - (strokes - back) * 0.14 + Math.sin(k * Math.PI * 2) * -0.02 + back * (1 - back) * 0.24, 0.36);
    wrist.copy(hand.position).add(V(0.08, 0.03, 0)); elbow.lerpVectors(wrist, shoulder, 0.45);
    span(arm, wrist, elbow); span(cuff, elbow, shoulder);
    waves.forEach(({ w, i }) => { const n = (t * 0.55 + i / 3) % 1; at(w, X - 0.3, FLOOR + 0.62, 0.4); w.scale.setScalar(0.22 + n * 0.62); w.material.opacity = 0.9 * calm * bump(n, 0, 0.2, 1); });
  });
}

// ---------- the boats ----------
/** The anchor goes down and digs in. A leaf drifts away, the boat tugs at its chain and stays. */
export const ANCHOR = { drops: 0.8, holds: 2.4, loop: 10 };
export function anchorHolds() {
  const SEA = 0.16, FLOOR = -0.7, X = -0.25, BED = -0.62, g = stage({ level: SEA, sand: FLOOR, draw: sunny }), { box } = g.userData;
  const boat = moving(makeBoat('#2f6fe0')), iron = mat('#4b5563', { roughness: 0.5, metalness: 0.3 }), anchor = moving(new THREE.Group());
  boat.scale.set(0.3, 0.3, 0.13);
  anchor.add(rod([0, 0, 0], [0, 0.34, 0], 0.026, iron, 10), rod([-0.1, 0.27, 0], [0.1, 0.27, 0], 0.02, iron, 8), part(new THREE.TorusGeometry(0.045, 0.014, 8, 20), iron, { y: 0.38 }), part(new THREE.TorusGeometry(0.16, 0.026, 8, 24, Math.PI), iron, { y: 0.15, rz: Math.PI }), part(new THREE.ConeGeometry(0.05, 0.1, 10), iron, { x: -0.16, y: 0.18, rz: 0.2 }), part(new THREE.ConeGeometry(0.05, 0.1, 10), iron, { x: 0.16, y: 0.18, rz: -0.2 }));
  const linkGeo = new THREE.TorusGeometry(0.026, 0.009, 6, 14), links = Array.from({ length: 16 }, (_, i) => { const l = moving(part(linkGeo, iron, { s: [0.75, 1.25, 1] })); box.add(l); return { l, i }; });
  const leaf = moving(part(ball(0.09, 12), mat('#e2a02f', { roughness: 0.8 }), { s: [1.5, 0.28, 0.6] }));
  const puffs = [0, 1, 2, 3].map((i) => { const p = moving(part(ball(0.05, 10), flat('#e6cf94', { transparent: true, opacity: 0 }))); box.add(p); return { p, i }; });
  box.add(boat, anchor, leaf);
  const bow = V(), ring = V();
  Object.assign(g.userData, { boat, anchor, leaf, floor: FLOOR, home: X, lasts: 7.5 });
  return g.userData.begin((t) => {
    const now = t % ANCHOR.loop, seen = smooth(now, 0, 0.3) * (1 - smooth(now, 9.6, 10)), down = smooth(now, ANCHOR.drops, ANCHOR.holds), tug = smooth(now, 3, 4.2);
    const x = X + 0.12 * tug + Math.sin(t * 1.6) * 0.035 * tug; // (wind and waves push it to the right, no farther than the chain lets it)
    at(boat, x, g.userData.water(x, t) + 0.05, 0.22); boat.rotation.z = Math.sin(t * 1.7) * 0.05; boat.scale.set(0.3 * seen + 0.001, 0.3 * seen + 0.001, 0.13);
    bow.set(x - 0.35, boat.position.y + 0.07, 0.32);
    at(anchor, mix(bow.x, BED, down), mix(bow.y - 0.4, FLOOR - 0.03, down), 0.32); anchor.rotation.z = -0.35 * smooth(now, ANCHOR.holds, ANCHOR.holds + 0.5); pop(anchor, seen);
    ring.set(0, 0.42, 0).applyEuler(anchor.rotation).add(anchor.position);
    const slack = 0.12 * (1 - tug);
    links.forEach(({ l, i }) => { const k = i / (links.length - 1); at(l, mix(bow.x, ring.x, k) - Math.sin(k * Math.PI) * slack, mix(bow.y, ring.y, k), 0.32); l.rotation.set(0, i % 2 ? 1.1 : 0, Math.atan2(bow.x - ring.x, bow.y - ring.y) * -1); l.visible = seen > 0.5 && now > ANCHOR.drops + 0.15; });
    puffs.forEach(({ p, i }) => { const k = (now - ANCHOR.holds + 0.1) / 1.1; p.visible = k > 0 && k < 1; at(p, BED + (i - 1.5) * 0.12 * (1 + k), FLOOR + 0.05 + k * 0.1, 0.4); p.scale.setScalar(0.6 + k); p.material.opacity = 0.7 * (1 - k); });
    const lx = mix(-1.3, 1.35, smooth(now, 2.6, 8.6)); at(leaf, lx, g.userData.water(lx, t) + 0.015, 0.42); leaf.rotation.z = Math.sin(t * 2) * 0.12; pop(leaf, smooth(now, 2.4, 2.8) * (1 - smooth(now, 8.4, 8.8))); leaf.scale.multiply(V(1.5, 0.28, 0.6));
  });
}

/** She lies in the water in her orange vest. Waves come and lift her, and her head stays well above them. */
export const VEST = { waves: 4.2, float: 1.0 };
export function vestKeepsHerUp() {
  const SEA = -0.14, X = -0.1, SIZE = 0.42;
  const swell = (x, t) => { const at = -2.4 + ((t % VEST.waves) / VEST.waves) * 4.8; return 0.24 * Math.exp(-(((x - at) / 0.42) ** 2)); };
  const g = stage({ level: SEA, sand: -0.84, draw: sunny, wave: (x, t) => 0.015 * Math.sin(x * 5 + t * 1.6) + swell(x, t) }), { box } = g.userData;
  const girl = moving(new THREE.Group()), body = makeGirl(), orange = mat('#f97316', { roughness: 0.7, side: THREE.DoubleSide }), stripe = mat('#fde047');
  const vest = new THREE.Group();
  vest.add(part(new THREE.CylinderGeometry(0.33, 0.36, 0.42, 24, 1, true), orange), part(new THREE.TorusGeometry(0.34, 0.04, 8, 24), stripe, { y: 0.12, rx: Math.PI / 2 }), part(new THREE.TorusGeometry(0.355, 0.04, 8, 24), stripe, { y: -0.12, rx: Math.PI / 2 }));
  vest.position.y = 0.38; body.userData.parts.body.add(vest);
  girl.add(body); girl.scale.set(SIZE, SIZE, SIZE * 0.4);
  const buoy = moving(new THREE.Group()), red = mat('#ef4444', { roughness: 0.6 });
  buoy.add(part(ball(0.13, 18), red), part(new THREE.CylinderGeometry(0.133, 0.133, 0.05, 20), mat('#ffffff')), rod([0, 0.1, 0], [0, 0.26, 0], 0.012, mat('#475569'), 6));
  const rings = [0, 1, 2].map((i) => { const r = moving(part(new THREE.RingGeometry(0.88, 1, 36), flat('#ffffff', { transparent: true, opacity: 0, depthWrite: false }))); r.renderOrder = 3; box.add(r); return { r, i }; });
  box.add(girl, buoy);
  Object.assign(g.userData, { girl, size: SIZE, x: X, lasts: 7 });
  const rides = (o, x, t, low) => { const { water } = g.userData, y = water(x, t); at(o, x, y - low, 0.24); o.rotation.z = Math.atan2(water(x + 0.1, t) - water(x - 0.1, t), 0.2) * 0.4 + Math.sin(t * 1.6) * 0.04; return y; };
  return g.userData.begin((t) => {
    body.userData.idle(t);
    const y = rides(girl, X, t, VEST.float * SIZE); // (the water comes up to the vest)
    girl.rotation.y = 0.12 + Math.sin(t * 0.8) * 0.15;
    rides(buoy, 0.95, t, 0.02);
    rings.forEach(({ r, i }) => { const n = (t * 0.6 + i / 3) % 1; at(r, X, y + 0.01, 0.42); r.scale.set(0.2 + n * 0.42, 0.03 + n * 0.055, 1); r.material.opacity = 0.7 * (1 - n); });
  });
}
