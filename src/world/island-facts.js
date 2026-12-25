// What she sees while Chase says a fact about something on the island. Each picture is a little stage in the same white
// frame as in the bay. userData.lasts: seconds it needs to show the whole of what is said (6 without it).
import * as THREE from 'three';
import { mat, mesh, makeKitten } from '../models.js';
import { makeGirl } from '../characters.js';
import { TAU, mix, smooth, bump, V, moving, flat, at, grade, disc, stage, glow } from './fact-stage.js';
import { ball, makeTower, rod } from './sea-life.js';
import { makeBigButterfly, makeFlower, makeNest, makeNestling, makeSongbird } from './island-life.js';
import { makeCloud, makeTree } from './nature.js';
import { makeBoat, makeWindmill } from './props.js';
import { SEA_SHOWS } from './sea-facts.js';

const GRASS = '#74c95c';
const part = (geo, material, opts) => mesh(geo, material, { shadow: false, ...opts });
const sunny = (c) => { disc(c, 'rgba(255,240,150,0.45)', 1.12, 0.6, 0.27); disc(c, '#ffe978', 1.12, 0.6, 0.18); };
const meadow = (c, y = -0.35) => { disc(c, '#a9dea0', -0.95, y - 0.32, 1.1, 0.5); disc(c, '#97d58c', 0.85, y - 0.4, 1.3, 0.55); };
const pop = (o, k, size = 1) => { o.visible = k > 0.002; o.scale.setScalar(Math.max(0.001, k * size)); };

/** White lines of wind that run from left to right. move(t, strong): how hard it blows, 0 to 1. */
function wind(box, n = 5, { y = 0.25, spread = 0.95, z = 0.42 } = {}) {
  const curl = new THREE.CatmullRomCurve3([[-0.42, 0], [-0.15, 0.035], [0.12, 0], [0.3, 0.03], [0.36, 0.11], [0.28, 0.15], [0.24, 0.09]].map(([a, b]) => new THREE.Vector3(a, b, 0)));
  const geo = new THREE.TubeGeometry(curl, 32, 0.012, 6);
  const lines = Array.from({ length: n }, (_, i) => {
    const l = moving(part(geo, flat('#ffffff', { transparent: true, opacity: 0, depthWrite: false })));
    l.renderOrder = 3;
    at(l, 0, y + ((i * 0.618) % 1 - 0.5) * spread, z);
    box.add(l);
    return l;
  });
  return (t, strong) => lines.forEach((l, i) => {
    const k = (t * 0.55 + i / n) % 1;
    l.position.x = mix(-1.15, 1.1, k);
    l.material.opacity = strong * bump(k, 0, 0.18, 1) * 0.95;
  });
}

// ---------- the windmill ----------
const TURNS = 2.5;
/** The wind comes and the sails turn; it stops and they stop. */
function windTurnsTheSails() {
  const g = stage({ sand: -0.52, ground: GRASS, draw: (c) => { sunny(c); meadow(c); } }), { box } = g.userData;
  const mill = makeWindmill(), sails = moving(mill.children.at(-1));
  delete sails.userData.tick;
  at(mill, 0.3, -0.52, 0.12, 0.21);
  mill.scale.z = 0.16;
  box.add(mill);
  const blow = wind(box);
  g.userData.sails = sails;
  g.userData.lasts = 7;
  return g.userData.begin((t) => {
    const whole = Math.floor(t / 6), k = (t % 6) / 6;
    blow(t, smooth(k, 0.02, 0.1) * (1 - smooth(k, 0.66, 0.78)));
    sails.rotation.z = -TAU * TURNS * (whole + smooth(k, 0.06, 0.9));
  });
}

/** Grain falls between the stones, the sails turn the upper one, and flour runs into the sack. */
function grainToFlour() {
  const FLOOR = -0.62, g = stage({ sand: FLOOR, ground: '#b98a5a', draw: (c, { x, y }) => {
    c.fillStyle = grade(c, y, -y, ['#f6e2bd', '#e7c791']); c.fillRect(-x, -y, 2 * x, 2 * y);
    c.fillStyle = 'rgba(150,104,56,0.16)'; for (let i = 0; i < 6; i++) c.fillRect(-x, y - 0.12 - i * 0.28, 2 * x, 0.02);
    c.fillStyle = '#8b5a2b'; c.fillRect(-1.36, 0.02, 0.86, 0.82); c.fillStyle = grade(c, 0.8, 0.05, ['#8fd3f7', '#dff5ff']); c.fillRect(-1.31, 0.07, 0.76, 0.72);
  } }), { box } = g.userData;
  const mill = makeWindmill(), sails = moving(mill.children.at(-1));
  delete sails.userData.tick;
  at(mill, -0.93, 0.07, 0.03, 0.115); mill.scale.z = 0.02;
  const stone = mat('#b9b4ac', { roughness: 0.95 }), wood = mat('#8b5a2b', { roughness: 0.8 }), gold = mat('#f0b93a', { roughness: 0.7 }), white = mat('#fffdf6', { roughness: 1 });
  const stones = new THREE.Group(), upper = moving(new THREE.Group());
  at(stones, 0, -0.3, 0.24); stones.rotation.x = 0.3; stones.scale.z = 0.42;
  stones.add(part(new THREE.CylinderGeometry(0.5, 0.52, 0.16, 40), stone, { y: -0.1 }));
  upper.add(part(new THREE.CylinderGeometry(0.47, 0.47, 0.15, 40), mat('#cfcac1', { roughness: 0.95 }), { y: 0.07 }), part(new THREE.CylinderGeometry(0.1, 0.1, 0.02, 20), mat('#5b5148'), { y: 0.15 }));
  for (let i = 0; i < 6; i++) upper.add(part(new THREE.BoxGeometry(0.3, 0.012, 0.03), mat('#8f887d'), { x: Math.cos(i * TAU / 6) * 0.28, z: -Math.sin(i * TAU / 6) * 0.28, y: 0.15, ry: i * TAU / 6 }));
  stones.add(upper);
  const hopper = part(new THREE.CylinderGeometry(0.34, 0.08, 0.36, 4, 1, false, Math.PI / 4), wood, { y: 0.42, z: 0.2, s: [1, 1, 0.45] });
  box.add(mill, stones, hopper, part(ball(0.27, 18), gold, { y: 0.58, z: 0.2, s: [1, 0.42, 0.4] }), part(new THREE.BoxGeometry(0.4, 0.03, 0.14), wood, { x: 0.63, y: -0.4, z: 0.24, rz: -0.42 }));
  for (const x of [-0.4, 0.4]) box.add(part(new THREE.BoxGeometry(0.07, 0.24, 0.12), wood, { x, y: FLOOR + 0.1, z: 0.2 }));
  const SACK = 0.98, sack = part(new THREE.LatheGeometry([[0, 0], [0.24, 0], [0.29, 0.1], [0.26, 0.3], [0.29, 0.36], [0.26, 0.37], [0.23, 0.3]].map(([x, y]) => new THREE.Vector2(x, y)), 28), mat('#d9b98a', { roughness: 1, side: THREE.DoubleSide }), { x: SACK, y: FLOOR, z: 0.24, s: [1, 1, 0.7] });
  const heap = moving(part(ball(0.23, 18), white, { x: SACK, z: 0.24 }));
  box.add(sack, heap);
  const grains = Array.from({ length: 6 }, () => { const o = moving(part(ball(0.026, 8), gold, { s: [0.7, 1.3, 0.7] })); box.add(o); return o; });
  const flour = Array.from({ length: 9 }, () => { const o = moving(part(ball(0.026, 8), white)); box.add(o); return o; });
  Object.assign(g.userData, { heap, upper, lasts: 7 });
  return g.userData.begin((t) => {
    sails.rotation.z = -t * 2.2;
    upper.rotation.y = -t * 1.6;
    grains.forEach((o, i) => { const k = (t * 1.3 + i / 6) % 1; at(o, Math.sin(i * 4) * 0.02, mix(0.24, -0.12, k * k), 0.24); });
    flour.forEach((o, i) => {
      const k = (t * 0.7 + i / 9) % 1, slide = Math.min(1, k / 0.55), fall = Math.max(0, (k - 0.55) / 0.45);
      at(o, mix(0.46, 0.82, slide) + fall * 0.14, mix(-0.31, -0.46, slide) + 0.03 - fall * fall * 0.1, 0.26);
    });
    const full = smooth(t % 9, 0.6, 7.5) * (1 - smooth(t % 9, 8.6, 9));
    heap.scale.set(1, 0.5, 0.7);
    heap.position.y = FLOOR + mix(0.02, 0.4, full);
  });
}

// ---------- the butterfly ----------
/** It lands, lets its tongue down into the flower and drinks; then the next flower. */
function drinksNectar() {
  const FLOOR = -0.62, g = stage({ sand: FLOOR, ground: GRASS, draw: (c) => { sunny(c); meadow(c, -0.4); } }), { box } = g.userData;
  const flowers = [[-0.62, '#f472b6'], [0.72, '#a78bfa']].map(([x, color]) => { const f = makeFlower({ color, stem: 0.66 }); f.userData.open(1); at(f, x, FLOOR, 0.16, 0.95); f.userData.parts.head.rotation.x = -0.9; f.scale.z = 0.6; return f; });
  const fly = moving(makeBigButterfly());
  fly.scale.setScalar(0.72);
  box.add(...flowers, fly);
  const spots = flowers.map((f) => V(f.position.x - 0.2, FLOOR + 0.66 * 0.95 + 0.27, 0.27)), from = V(), to = V();
  Object.assign(g.userData, { fly, flowers, lasts: 7 });
  return g.userData.begin((t) => {
    const k = (t % 10) / 10, side = k < 0.5 ? 0 : 1, n = (k * 2) % 1; // (each half: fly over, then drink)
    from.copy(spots[1 - side]); to.copy(spots[side]);
    const over = smooth(n, 0, 0.3), sits = smooth(n, 0.3, 0.42) * (1 - smooth(n, 0.9, 1));
    fly.position.lerpVectors(from, to, over).add(V(0, Math.sin(over * Math.PI) * 0.12 + (1 - sits) * Math.sin(t * 9) * 0.02));
    fly.rotation.y = over < 0.98 && side === 0 ? Math.PI : 0;
    fly.userData.pose({ wings: sits > 0.5 ? 0.14 + 0.14 * Math.sin(t * 2.2) : 0.42 + 0.4 * Math.sin(t * 26), sip: sits });
  });
}

/** The caterpillar walks along the twig, hangs up as a chrysalis, and a butterfly comes out. */
export const CATERPILLAR = { walks: 0.3, sleeps: 0.42, out: 0.6, flies: 0.8 };
function wasACaterpillar() {
  const TWIG = 0.3, X = -0.05, g = stage({ draw: (c, { x, y }) => {
    c.fillStyle = grade(c, y, -y, ['#c8f0d2', '#8fd694']); c.fillRect(-x, -y, 2 * x, 2 * y);
    for (const [a, b, r] of [[-1.2, -0.5, 0.5], [1.2, 0.5, 0.45], [0.7, -0.7, 0.55], [-0.6, 0.75, 0.4]]) disc(c, 'rgba(255,255,255,0.16)', a, b, r);
  } }), { box } = g.userData;
  const wood = mat('#8a5a3a', { roughness: 0.9 }), leaf = mat('#3f9b46', { roughness: 0.8 });
  box.add(rod([-1.7, TWIG + 0.06, 0.2], [1.1, TWIG, 0.2], 0.045, wood, 10), rod([0.5, TWIG, 0.2], [0.9, TWIG + 0.3, 0.2], 0.025, wood, 8));
  for (const [x, y, rz] of [[0.98, TWIG + 0.36, 0.7], [1.22, TWIG - 0.02, -0.15], [-0.95, TWIG + 0.24, 1.2]]) box.add(part(ball(0.19, 14), leaf, { x, y, z: 0.18, s: [1.3, 0.55, 0.12], rz }));
  const worm = moving(new THREE.Group()), beads = Array.from({ length: 7 }, (_, i) => {
    const b = moving(new THREE.Group());
    b.add(part(ball(i === 6 ? 0.085 : 0.075, 14), mat(i % 2 ? '#a5d63f' : '#6fb52c', { roughness: 0.6 })));
    if (i === 6) for (const s of [-1, 1]) b.add(part(ball(0.016, 8), mat('#1f2937'), { x: 0.05, y: 0.02, z: s * 0.05 }), rod([0.02, 0.06, s * 0.03], [0.06, 0.15, s * 0.05], 0.007, mat('#1f2937'), 5));
    worm.add(b);
    return b;
  });
  const pupa = moving(new THREE.Group()), shell = mat('#8fbf5a', { roughness: 0.5 });
  shell.userData.own = true;
  pupa.add(rod([0, 0, 0], [0, -0.06, 0], 0.01, wood, 6), part(ball(0.12, 18), shell, { y: -0.25, s: [0.85, 1.65, 0.8] }));
  at(pupa, X, TWIG - 0.03, 0.22);
  const fly = moving(makeBigButterfly());
  box.add(worm, pupa, fly);
  Object.assign(g.userData, { worm, pupa, fly, lasts: 11 });
  return g.userData.begin((t) => {
    const k = (t % 11) / 11, { walks, sleeps, out, flies } = CATERPILLAR;
    const x = mix(-0.98, X, smooth(k, 0, walks)), curls = smooth(k, walks, sleeps);
    beads.forEach((b, i) => {
      const wave = Math.max(0, Math.sin(t * 6 - i * 0.9)) * 0.05 * (1 - curls);
      b.position.set(x + mix((i - 6) * 0.105, 0, curls), TWIG + mix(0.12, -0.2 - i * 0.02, curls) + wave, 0.24);
    });
    pop(worm, 1 - curls);
    if (curls > 0) worm.position.set(X * curls, (TWIG - 0.2) * curls * 0.6, 0.24 * curls); else worm.position.set(0, 0, 0);
    const grown = smooth(k, walks + 0.03, sleeps + 0.02), gone = smooth(k, 0.93, 0.98);
    pop(pupa, grown * (1 - gone));
    pupa.rotation.z = Math.sin(t * 7) * 0.09 * bump(k, sleeps + 0.06, out - 0.03, out + 0.02);
    shell.color.set('#8fbf5a').lerp(new THREE.Color('#d9cfae'), smooth(k, out - 0.08, out + 0.04));
    const born = smooth(k, out, flies - 0.06), leaves = smooth(k, flies, 0.96);
    pop(fly, born * (1 - smooth(k, 0.94, 0.98)), 0.72);
    fly.position.set(X + 0.1 + leaves * 1.0, TWIG - 0.32 + leaves * 0.72 + Math.sin(t * 5) * 0.03 * leaves, 0.28);
    fly.rotation.z = 0.3 * (1 - leaves);
    fly.userData.pose({ wings: leaves > 0.01 ? 0.45 + 0.4 * Math.sin(t * 24) : 0.1 + 0.25 * born * (1 + Math.sin(t * 2.4)) });
  });
}

// ---------- the bird ----------
const branch = (box) => {
  const wood = mat('#8a5a3a', { roughness: 0.9 }), leaf = mat('#4aa651', { roughness: 0.8 });
  box.add(rod([1.7, -0.72, 0.18], [0.1, -0.5, 0.2], 0.09, wood, 12), rod([0.5, -0.56, 0.2], [-0.62, -0.38, 0.2], 0.05, wood, 10), rod([0.7, -0.58, 0.2], [1.02, -0.02, 0.18], 0.045, wood, 8));
  for (const [x, y, rz] of [[1.0, 0.1, 0.9], [1.24, 0.02, -0.3], [0.86, -0.02, 2.2], [-0.72, -0.3, 0.6], [-0.75, -0.46, -0.4], [1.36, -0.5, 0.5]]) box.add(part(ball(0.16, 14), leaf, { x, y, z: 0.12, s: [1.3, 0.55, 0.14], rz }));
};
const treetop = (c, { x, y }) => { sunny(c); for (const [a, b, r] of [[-1.3, -0.95, 0.6], [-0.4, -1.1, 0.55], [0.6, -1.05, 0.6], [1.5, -0.9, 0.6]]) disc(c, '#a9dea0', a, b, r); };
const NEST = [0.32, -0.47, 0.24];

export const TRIP = 2.4;
/** Twig by twig: the bird flies in with one in its beak, lays it on the nest and flies off for the next. */
function buildsANest() {
  const g = stage({ draw: treetop }), { box } = g.userData;
  branch(box);
  const nest = makeNest(), bird = moving(makeSongbird()), twig = moving(rod([-0.26, 0, 0], [0.26, 0.03, 0], 0.018, mat('#b98b4e', { roughness: 1 }), 6));
  at(nest, ...NEST, 0.9); nest.scale.z = 0.45;
  const inBeak = moving(new THREE.Group());
  inBeak.position.set(0.24, -0.02, 0); inBeak.rotation.y = Math.PI / 2.6; inBeak.add(twig);
  bird.userData.parts.head.add(inBeak);
  bird.scale.setScalar(0.72);
  box.add(nest, bird);
  const { rounds } = nest.userData, N = rounds.length, loop = TRIP * N + 2.5;
  Object.assign(g.userData, { bird, rounds, lasts: 8 });
  return g.userData.begin((t) => {
    const now = t % loop, trip = Math.min(N - 1, Math.floor(now / TRIP)), k = Math.min(1, (now - trip * TRIP) / TRIP), done = now >= TRIP * N;
    const comes = smooth(k, 0, 0.36), goes = done || trip === N - 1 ? 0 : smooth(k, 0.72, 1);
    const flying = !done && (k < 0.36 || goes > 0);
    bird.position.set(mix(-1.2, -0.16, comes) - goes * 1.04, mix(0.42, -0.42, comes) + goes * 0.84, 0.3);
    bird.rotation.y = goes > 0 ? Math.PI : 0;
    const lays = done ? 0 : bump(k, 0.4, 0.55, 0.7);
    bird.userData.pose({ fly: flying ? Math.sin(t * 20) * 0.8 : null, nod: lays * 0.7 + (done ? Math.max(0, Math.sin(t * 3)) * 0.2 : 0) });
    inBeak.visible = !done && k < 0.55;
    bird.scale.setScalar(0.72 * smooth(now, 0, 0.12) * (trip && k < 0.03 ? 0.98 : 1));
    rounds.forEach((r, i) => { r.visible = done || i < trip || (i === trip && k >= 0.55); });
  });
}

/** Three blue eggs. One after another they crack, and a chick puts its open beak out. */
export const HATCH = { first: 1.4, each: 1.3, loop: 11 };
function chicksHatch() {
  const g = stage({ draw: treetop }), { box } = g.userData;
  branch(box);
  const nest = makeNest(), bird = moving(makeSongbird()), blue = mat('#6fc7d9', { roughness: 0.4, side: THREE.DoubleSide }), fleck = mat('#2f6f80');
  at(nest, NEST[0], NEST[1], 0.24, 1.35); nest.scale.z = 0.5;
  at(bird, -0.62, -0.36, 0.26, 0.74);
  const TOP = NEST[1] + 0.4;
  const eggs = [-0.24, 0.02, 0.28].map((dx, i) => {
    const egg = moving(new THREE.Group()), half = [0, 1].map((up) => {
      const h = moving(new THREE.Group());
      h.add(part(new THREE.SphereGeometry(0.125, 20, 10, 0, TAU, up ? 0 : Math.PI / 2, Math.PI / 2), blue, { s: [0.86, 1.15, 0.86] }));
      for (let j = 0; j < 4; j++) h.add(part(ball(0.012, 6), fleck, { x: Math.sin(j * 2.1 + i) * 0.07, y: (up ? 1 : -1) * (0.03 + j * 0.022), z: 0.092 - j * 0.006 }));
      egg.add(h);
      return h;
    }), chick = moving(makeNestling());
    at(egg, NEST[0] + dx, TOP - 0.02, 0.3);
    chick.rotation.y = i === 2 ? Math.PI : 0;
    box.add(egg, chick);
    return { egg, lid: half[1], base: half[0], chick, x: NEST[0] + dx };
  });
  box.add(nest, bird);
  Object.assign(g.userData, { eggs, bird, lasts: 7.5 });
  return g.userData.begin((t) => {
    const now = t % HATCH.loop, end = 1 - smooth(now, HATCH.loop - 0.3, HATCH.loop);
    eggs.forEach(({ egg, lid, base, chick, x }, i) => {
      const from = HATCH.first + i * HATCH.each, open = smooth(now, from, from + 0.35), up = smooth(now, from + 0.1, from + 0.7) * end;
      egg.rotation.z = Math.sin(now * 16) * 0.14 * bump(now, from - 0.8, from - 0.1, from + 0.1);
      lid.position.set(0.12 * open, 0.13 * open, 0); lid.rotation.z = -1.1 * open;
      pop(lid, 1 - smooth(now, from + 0.45, from + 0.8)); base.visible = true;
      pop(egg, smooth(now, 0, 0.2));
      pop(chick, up, 1.05);
      chick.position.set(x, TOP - 0.06 + up * 0.09 + Math.max(0, Math.sin(t * 6 + i * 2)) * 0.03 * up, 0.27);
      chick.userData.beak.scale.y = 0.75 + 0.35 * Math.abs(Math.sin(t * 5 + i));
    });
    bird.userData.pose({ nod: 0.25 + Math.sin(t * 1.6) * 0.18 });
  });
}

// ---------- the cloud ----------
function drops(box, n, { from, to, x: [x0, x1], size = 0.02 }) {
  const water = flat('#3f9fe0'), geo = ball(size, 8);
  const all = Array.from({ length: n }, () => { const d = moving(part(geo, water, { s: [0.75, 1.9, 0.75] })); box.add(d); return d; });
  return (t, strong, dx = 0) => all.forEach((d, i) => {
    const k = (t * 1.25 + ((Math.sin(i * 12.99) * 43758.5) % 1) + 1) % 1, x = mix(x0, x1, (i * 0.7549) % 1);
    d.visible = i / n < strong;
    at(d, x + dx, mix(from, to, k), 0.2 + (i % 3) * 0.08);
  });
}
const grey = (cloud) => { const tone = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 1, emissive: '#dfefff', emissiveIntensity: 0.3 }); cloud.traverse((o) => { if (o.isMesh) o.material = tone; }); return tone; };

/** The cloud comes, grows dark, and rain falls out of it. She stands under her umbrella and a puddle grows. */
function rainFalls() {
  const FLOOR = -0.62, g = stage({ sand: FLOOR, ground: GRASS, draw: (c) => meadow(c, -0.42) }), { box } = g.userData;
  const cloud = moving(makeCloud({ scale: 0.32, seed: 13 })), tone = grey(cloud), girl = moving(makeGirl());
  cloud.scale.z = 0.12;
  girl.scale.setScalar(0.3);
  const umbrella = moving(new THREE.Group()), red = mat('#ef4444', { roughness: 0.5, side: THREE.DoubleSide }), white = mat('#ffffff', { roughness: 0.5, side: THREE.DoubleSide });
  for (let i = 0; i < 8; i++) umbrella.add(part(new THREE.SphereGeometry(0.33, 6, 10, (i / 8) * TAU, TAU / 8, 0, 1.25), i % 2 ? red : white));
  umbrella.add(rod([0, -0.32, 0], [0, 0.38, 0], 0.012, mat('#5b3a24'), 6));
  umbrella.scale.z = 0.6;
  const puddle = moving(part(new THREE.CircleGeometry(1, 40), flat('#5bb8ea', { transparent: true, opacity: 0.9 }), { rx: -Math.PI / 2 + 0.22 }));
  const rings = [0, 1, 2].map(() => { const r = moving(part(new THREE.RingGeometry(0.8, 1, 28), flat('#ffffff', { transparent: true }), { rx: -Math.PI / 2 + 0.22 })); box.add(r); return r; });
  box.add(cloud, girl, umbrella, puddle);
  const rain = drops(box, 34, { from: 0.42, to: FLOOR + 0.02, x: [-0.85, 0.85] });
  Object.assign(g.userData, { cloud, puddle, lasts: 7 });
  return g.userData.begin((t) => {
    const now = t % 13, comes = smooth(now, 0, 1.6), goes = smooth(now, 11.4, 13), x = mix(-0.75, 0.05, comes) + goes * 0.65;
    at(cloud, x, 0.5, 0.2);
    pop(cloud, 1); cloud.scale.set(0.32 * smooth(now, 0, 0.5) * (1 - smooth(now, 12.4, 13)) + 0.001, 0.32, 0.12);
    tone.color.set('#ffffff').lerp(new THREE.Color('#8fa0b8'), smooth(now, 0.8, 2) * (1 - goes));
    tone.emissiveIntensity = mix(0.3, 0.06, smooth(now, 0.8, 2) * (1 - goes));
    rain(t, smooth(now, 1.4, 2.6) * (1 - smooth(now, 10.4, 11.4)), 0.05);
    at(girl, -0.42, FLOOR + 0.01, 0.2); girl.rotation.y = 0.35; girl.userData.idle(t);
    at(umbrella, -0.36, FLOOR + 0.62, 0.24); umbrella.rotation.z = -0.1 + Math.sin(t * 1.7) * 0.03;
    const wet = smooth(now, 2, 7) * (1 - smooth(now, 12, 13));
    puddle.visible = wet > 0.01;
    puddle.scale.set(0.42 * wet + 0.001, 0.13 * wet + 0.001, 1);
    at(puddle, 0.62, FLOOR + 0.015, 0.36);
    rings.forEach((r, i) => { const k = (t * 0.9 + i / 3) % 1; r.visible = wet > 0.35 && now < 11; r.scale.set(0.16 * k + 0.01, 0.05 * k + 0.003, 1); r.material.opacity = 1 - k; at(r, 0.62 + (i - 1) * 0.2, FLOOR + 0.022, 0.4); });
  });
}

/** Under the grass: rain sinks to the roots, climbs the stem, and the tired flower stands up and opens. */
export const DRINKS = { rain: [0.2, 3.2], sinks: [1, 4.6], climbs: [2.8, 6.4], opens: [4.6, 7.4], loop: 11 };
function rootsDrink() {
  const TOP = -0.12, g = stage({ draw: (c, { x, y }) => {
    sunny(c);
    c.fillStyle = grade(c, TOP, -y, ['#9a6a42', '#6d4527']); c.fillRect(-x, -y, 2 * x, y + TOP);
    for (let i = 0; i < 26; i++) disc(c, ['#b88a5e', '#7d532f', '#c9a57d'][i % 3], -x + ((i * 0.7549) % 1) * 2 * x, TOP - 0.14 - ((i * 0.5698) % 1) * 0.72, 0.025 + (i % 3) * 0.012, 0.02 + (i % 2) * 0.01);
    c.fillStyle = GRASS; c.fillRect(-x, TOP - 0.05, 2 * x, 0.07);
  } }), { box } = g.userData;
  const flower = makeFlower({ color: '#f472b6', stem: 0.6 });
  at(flower, 0, TOP, 0.2);
  const pale = mat('#f3e3c3', { roughness: 0.9 });
  const roots = [[[0, 0], [-0.02, -0.2], [0.03, -0.42], [0, -0.62]], [[0, -0.06], [-0.18, -0.2], [-0.4, -0.3], [-0.6, -0.5]], [[0, -0.06], [0.2, -0.18], [0.42, -0.32], [0.58, -0.54]], [[-0.02, -0.22], [-0.14, -0.38], [-0.24, -0.58]], [[0.02, -0.26], [0.16, -0.42], [0.26, -0.62]]]
    .map((line) => new THREE.CatmullRomCurve3(line.map(([x, y]) => new THREE.Vector3(x, TOP + y, 0.2))));
  roots.forEach((c, i) => box.add(part(new THREE.TubeGeometry(c, 20, i ? 0.018 : 0.026, 7), pale)));
  box.add(flower);
  const rain = drops(box, 26, { from: 0.9, to: TOP + 0.03, x: [-1.35, 1.35] });
  const blue = flat('#4cb7f5'), geo = ball(0.03, 10);
  const wet = Array.from({ length: 10 }, (_, i) => { const d = moving(part(geo, blue)); d.renderOrder = 2; box.add(d); return { d, root: roots[i % 5] }; });
  const climbing = Array.from({ length: 7 }, (_, i) => { const d = moving(part(geo, blue)); box.add(d); return { d, root: roots[i % 5] }; });
  const p = V();
  Object.assign(g.userData, { flower, lasts: 8.5 });
  return g.userData.begin((t) => {
    const now = t % DRINKS.loop, { rain: r, sinks, climbs, opens } = DRINKS, fresh = smooth(now, ...opens) * (1 - smooth(now, 10.2, 11));
    rain(t, smooth(now, r[0], r[0] + 0.4) * (1 - smooth(now, r[1] - 0.4, r[1])));
    flower.userData.droop(1 - fresh);
    flower.userData.open(fresh);
    wet.forEach(({ d, root }, i) => {
      const k = (now - sinks[0] - i * 0.16) / 2;
      d.visible = k > 0 && k < 1;
      root.getPoint(1, p);
      at(d, mix(p.x * 1.25 + (i % 3 - 1) * 0.08, p.x, k), mix(TOP - 0.06, p.y, k), 0.27);
    });
    climbing.forEach(({ d, root }, i) => {
      const k = (now - climbs[0] - i * 0.3) / 1.9;
      d.visible = k > 0 && k < 1;
      if (k <= 0 || k >= 1) return;
      const up = ((k - 0.55) / 0.45) * 0.56, lean = flower.userData.parts.stalk.rotation.z;
    if (k < 0.55) root.getPoint(1 - k / 0.55, p); else p.set(-Math.sin(lean) * up, TOP + Math.cos(lean) * up, 0.2);
      at(d, p.x, p.y, 0.27, 0.8);
    });
  });
}

// ---------- the apple tree ----------
/** One flower on the branch. Its petals fall, and an apple grows in its place, green and then red. */
export const APPLE = { falls: [1.4, 3], grows: [2.4, 7], loop: 11 };
function flowerToApple() {
  const X = -0.1, TWIG = 0.5, g = stage({ draw: (c, { x, y }) => {
    sunny(c);
    for (const [a, b, r] of [[-1.3, 0.8, 0.5], [-0.4, 1.0, 0.45], [0.55, 1.05, 0.4], [-1.5, -0.1, 0.4]]) disc(c, '#8fd08a', a, b, r);
  } }), { box } = g.userData;
  const wood = mat('#8a5a3a', { roughness: 0.9 }), leaf = mat('#4aa651', { roughness: 0.8 });
  box.add(rod([-1.66, 0.72, 0.18], [0.9, TWIG - 0.02, 0.2], 0.06, wood, 12), rod([X, TWIG + 0.05, 0.22], [X, TWIG - 0.18, 0.24], 0.022, wood, 8));
  for (const [x, y, rz] of [[0.42, 0.68, 0.8], [0.98, 0.5, -0.2], [-0.62, 0.76, 1.1], [-0.45, 0.4, -0.6], [0.6, 0.34, -0.9]]) box.add(part(ball(0.18, 14), leaf, { x, y, z: 0.14, s: [1.35, 0.6, 0.14], rz }));
  const petal = mat('#ffd9e6', { roughness: 0.6 }), petals = Array.from({ length: 5 }, () => { const p = moving(new THREE.Group()); p.add(part(ball(0.14, 14), petal, { s: [1.15, 0.85, 0.3] })); box.add(p); return p; });
  const heart = moving(new THREE.Group()), yellow = mat('#ffd23f');
  for (let i = 0; i < 9; i++) heart.add(part(ball(0.022, 8), yellow, { x: Math.cos(i * 2.4) * 0.05, y: Math.sin(i * 2.4) * 0.05, z: 0.06 }));
  const skin = mat('#8bc34a', { roughness: 0.35 }); skin.userData.own = true;
  const apple = moving(new THREE.Group());
  apple.add(part(new THREE.LatheGeometry(new THREE.SplineCurve([[0, -0.78], [0.26, -0.88], [0.56, -0.78], [0.86, -0.36], [0.98, 0.18], [0.86, 0.62], [0.52, 0.9], [0.2, 0.84], [0, 0.72]].map(([x, y]) => new THREE.Vector2(x, y))).getPoints(40), 40), skin));
  const shine = part(ball(0.12, 10), flat('#ffffff', { transparent: true, opacity: 0.65 }), { x: -0.42, y: 0.38, z: 0.74, s: [1, 1.5, 0.4], rz: -0.4 });
  apple.add(shine);
  box.add(heart, apple);
  Object.assign(g.userData, { apple, petals, skin, lasts: 8 });
  return g.userData.begin((t) => {
    const now = t % APPLE.loop, end = 1 - smooth(now, 10.4, 11), y = TWIG - 0.26;
    petals.forEach((p, i) => {
      const a = (i / 5) * TAU + Math.PI / 2, falls = smooth(now, APPLE.falls[0] + i * 0.22, APPLE.falls[1] + i * 0.22);
      p.position.set(X + Math.cos(a) * 0.17 + Math.sin(falls * 7 + i) * 0.16 * falls + (i - 2) * 0.1 * falls, y + Math.sin(a) * 0.17 - falls * 1.0, 0.3);
      p.rotation.z = a + falls * 3;
      pop(p, smooth(now, 0, 0.35) * (1 - smooth(falls, 0.75, 1)));
    });
    pop(heart, smooth(now, 0, 0.35) * (1 - smooth(now, 2.2, 3)));
    at(heart, X, y, 0.3);
    const k = smooth(now, ...APPLE.grows) * end, size = mix(0.05, 0.36, k);
    pop(apple, now > 2 ? 1 : 0, size * end);
    apple.scale.z = size * 0.55;
    at(apple, X, TWIG - 0.14 - size * 0.86, 0.24);
    skin.color.set('#8bc34a').lerp(new THREE.Color('#e23b3b'), smooth(now, 4.6, 7.4));
  });
}

/** An apple cut in half shows its seeds. One falls into the earth, and a little tree grows. */
export const SEED = { jumps: [1.6, 3], sprout: 3.8, tree: [5, 8.4], loop: 12 };
function seedToTree() {
  const TOP = -0.42, X = 0.42, g = stage({ draw: (c, { x, y }) => {
    sunny(c);
    c.fillStyle = grade(c, TOP, -y, ['#9a6a42', '#6d4527']); c.fillRect(-x, -y, 2 * x, y + TOP);
    for (let i = 0; i < 16; i++) disc(c, ['#b88a5e', '#7d532f'][i % 2], -x + ((i * 0.7549) % 1) * 2 * x, TOP - 0.14 - ((i * 0.5698) % 1) * 0.4, 0.024, 0.018);
    c.fillStyle = GRASS; c.fillRect(-x, TOP - 0.04, 2 * x, 0.07);
  } }), { box } = g.userData;
  const half = new THREE.Group(), round = (r, color, z, sx = 1) => part(new THREE.CircleGeometry(r, 40), mat(color, { roughness: 0.7 }), { z, s: [sx, 0.94, 1] });
  half.add(round(0.44, '#e23b3b', 0, 1.06), round(0.4, '#fff6d8', 0.01, 1.06), rod([0, 0.38, 0.01], [0.05, 0.56, 0.01], 0.022, mat('#6b4423'), 8));
  for (const s of [-1, 1]) half.add(part(new THREE.CircleGeometry(0.1, 24), mat('#f0dca6', { roughness: 0.8 }), { x: s * 0.1, y: -0.02, z: 0.02, s: [0.8, 1.7, 1], rz: s * -0.25 }));
  const brown = mat('#5a3217', { roughness: 0.4 }), seedOf = (o) => part(ball(0.05, 12), brown, { s: [0.75, 1.35, 0.5], ...o });
  half.add(seedOf({ x: -0.1, y: 0, z: 0.03, rz: 0.2 }));
  at(half, -0.78, 0.18, 0.2);
  const seed = moving(seedOf({})), sprout = moving(new THREE.Group()), leaf = mat('#5bbf4a', { roughness: 0.7 });
  sprout.add(rod([0, 0, 0], [0, 0.2, 0], 0.014, leaf, 6), part(ball(0.07, 10), leaf, { x: -0.06, y: 0.22, s: [1.2, 0.5, 0.4], rz: -0.4 }), part(ball(0.07, 10), leaf, { x: 0.06, y: 0.22, s: [1.2, 0.5, 0.4], rz: 0.4 }));
  const tree = moving(new THREE.Group()), apple = makeTree({ type: 'apple', scale: 0.4, seed: 7 });
  apple.scale.setScalar(0.4);
  tree.add(apple);
  tree.scale.z = 0.3;
  box.add(half, seed, sprout, tree);
  Object.assign(g.userData, { seed, tree, soil: TOP, lasts: 9 });
  return g.userData.begin((t) => {
    const now = t % SEED.loop, end = 1 - smooth(now, 11.4, 12), k = smooth(now, ...SEED.jumps), down = smooth(now, SEED.jumps[1], SEED.jumps[1] + 0.5);
    seed.position.set(mix(-0.68, X, k), mix(0.18, TOP + 0.05, k) + Math.sin(k * Math.PI) * 0.35 - down * 0.2, 0.34);
    seed.rotation.z = -0.2 - k * 5;
    seed.visible = now < SEED.tree[0] + 1;
    const grows = smooth(now, ...SEED.tree) * end;
    pop(sprout, smooth(now, SEED.sprout, SEED.sprout + 0.8) * (1 - smooth(now, SEED.tree[0], SEED.tree[0] + 0.7)));
    at(sprout, X, TOP + 0.01, 0.24);
    pop(tree, grows); tree.scale.z = grows * 0.3 + 0.001;
    at(tree, X, TOP + 0.01, 0.22);
  });
}

// ---------- the house with the kitten ----------
/** The kitten licks its paw, and rubs its face with it. */
function washesItself() {
  const FLOOR = -0.72, g = stage({ sand: FLOOR, ground: '#e7b98a', draw: (c, { x, y }) => {
    c.fillStyle = grade(c, y, -y, ['#ffeccc', '#ffd9b0']); c.fillRect(-x, -y, 2 * x, 2 * y);
    c.fillStyle = '#ffffff'; c.fillRect(0.55, 0.0, 0.8, 0.72); c.fillStyle = grade(c, 0.7, 0, ['#8fd3f7', '#dff5ff']); c.fillRect(0.6, 0.05, 0.33, 0.62); c.fillRect(0.97, 0.05, 0.33, 0.62);
    disc(c, '#e77f73', -0.15, -0.78, 1.1, 0.12);
  } }), { box } = g.userData;
  const FUR = '#fb923c', cat = moving(makeKitten(FUR)), { head } = cat.userData.parts;
  at(cat, -0.12, FLOOR, 0.2, 1.25); cat.scale.z = 0.4;
  const paw = moving(new THREE.Group()), arm = part(ball(0.085, 14), mat(FUR), { y: -0.13, s: [0.95, 1.9, 0.9] }), toes = part(ball(0.095, 14), mat('#fff1dc'), { y: 0.05 });
  paw.add(arm, toes);
  const tongue = moving(part(ball(0.05, 12), mat('#ff7f8c', { roughness: 0.5 }), { s: [0.9, 1.35, 0.4] }));
  head.add(tongue);
  cat.add(paw);
  box.add(cat);
  Object.assign(g.userData, { paw, tongue, lasts: 6.5 });
  return g.userData.begin((t) => {
    cat.userData.idle(t);
    const n = (t % 4.4) / 4.4, licks = bump(n, 0.04, 0.12, 0.46), rubs = smooth(n, 0.48, 0.58) * (1 - smooth(n, 0.9, 1)), lick = Math.max(0, Math.sin(t * 8));
    paw.position.set(mix(0.09, 0.27, rubs), mix(0.5, 0.66, rubs) + rubs * Math.sin(t * 7) * 0.09, 0.5);
    paw.rotation.z = mix(-0.12, 0.45, rubs);
    head.rotation.set(-0.1 + licks * 0.12, 0.12 * licks - 0.2 * rubs, -0.16 * rubs + Math.sin(t * 7) * 0.03 * rubs);
    tongue.position.set(0.02, -0.12 - lick * 0.035 * licks, 0.335);
    pop(tongue, smooth(licks, 0.2, 0.6) * (0.55 + 0.45 * lick));
  });
}

/** The same dark room twice. The girl hardly sees anything; the cat sees the ball and the mouse. */
export const DARK = { girl: 0.05, cat: 0.62 };
function seesInTheDark() {
  const R = 0.5, UP = 0.3, g = stage({ sand: -0.82, ground: '#2b2f55', draw: (c, { x, y }) => {
    c.fillStyle = grade(c, y, -y, ['#141a3c', '#2a3160']); c.fillRect(-x, -y, 2 * x, 2 * y);
    for (const [mid, light, owner] of [[-0.74, DARK.girl, -1], [0.74, DARK.cat, 1]]) {
      c.save();
      c.beginPath(); c.ellipse(mid, UP, R * 1.24, R, 0, 0, TAU); c.clip();
      c.fillStyle = '#0a0d22'; c.fillRect(mid - 1, -1, 2, 2);
      c.globalAlpha = light;
      c.fillStyle = '#7f8fc0'; c.fillRect(mid - 1, UP - 0.22, 2, 1); // the wall
      c.fillStyle = '#55649a'; c.fillRect(mid - 1, UP - 1, 2, 0.78); // the floor
      c.fillStyle = '#c3cdf0'; c.fillRect(mid + 0.12, UP - 0.3, 0.07, 0.3); c.fillRect(mid + 0.42, UP - 0.3, 0.07, 0.3); c.fillRect(mid + 0.08, UP - 0.02, 0.45, 0.07); // a stool
      disc(c, '#e7b7c8', mid - 0.32, UP - 0.16, 0.13); disc(c, '#fff0f5', mid - 0.36, UP - 0.11, 0.045); // a ball
      c.restore();
      c.strokeStyle = '#8b97d6'; c.lineWidth = 0.022; c.beginPath(); c.ellipse(mid, UP, R * 1.24, R, 0, 0, TAU); c.stroke();
      disc(c, '#8b97d6', mid + owner * 0.04, UP - R - 0.05, 0.03); disc(c, '#8b97d6', mid + owner * 0.02, UP - R - 0.13, 0.02);
    }
  } }), { box } = g.userData;
  const girl = moving(makeGirl()), cat = moving(makeKitten('#fb923c'));
  at(girl, -0.74, -0.9, 0.16, 0.34); girl.scale.z = 0.2;
  at(cat, 0.74, -0.84, 0.16, 0.52); cat.scale.z = 0.3;
  const eyes = [-1, 1].map((s) => { const e = glow('#c9ff9a', 0.13, 0.6); at(e, 0.74 + s * 0.072, -0.465, 0.44); box.add(e); return e; });
  const mice = [[-0.74, '#0d1128'], [0.74, '#b9c3ea']].map(([mid, color]) => {
    const m = moving(new THREE.Group()), fur = flat(color);
    m.add(part(ball(0.055, 12), fur, { s: [1.5, 0.9, 0.5] }), part(ball(0.03, 10), fur, { x: 0.06, y: 0.045, s: [1, 1, 0.4] }), rod([-0.07, 0, 0], [-0.19, 0.03, 0], 0.008, fur, 5));
    box.add(m);
    return { m, mid };
  });
  box.add(girl, cat);
  Object.assign(g.userData, { eyes, mice, lasts: 6.5 });
  return g.userData.begin((t) => {
    girl.userData.idle(t); cat.userData.idle(t * 0.6);
    girl.rotation.y = Math.sin(t * 1.1) * 0.5;
    cat.userData.parts.head.rotation.set(-0.2, Math.sin(t * 0.7) * 0.12, 0);
    const blink = 1 - Math.max(0, 1 - Math.abs((t % 3.7) - 2) * 9);
    eyes.forEach((e, i) => { e.position.x = 0.74 + (i ? 1 : -1) * 0.072 + Math.sin(t * 0.7) * 0.015; e.material.opacity = 0.6 * blink; });
    cat.userData.parts.eyes.scale.y = Math.max(0.06, blink);
    const k = (t % 5) / 5, x = mix(-0.34, 0.34, smooth(k, 0.1, 0.45) - smooth(k, 0.6, 0.95));
    mice.forEach(({ m, mid }) => { at(m, mid + x, UP - 0.27 + Math.abs(Math.sin(t * 14)) * 0.012, 0.06); m.rotation.y = k > 0.5 ? Math.PI : 0; });
  });
}

// ---------- the boats ----------
/** The wind fills the sail and the boat goes; it stops, and the boat stands still. */
function windInTheSail() {
  const SEA = -0.34, g = stage({ level: SEA, draw: sunny }), { box } = g.userData;
  const boat = moving(makeBoat('#ef4444')), sail = moving(boat.children[2]);
  boat.scale.set(0.42, 0.42, 0.16);
  box.add(boat);
  const blow = wind(box, 5, { y: 0.35, spread: 0.7 });
  Object.assign(g.userData, { boat, sail, lasts: 7 });
  return g.userData.begin((t) => {
    const k = (t % 8) / 8, strong = smooth(k, 0.08, 0.16) * (1 - smooth(k, 0.6, 0.7)), x = mix(-0.72, 0.68, smooth(k, 0.12, 0.8));
    blow(t, strong);
    sail.scale.set(0.62 + 0.6 * strong + Math.sin(t * 6) * 0.03, 1, 1);
    boat.position.set(x, g.userData.water(x, t) + 0.05, 0.22);
    boat.rotation.z = Math.sin(t * 1.7) * 0.03 - strong * 0.07;
    const seen = smooth(k, 0, 0.04) * (1 - smooth(k, 0.95, 1));
    boat.scale.set(0.42 * seen + 0.001, 0.42 * seen + 0.001, 0.16);
  });
}

/** A stick and a stone drop into the water. The stick comes up and stays; the stone goes to the bottom. */
export const DROP = { at: 0.7, bottom: 2.6, loop: 8 };
function floatsAndSinks() {
  const SEA = 0.16, FLOOR = -0.72, g = stage({ level: SEA, sand: FLOOR, draw: sunny }), { box } = g.userData;
  const stick = moving(new THREE.Group()), bark = mat('#8a5a3a', { roughness: 0.95 }), cut = mat('#e2bd8b', { roughness: 0.9 });
  stick.add(rod([-0.36, 0, 0], [0.36, 0.02, 0], 0.062, bark, 12), rod([-0.372, 0, 0], [-0.36, 0, 0], 0.05, cut, 12), rod([0.36, 0.02, 0], [0.372, 0.02, 0], 0.05, cut, 12), rod([0.08, 0.03, 0], [0.18, 0.19, 0], 0.026, bark, 8));
  const stone = moving(part(new THREE.IcosahedronGeometry(0.17, 1), mat('#8d95a1', { roughness: 0.95, flatShading: true }), { s: [1.25, 0.85, 0.8] }));
  const bubbles = Array.from({ length: 6 }, () => { const b = moving(part(ball(0.022, 8), flat('#e6fbff', { transparent: true, opacity: 0.8 }))); box.add(b); return b; });
  box.add(stick, stone);
  Object.assign(g.userData, { stick, stone, level: SEA, floor: FLOOR, lasts: 6 });
  return g.userData.begin((t) => {
    const now = t % DROP.loop, seen = smooth(now, 0, 0.15) * (1 - smooth(now, 7.6, 8)), wet = Math.max(0, now - DROP.at), fall = Math.min(1, now / DROP.at) ** 2;
    const dip = Math.exp(-wet * 1.5) * Math.sin(wet * 5) * 0.3;
    stick.position.set(-0.68, wet ? g.userData.water(-0.68, t) + 0.005 - dip : mix(0.78, SEA, fall), 0.24);
    stick.rotation.z = Math.sin(t * 1.6) * 0.05 + dip * 0.6;
    stick.scale.setScalar(Math.max(0.001, seen));
    const down = smooth(now, DROP.at, DROP.bottom);
    stone.position.set(0.68 + Math.sin(down * 5) * 0.04, wet ? mix(SEA, FLOOR + 0.11, down) : mix(0.78, SEA, fall), 0.24);
    stone.rotation.z = down * 0.7;
    stone.scale.set(1.25 * seen + 0.001, 0.85 * seen + 0.001, 0.8);
    bubbles.forEach((b, i) => { const k = (now - DROP.at - 0.1 - i * 0.22) / 1.5; b.visible = k > 0 && k < 1; at(b, 0.68 + Math.sin(i * 3 + t * 3) * 0.07, mix(mix(SEA, FLOOR, smooth(DROP.at + 0.1 + i * 0.22, DROP.at, DROP.bottom)), SEA - 0.02, k), 0.3); });
  });
}

const lighthouse = { copy: () => makeTower(1) };
/** The picture of each fact: [thing][index of its line in ISLAND_FACTS]. The lighthouse has the bay's. */
/** The cloud comes, and white flakes sink out of it. The grass turns white. */
function snowFalls() {
  const FLOOR = -0.62, g = stage({ sand: FLOOR, ground: GRASS, draw: (c) => meadow(c, -0.42) }), { box } = g.userData;
  const cloud = moving(makeCloud({ scale: 0.32, seed: 13 })), tone = grey(cloud), girl = moving(makeGirl()), tree = makeTree({ type: 'pine', scale: 0.34, seed: 3 });
  cloud.scale.z = 0.12;
  girl.scale.setScalar(0.3);
  at(tree, 0.95, FLOOR, 0.14); tree.scale.z = 0.1;
  const lies = moving(part(new THREE.BoxGeometry(3.1, 0.18, 0.4), mat('#f7fbff', { roughness: 1 }))), N = 40, white = flat('#ffffff'), geo = ball(0.024, 8);
  const flakes = Array.from({ length: N }, () => { const f = moving(part(geo, white)); box.add(f); return f; });
  box.add(cloud, girl, tree, lies);
  Object.assign(g.userData, { cloud, lies, flakes, lasts: 7 });
  return g.userData.begin((t) => {
    const now = t % 13, dark = smooth(now, 0.6, 1.8) * (1 - smooth(now, 11, 12.6)), strong = smooth(now, 1, 2.4) * (1 - smooth(now, 10.4, 11.6));
    at(cloud, mix(-0.6, 0.05, smooth(now, 0, 1.6)), 0.5, 0.2);
    cloud.scale.set(0.42 * smooth(now, 0, 0.5) * (1 - smooth(now, 12.4, 13)) + 0.001, 0.32, 0.12);
    tone.color.set('#ffffff').lerp(new THREE.Color('#9aa9c0'), dark);
    tone.emissiveIntensity = mix(0.3, 0.06, dark);
    flakes.forEach((f, i) => {
      const k = (t * 0.32 + ((i * 0.5698) % 1)) % 1;
      f.visible = i / N < strong;
      at(f, mix(-1.1, 1.15, (i * 0.7549) % 1) + Math.sin(t * 1.4 + i) * 0.05, mix(0.4, FLOOR + 0.05, k), 0.16 + (i % 3) * 0.1);
    });
    at(girl, -0.55, FLOOR + 0.02, 0.24); girl.rotation.y = 0.35; girl.userData.idle(t);
    const high = smooth(now, 2.4, 7) * (1 - smooth(now, 12, 13));
    lies.visible = high > 0.01;
    lies.scale.y = Math.max(0.01, high);
    at(lies, 0, FLOOR + 0.05 * high - 0.004, 0.24);
  });
}
/** Shown instead of the first picture in winter (lang/pl.js WINTER_FACTS). */
export const WINTER_SHOWS = { cloud: snowFalls };

export const ISLAND_SHOWS = {
  windmill: [windTurnsTheSails, grainToFlour],
  butterfly: [drinksNectar, wasACaterpillar],
  bird: [buildsANest, chicksHatch],
  cloud: [rainFalls, rootsDrink],
  lighthouse: [() => SEA_SHOWS.lighthouse[1](lighthouse), () => SEA_SHOWS.lighthouse[2](lighthouse)],
  tree: [flowerToApple, seedToTree],
  house: [washesItself, seesInTheDark],
  boat: [windInTheSail, floatsAndSinks],
};
