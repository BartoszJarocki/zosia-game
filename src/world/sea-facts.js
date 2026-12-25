// What she sees while Chase says a fact at a stop of the bay. Most pictures are a little stage in a white frame, seen
// from the side, so she sees under the water and over it at once. Two happen in the bay itself, round the stop.
import * as THREE from 'three';
import { mat, mesh } from '../models.js';
import { makeGirl } from '../characters.js';
import { flatten, mergeModel } from '../fx/optimize.js';
import { paint } from './space-art.js';
import { makeRock } from './nature.js';
import { makeSeal, makeGull, makeChick, makeCrab, makeOctopus, makeFish, makeLittleBoat, makeChannelBuoy } from './sea-life.js';

const TAU = Math.PI * 2;
const mix = THREE.MathUtils.lerp, smooth = THREE.MathUtils.smoothstep, clamp = THREE.MathUtils.clamp;
const bump = (t, from, top, to) => smooth(t, from, top) * (1 - smooth(t, top, to));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const moving = (o) => { o.userData.dynamic = true; return o; };
const flat = (color, opts = {}) => new THREE.MeshBasicMaterial({ color, ...opts });
const at = (o, x, y, z = 0, scale) => { o.position.set(x, y, z); if (scale) o.scale.setScalar(scale); return o; };

// ---------- the stage ----------
/** The frame's outer size, and the opening things are seen through. The back is a little wider than the opening, since it stands farther away. */
export const FRAME = { width: 3.24, height: 2.08, open: { x: 1.5, y: 0.92 }, depth: 0.5 };
const DAY = { sky: ['#8fd3f7', '#dff5ff'], far: ['#6cd0ea', '#2ea6d6', '#0f6da6'], near: [['#ffffff', 0.95], ['#8fe6f5', 0.34], ['#1590cb', 0.5]], sand: ['#f8e3a8', '#e6c67b'] };
const NIGHT = { sky: ['#0d1c4a', '#38508f'], far: ['#27508e', '#1a3b75', '#0f2856'], near: [['#b9d2ff', 0.7], ['#3f6cb5', 0.42], ['#12306a', 0.62]], sand: ['#8b8aa6', '#6b6a8a'] };

function rounded(shape, x, y, r) {
  shape.moveTo(-x + r, -y); shape.lineTo(x - r, -y); shape.quadraticCurveTo(x, -y, x, -y + r);
  shape.lineTo(x, y - r); shape.quadraticCurveTo(x, y, x - r, y); shape.lineTo(-x + r, y);
  shape.quadraticCurveTo(-x, y, -x, y - r); shape.lineTo(-x, -y + r); shape.quadraticCurveTo(-x, -y, -x + r, -y);
  return shape;
}

/** Everything painted on the back: x and y are in the units of the stage, up is up. */
function backdrop(draw) {
  const x = 1.74, y = 1.07, k = 300;
  const map = paint(x * 2 * k, y * 2 * k, (c) => { c.setTransform(k, 0, 0, -k, x * k, y * k); draw(c, { x, y }); });
  const back = mesh(new THREE.ShapeGeometry(rounded(new THREE.Shape(), x, y, 0.1), 6), flat('#ffffff', { map }), { shadow: false });
  const p = back.geometry.attributes.position, uv = back.geometry.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / x / 2 + 0.5, p.getY(i) / y / 2 + 0.5);
  return back;
}
const grade = (c, from, to, colors) => {
  const g = c.createLinearGradient(0, from, 0, to);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
};
const disc = (c, color, x, y, rx, ry = rx) => { c.fillStyle = color; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill(); };

const RIM = () => {
  const { width, height, open } = FRAME;
  const ring = rounded(new THREE.Shape(), width / 2, height / 2, 0.24);
  ring.holes.push(rounded(new THREE.Path(), open.x, open.y, 0.16));
  return mesh(new THREE.ExtrudeGeometry(ring, { depth: 0.05, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 8 }), flat('#ffffff'), { shadow: false });
};

/**
 * A stage. level: how high the water stands (null: none). sand: how high the bottom lies, a number or a line [[x, y], ...].
 * wave(x, t): how the surface moves. Its things stand between the back (z 0) and the frame (z 0.5).
 */
function stage({ level = null, sand = null, night = false, wave = (x, t) => 0.018 * Math.sin(x * 5 + t * 1.6) + 0.01 * Math.sin(x * 11 - t * 2.3), under = false, draw } = {}) {
  const g = new THREE.Group(), box = new THREE.Group(), look = night ? NIGHT : DAY;
  box.position.z = -FRAME.depth;
  g.add(box);
  const floor = sand === null ? null : typeof sand === 'number' ? [[-1.6, sand], [1.6, sand]] : sand;
  box.add(backdrop((c, { x, y }) => {
    c.fillStyle = grade(c, y, level ?? -y, look.sky); c.fillRect(-x, -y, 2 * x, 2 * y);
    if (level !== null) { c.fillStyle = grade(c, level, -y, look.far); c.fillRect(-x, -y, 2 * x, y + level); }
    if (under) for (const [a, w] of [[-1.2, 0.25], [-0.35, 0.4], [0.6, 0.3]]) { c.fillStyle = 'rgba(255,255,255,0.13)'; c.beginPath(); c.moveTo(a, y); c.lineTo(a + w, y); c.lineTo(a + w * 2.2 + 0.3, -y); c.lineTo(a + w + 0.3, -y); c.fill(); }
    draw?.(c, { x, y });
    if (night) for (let i = 0; i < 26; i++) disc(c, `rgba(255,255,240,${0.45 + (i % 3) * 0.2})`, -x + ((i * 0.7549) % 1) * 2 * x, y - 0.05 - ((i * 0.5698) % 1) * 0.72, 0.007 + (i % 3) * 0.004);
  }), RIM());
  box.children[1].position.z = FRAME.depth;
  if (floor) { // the bottom: a bank of sand from the back to the front
    const shape = new THREE.Shape(floor.map(([x, y]) => new THREE.Vector2(x, y)));
    shape.lineTo(1.6, -1.02); shape.lineTo(-1.6, -1.02);
    const bank = new THREE.ExtrudeGeometry(shape, { depth: FRAME.depth - 0.03, bevelEnabled: false });
    box.add(at(mesh(bank, mat(look.sand[0], { roughness: 1 }), { shadow: false }), 0, 0, 0.005));
  }
  let flow = () => {};
  if (level !== null && !under) {
    const N = 60, near = [look.near[0], look.near[0], look.near[1], look.near[2]];
    const pos = new Float32Array((N + 1) * 4 * 3), paintIn = new Float32Array((N + 1) * 4 * 4), index = [], c = new THREE.Color();
    for (let i = 0; i <= N; i++) for (let j = 0; j < 4; j++) {
      const n = i * 4 + j;
      c.set(near[j][0]);
      paintIn.set([c.r, c.g, c.b, near[j][1]], n * 4);
      if (i < N && j < 3) index.push(n, n + 1, n + 4, n + 1, n + 5, n + 4);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(paintIn, 4));
    geo.setIndex(index);
    const veil = moving(mesh(geo, flat('#ffffff', { vertexColors: true, transparent: true, depthWrite: false }), { z: FRAME.depth - 0.04, shadow: false }));
    veil.frustumCulled = false;
    veil.renderOrder = 2;
    veil.raycast = () => {};
    box.add(veil);
    flow = (t) => {
      for (let i = 0; i <= N; i++) {
        const x = -1.58 + (3.16 * i) / N, top = level + wave(x, t);
        [top, top - 0.028, top - 0.03, -1].forEach((y, j) => pos.set([x, y, 0], (i * 4 + j) * 3));
      }
      geo.attributes.position.needsUpdate = true;
    };
  }
  g.userData.box = box;
  g.userData.water = (x, t) => (level ?? 0) + wave(x, t);
  g.userData.alone = true; // (the stop itself makes room for it)
  g.userData.framed = true;
  g.userData.begin = (move) => { mergeModel(box); g.userData.move = (t) => { flow(t); move(t); }; return g; };
  return g;
}

const LAMP_ON = new THREE.Color('#fff4c0'), LAMP_OFF = new THREE.Color('#56617c');
let halo;
/** A soft light. It lies over things, so a lamp can shine without lighting the scene. */
function glow(color, size, opacity = 0.9) {
  halo ??= (() => {
    const map = paint(128, 128, (c) => {
      const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(0, 0, 128, 128);
    });
    map.userData.shared = true;
    return map;
  })();
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.setScalar(size);
  s.raycast = () => {};
  return s;
}

/** A place in the box for things that are deep (spread wings, a bowl): pressed flat front to back, it looks the same from the front. */
const shallow = (box) => { const g = moving(new THREE.Group()); g.position.z = 0.24; g.scale.z = 0.28; box.add(g); return g; };

export const shell = (kind, color, trim) => {
  const g = new THREE.Group();
  if (kind === 'fan') { // a scallop, its ribs running to the hinge
    const edge = new THREE.Shape(), R = 0.13, FROM = Math.PI * 0.12, N = 7;
    edge.moveTo(0, -0.05);
    for (let i = 0; i < N; i++) {
      const a = FROM + (i / N) * (Math.PI - 2 * FROM), b = FROM + ((i + 1) / N) * (Math.PI - 2 * FROM), m = (a + b) / 2;
      if (!i) edge.lineTo(Math.cos(a) * R, Math.sin(a) * R);
      edge.quadraticCurveTo(Math.cos(m) * R * 1.13, Math.sin(m) * R * 1.13, Math.cos(b) * R, Math.sin(b) * R);
    }
    edge.lineTo(0, -0.05);
    g.add(mesh(new THREE.ExtrudeGeometry(edge, { depth: 0.02, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.012, bevelSegments: 2 }), mat(color, { roughness: 0.5 }), { shadow: false }));
    for (let i = 1; i < N; i++) {
      const a = FROM + (i / N) * (Math.PI - 2 * FROM), x = Math.cos(a) * R * 0.92, y = Math.sin(a) * R * 0.92;
      g.add(mesh(new THREE.CylinderGeometry(0.005, 0.003, Math.hypot(x, y + 0.04), 5), mat(trim), { x: x / 2, y: (y - 0.04) / 2, z: 0.034, rz: Math.atan2(-x, y + 0.04), shadow: false }));
    }
  } else { // a pointed snail shell, turn upon turn
    const turns = 6, profile = [new THREE.Vector2(0, -0.13)];
    for (let i = 0; i <= turns * 6; i++) { const t = i / (turns * 6); profile.push(new THREE.Vector2(Math.max(0.004, 0.085 * (1 - t) * (0.82 + 0.18 * Math.abs(Math.sin(t * turns * Math.PI)))), -0.12 + t * 0.3)); }
    const twist = new THREE.Group();
    twist.add(mesh(new THREE.LatheGeometry(profile, 22), mat(color, { roughness: 0.5 }), { shadow: false }));
    for (let i = 1; i < turns; i++) twist.add(mesh(new THREE.TorusGeometry(0.085 * (1 - i / turns) * 0.86, 0.006, 6, 20), mat(trim), { y: -0.12 + (i / turns) * 0.3, rx: Math.PI / 2, shadow: false }));
    twist.rotation.z = Math.PI / 2 - 0.25;
    twist.position.y = -0.01;
    g.add(twist);
  }
  return g;
};

// ---------- the pictures ----------
/** A little boat sails all the way round the island: there is water on every side. (In the bay itself.) */
function roundTheIsland({ r }) {
  const g = new THREE.Group(), boat = makeLittleBoat('#2563eb'), path = r * 1.42;
  const wake = moving(mesh(new THREE.RingGeometry(path - 0.09, path + 0.09, 48, 1, 0, 1.1), flat('#ffffff', { transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }), { y: 0.06, rx: -Math.PI / 2, shadow: false }));
  boat.scale.setScalar(r * 0.34);
  g.add(wake, boat);
  g.userData.boat = boat;
  g.userData.move = (t) => {
    const a = 0.4 + (t * TAU) / 11; // (against the clock seen from above)
    boat.position.set(Math.cos(a) * path, 0.14 + Math.sin(t * 2.4) * 0.05, -Math.sin(a) * path);
    boat.rotation.set(0, a + Math.PI / 2, Math.sin(t * 2) * 0.05);
    wake.rotation.z = a - 1.18;
  };
  return g;
}

/** Each wave runs up the beach and leaves a shell behind. */
function shellsOnTheBeach() {
  const slope = (x) => -0.62 + 0.62 * smooth(-x, -0.9, 1.5), SEA = -0.38, EVERY = 3;
  const line = Array.from({ length: 25 }, (_, i) => { const x = -1.6 + (i / 24) * 3.2; return [x, slope(x)]; });
  const spots = [-0.42, -0.72, -0.12], shells = [shell('fan', '#ffc2d4', '#f472b6'), shell('twist', '#ffd89a', '#f08a3c'), shell('fan', '#c7d2fe', '#818cf8')];
  // how far up the beach the water reaches now: it climbs, then slides back
  const reach = (t) => { const k = (t % EVERY) / EVERY; return Math.sin(Math.min(1, k / 0.42) * Math.PI / 2) * (1 - smooth(k, 0.42, 0.95)); };
  const g = stage({ level: SEA, sand: line, wave: (x, t) => {
    const rise = reach(t) * 0.24;
    return 0.012 * Math.sin(x * 7 + t * 2) + rise * smooth(-x, -1.6, 0.4);
  }, draw: (c) => { disc(c, '#fff3b0', 1.05, 0.62, 0.17); for (const [x, y] of [[-0.9, 0.6], [-0.7, 0.66], [-0.52, 0.58]]) disc(c, 'rgba(255,255,255,0.9)', x, y, 0.17, 0.1); } });
  shells.forEach((s, i) => { moving(s); s.scale.set(1.5, 1.5, 0.8); g.userData.box.add(s); });
  g.userData.shells = shells;
  return g.userData.begin((t) => {
    shells.forEach((s, i) => {
      const since = (t % (EVERY * 4)) - i * EVERY, x = spots[i]; // (three waves, three shells, a wave to look, and again)
      s.visible = since > 0.35;
      const ride = smooth(since, 0.35, EVERY * 0.42), from = 0.75;
      const now = mix(from, x, ride);
      s.position.set(now, Math.max(slope(now) + 0.07, ride < 1 ? SEA - 0.05 : -9), 0.4);
      s.rotation.set(-0.3, 0, 0.2 - i * 0.25 + (1 - ride) * 2.5);
    });
  });
}

/** The island goes far away and comes back. The boat beside her stays as big as it was. */
function farIsland({ copy }) {
  const SEA = -0.18, g = stage({ level: SEA, draw: (c) => { for (const [x, y] of [[0.8, 0.62], [1.02, 0.68], [1.2, 0.6]]) disc(c, 'rgba(255,255,255,0.9)', x, y, 0.19, 0.11); } });
  const island = moving(copy('island')), boat = moving(makeLittleBoat('#1e4fbf'));
  boat.scale.setScalar(0.62);
  g.userData.box.add(island, boat);
  g.userData.island = island;
  return g.userData.begin((t) => {
    const k = (t % 10) / 10, far = smooth(k, 0.12, 0.5) * (1 - smooth(k, 0.72, 0.98));
    const size = 0.52 / (1 + far * 7);
    island.scale.setScalar(size);
    island.position.set(mix(0.42, 0.62, far), SEA - 0.035 * size, 0.12);
    boat.position.set(-0.85, g.userData.water(-0.85, t), 0.33);
    boat.rotation.z = Math.sin(t * 1.9) * 0.05;
  });
}

/** The way between the rocks: the boat keeps between the red buoys and the green ones. (In the bay itself.) */
function wayBetweenBuoys({ r }) {
  const g = new THREE.Group(), boat = makeLittleBoat('#2563eb');
  const line = new THREE.CatmullRomCurve3([V(-1.75, 0, 0.6), V(-0.95, 0, 0.35), V(-0.25, 0, -0.25), V(0.55, 0, -0.1), V(1.15, 0, 0.45), V(1.8, 0, 0.35)].map((p) => p.multiplyScalar(r)));
  const beside = (t, side, far) => { const p = line.getPointAt(t), d = line.getTangentAt(t); return V(p.x - d.z * side * far * r, 0, p.z + d.x * side * far * r); };
  const buoys = [];
  for (const t of [0.14, 0.5, 0.86]) for (const side of [-1, 1]) {
    const b = moving(makeChannelBuoy(side < 0 ? '#e5383b' : '#22a559'));
    b.scale.setScalar(r * 0.44);
    b.position.copy(beside(t, side, 0.58));
    buoys.push(b);
    g.add(b);
  }
  const rocks = [];
  for (const [i, [x, z]] of [[-1.34, -0.62], [1.48, -0.58], [-0.55, 0.92], [0.62, 0.86]].entries()) { // (none in front of a buoy)
    const rock = makeRock({ scale: r * 0.26, seed: i + 3 });
    rock.position.set(x * r, -0.05, z * r);
    rocks.push(rock);
    g.add(rock);
  }
  g.add(boat);
  Object.assign(g.userData, { alone: true, boat, buoys, rocks });
  g.userData.move = (t) => {
    const k = (t % 9) / 8, go = clamp(k, 0.02, 0.98), p = line.getPointAt(go), d = line.getTangentAt(go);
    boat.position.set(p.x, 0.12 + Math.sin(t * 2.4) * 0.05, p.z);
    boat.rotation.set(0, Math.atan2(-d.z, d.x), Math.sin(t * 2) * 0.05);
    boat.scale.setScalar(r * 0.52 * Math.max(0.001, smooth(k, 0, 0.06) * (1 - smooth(k, 0.99, 1.08))));
    buoys.forEach((b, i) => { b.position.y = 0.1 + Math.sin(t * 2 + i) * 0.06; b.rotation.z = Math.sin(t * 1.7 + i * 2) * 0.05; });
  };
  return g;
}

/** The chain from the buoy down to a heavy block. The waves push the buoy, and the chain holds it. */
function chainToTheBottom() {
  const SEA = 0.22, FLOOR = -0.72, LINKS = 14, SWING = 0.52;
  const g = stage({ level: SEA, sand: FLOOR, wave: (x, t) => 0.05 * Math.sin(x * 3.2 - t * 1.9) + 0.015 * Math.sin(x * 9 + t * 2.6) }), { box } = g.userData;
  const buoy = moving(makeChannelBuoy()), fish = [moving(makeFish()), moving(makeFish('#38bdf8', '#e0f2fe'))];
  buoy.scale.setScalar(0.5);
  const block = mesh(new THREE.BoxGeometry(0.42, 0.24, 0.26), mat('#8b95a5', { roughness: 1 }), { x: 0, y: FLOOR + 0.1, z: 0.24, shadow: false });
  const links = new THREE.InstancedMesh(new THREE.TorusGeometry(0.036, 0.0115, 6, 14).scale(1, 1.45, 1), mat('#3b4657', { roughness: 0.5, metalness: 0.3 }), LINKS);
  links.frustumCulled = false;
  links.raycast = () => {};
  box.add(buoy, block, links, ...fish);
  const one = new THREE.Object3D(), foot = V(0, FLOOR + 0.24, 0.24), top = V(), low = V(), p = V(), d = V();
  Object.assign(g.userData, { buoy, links, foot, block });
  const line = new THREE.QuadraticBezierCurve3(foot, low, top);
  return g.userData.begin((t) => {
    const push = Math.sin(t * 0.75), x = SWING * Math.sign(push) * smooth(Math.abs(push), 0, 0.92);
    buoy.position.set(x, g.userData.water(x, t) - 0.02, 0.24);
    buoy.rotation.z = -x * 0.22 + Math.sin(t * 1.9) * 0.05;
    top.set(x + 0.02 * x, buoy.position.y - 0.08, 0.24);
    const slack = 1 - Math.abs(x) / SWING; // (it hangs in a bow while the buoy is near, and is straight when it pulls)
    low.copy(foot).lerp(top, 0.42);
    low.x += 0.3 * slack * (Math.cos(t * 0.75) > 0 ? 1 : -1) * smooth(Math.abs(Math.cos(t * 0.75)), 0, 0.4);
    low.y -= 0.1 * slack;
    for (let i = 0; i < LINKS; i++) {
      const u = (i + 0.5) / LINKS;
      line.getPoint(u, p); line.getTangent(u, d);
      one.position.copy(p);
      one.rotation.set(0, i % 2 ? Math.PI / 2 : 0.25, 0);
      one.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d));
      one.scale.setScalar(1);
      one.updateMatrix();
      links.setMatrixAt(i, one.matrix);
    }
    links.instanceMatrix.needsUpdate = true;
    fish.forEach((f, i) => {
      const a = t * (0.35 + i * 0.07) + i * 2.6, ahead = Math.cos(a);
      f.position.set(Math.sin(a) * 1.05, -0.12 - i * 0.24 + Math.sin(t * 1.4 + i) * 0.04, 0.12 + i * 0.03);
      f.rotation.y = ahead > 0 ? 0 : Math.PI;
      f.userData.parts.tail.rotation.y = Math.sin(t * 9 + i) * 0.5;
    });
  });
}

/** It gets dark, and the buoy flashes. The boat sees it and sails past. */
function lightOfTheBuoy() {
  const SEA = -0.3, g = stage({ level: SEA, night: true, draw: (c) => { disc(c, '#fff6cf', -1.1, 0.6, 0.15); disc(c, '#1b2d63', -1.03, 0.65, 0.13); } }), { box } = g.userData;
  const buoy = moving(makeChannelBuoy()), boat = moving(makeLittleBoat('#2563eb')), light = glow('#ffd34d', 1.7, 0), core = glow('#fff3b8', 0.7, 0);
  buoy.userData.lamp = buoy.userData.lamp.clone();
  buoy.traverse((o) => { if (o.isMesh && o.material.emissiveIntensity === 0.9) o.material = buoy.userData.lamp; });
  boat.userData.pane.color.set('#ffd76a');
  buoy.scale.setScalar(0.62);
  boat.scale.setScalar(0.62);
  box.add(buoy, boat, light, core);
  Object.assign(g.userData, { lamp: light, boat, buoy });
  return g.userData.begin((t) => {
    const k = (t % 2.4) / 2.4, on = bump(k, 0.12, 0.2, 0.5);
    buoy.position.set(0.55, g.userData.water(0.55, t), 0.2);
    buoy.rotation.z = Math.sin(t * 1.5) * 0.05;
    buoy.userData.lamp.emissiveIntensity = on * 3.5;
    buoy.userData.lamp.color.copy(LAMP_OFF).lerp(LAMP_ON, on);
    light.position.set(0.55 - buoy.rotation.z * 0.7, buoy.position.y + 0.71, 0.3);
    core.position.copy(light.position);
    light.material.opacity = on * 0.85;
    core.material.opacity = on;
    const x = -0.95 + 0.72 * smooth((t % 12) / 12, 0.02, 0.7) - 0.72 * smooth((t % 12) / 12, 0.84, 1);
    boat.position.set(x, g.userData.water(x, t), 0.32);
    boat.rotation.z = Math.sin(t * 1.8) * 0.05;
  });
}

/** She walks from the dry sand into the water, and it reaches only her knees. */
function kneeDeep() {
  const SEA = -0.26, slope = (x) => mix(-0.04, -0.78, smooth(x, -1.1, 1.3));
  const line = Array.from({ length: 25 }, (_, i) => { const x = -1.6 + (i / 24) * 3.2; return [x, slope(x)]; });
  const g = stage({ level: SEA, sand: line, draw: (c) => disc(c, '#fff3b0', 1.05, 0.62, 0.17) }), { box } = g.userData;
  const girl = moving(makeGirl()), boat = moving(makeLittleBoat('#ef4444')), fish = moving(makeFish());
  girl.scale.setScalar(0.36);
  boat.scale.setScalar(0.5);
  box.add(girl, boat, fish);
  Object.assign(g.userData, { girl, sand: slope, level: SEA });
  return g.userData.begin((t) => {
    const k = (t % 11) / 11, x = mix(-1.05, 0.03, smooth(k, 0.06, 0.4) - smooth(k, 0.74, 0.98)), walks = (k > 0.06 && k < 0.4) || (k > 0.74 && k < 0.98);
    girl.position.set(x, slope(x) + 0.01, 0.24);
    girl.rotation.y = walks ? (k < 0.5 ? 1.1 : -1.1) : 0.25;
    if (walks) girl.userData.walk(t * 0.6); else girl.userData.idle(t);
    boat.position.set(1.0, g.userData.water(1.0, t), 0.24);
    boat.rotation.z = Math.sin(t * 1.8) * 0.05;
    fish.position.set(0.95 + Math.sin(t * 0.6) * 0.32, -0.52, 0.34);
    fish.rotation.y = Math.cos(t * 0.6) > 0 ? 0 : Math.PI;
    fish.scale.setScalar(0.7);
    fish.userData.parts.tail.rotation.y = Math.sin(t * 9) * 0.5;
  });
}

/** A magnifying glass slides over the sand: under it are little stones of every colour and bits of shell. */
function grainsOfSand() {
  const g = stage({ draw: (c, { x, y }) => {
    c.fillStyle = grade(c, y, -y, ['#f9e6ae', '#ecce87']); c.fillRect(-x, -y, 2 * x, 2 * y);
    for (let i = 0; i < 900; i++) disc(c, ['#e2bf72', '#fff4d2', '#d7ae60', '#f3d793'][i % 4], -x + ((i * 0.7549) % 1) * 2 * x, -y + ((i * 0.5698) % 1) * 2 * y, 0.006 + (i % 3) * 0.003);
  } }), { box } = g.userData;
  const R = 0.58, glass = moving(new THREE.Group());
  const grains = paint(512, 512, (c, w) => {
    c.fillStyle = '#c9a25c'; c.fillRect(0, 0, w, w);
    const tones = ['#e9b872', '#f5e6c8', '#b98a5e', '#d98a72', '#8fa3ad', '#fff7e6', '#c5b3a0', '#e7cf95'];
    for (let i = 0; i < 150; i++) {
      const x = ((i * 0.7549) % 1) * w, y = ((i * 0.5698) % 1) * w, r = 22 + (i % 5) * 5, corners = 6 + (i % 3);
      c.fillStyle = tones[i % 8]; c.strokeStyle = 'rgba(92,62,24,0.45)'; c.lineWidth = 3;
      c.beginPath();
      for (let j = 0; j < corners; j++) { const a = (j / corners) * TAU + i, k = r * (0.82 + ((i * 7 + j * 5) % 4) * 0.09); c[j ? 'lineTo' : 'moveTo'](x + Math.cos(a) * k, y + Math.sin(a) * k * 0.86); }
      c.closePath(); c.fill(); c.stroke();
      disc(c, 'rgba(255,255,255,0.45)', x - r * 0.3, y - r * 0.32, r * 0.24, r * 0.14);
    }
    for (const [x, y, turn, color, edge] of [[170, 210, 0.4, '#ffc2d4', '#e8729f'], [350, 330, -0.7, '#fff1e2', '#e59a5b'], [330, 130, 2.2, '#e4d4ff', '#a78bfa']]) { // bits of shell
      c.save(); c.translate(x, y); c.rotate(turn);
      c.fillStyle = color; c.strokeStyle = edge; c.lineWidth = 5;
      c.beginPath(); c.moveTo(0, 42); c.arc(0, 0, 56, Math.PI * 1.12, Math.PI * 1.86); c.closePath(); c.fill(); c.stroke();
      for (const a of [1.3, 1.5, 1.68]) { c.beginPath(); c.moveTo(0, 42); c.lineTo(Math.cos(a * Math.PI) * 54, Math.sin(a * Math.PI) * 54); c.stroke(); }
      c.restore();
    }
  });
  const lens = moving(mesh(new THREE.CircleGeometry(R, 48), flat('#ffffff', { map: grains }), { shadow: false }));
  const shine = mesh(new THREE.RingGeometry(R * 0.78, R * 0.86, 24, 1, 1.9, 0.9), flat('#ffffff', { transparent: true, opacity: 0.6, depthWrite: false }), { z: 0.02, shadow: false });
  const wood = mat('#b4552d', { roughness: 0.5 });
  const handle = mesh(new THREE.CylinderGeometry(0.075, 0.06, 0.62, 16), wood, { x: 0.68, y: -0.68, z: 0.02, rz: Math.PI / 4, shadow: false });
  glass.add(lens, shine, mesh(new THREE.TorusGeometry(R, 0.055, 12, 56), mat('#f4b63f', { metalness: 0.3, roughness: 0.35 }), { z: 0.02, shadow: false }), handle);
  box.add(glass);
  Object.assign(g.userData, { lens, glass });
  return g.userData.begin((t) => {
    const k = smooth(t, 0.1, 1.5);
    glass.position.set(mix(0.75, -0.2, k) + Math.sin(t * 0.5) * 0.16 * k, mix(-0.35, 0.16, k) + Math.cos(t * 0.63) * 0.07 * k, 0.24);
    const near = mix(2.2, 0.9, smooth(t, 0.5, 2.4)); // (the grains grow under the glass)
    grains.wrapS = grains.wrapT = THREE.MirroredRepeatWrapping;
    grains.repeat.setScalar(near);
    grains.offset.set((1 - near) / 2 + glass.position.x * 0.22, (1 - near) / 2 + glass.position.y * 0.22);
  });
}

/** Sea water dries in the sun. The water goes, and white salt stays in the bowl. */
function saltStays() {
  const g = stage({ sand: -0.52, draw: (c) => { disc(c, 'rgba(255,240,150,0.5)', 0.95, 0.5, 0.36); disc(c, '#ffdf5e', 0.95, 0.5, 0.25); } }), { box } = g.userData;
  const R = 0.62, FOOT = -0.42;
  const bowl = new THREE.Group();
  bowl.add(mesh(new THREE.LatheGeometry([[0, 0], [0.42, 0.005], [0.6, 0.12], [0.72, 0.3], [0.76, 0.3], [0.65, 0.1], [0.45, -0.05], [0, -0.05]].map(([x, y]) => new THREE.Vector2(x, y)), 40), mat('#f7faff', { roughness: 0.35, side: THREE.DoubleSide }), { shadow: false }));
  at(bowl, -0.2, FOOT, 0);
  bowl.rotation.x = 0.42;
  bowl.scale.setScalar(1.15);
  const water = moving(mesh(new THREE.CircleGeometry(1, 40), flat('#3fb6e8', { transparent: true, opacity: 0.85 }), { rx: -Math.PI / 2, shadow: false }));
  const salt = moving(new THREE.Group()), crystal = new THREE.BoxGeometry(1, 1, 1);
  for (let i = 0; i < 34; i++) {
    const a = i * 2.4, far = 0.46 * Math.sqrt((i + 0.5) / 34), size = 0.035 + (i % 4) * 0.012;
    salt.add(mesh(crystal, mat('#ffffff', { roughness: 0.15, emissive: '#dfeaff', emissiveIntensity: 0.35 }), { x: Math.cos(a) * far, y: 0.02 + size / 2, z: Math.sin(a) * far, ry: i, rx: (i % 3) * 0.3, s: size, shadow: false }));
  }
  bowl.add(water, salt);
  const wisps = Array.from({ length: 5 }, (_, i) => { const w = glow('#ffffff', 0.2, 0); box.add(w); return w; });
  shallow(box).add(bowl);
  Object.assign(g.userData, { water, salt });
  return g.userData.begin((t) => {
    const k = (t % 10) / 10, gone = smooth(k, 0.1, 0.62);
    water.scale.setScalar(Math.max(0.001, mix(0.68, 0.2, gone) * (1 - smooth(k, 0.58, 0.66))));
    water.position.y = mix(0.23, 0.03, gone);
    salt.scale.set(1, smooth(k, 0.3, 0.66), 1);
    salt.visible = gone > 0.35;
    wisps.forEach((w, i) => {
      const up = (t * 0.35 + i / 5) % 1;
      w.position.set(-0.55 + i * 0.18 + Math.sin(t + i) * 0.04, -0.12 + up * 0.62, 0.3);
      w.material.opacity = Math.sin(up * Math.PI) * 0.4 * bump(k, 0.06, 0.2, 0.62);
    });
  });
}

/** On land a seal has no legs to walk on: it slides on its belly, a push at a time. */
function onItsBelly() {
  const FLOOR = -0.45, g = stage({ sand: FLOOR, level: null, draw: (c, { x, y }) => {
    c.fillStyle = grade(c, 0.02, -0.5, ['#5cc6e8', '#2ea6d6']); c.fillRect(-x, -y, 2 * x, y + 0.02);
    disc(c, '#fff3b0', -1.05, 0.62, 0.17);
  } }), { box } = g.userData;
  const seal = moving(makeSeal()), { head, flippers, tail } = seal.userData.parts;
  seal.scale.setScalar(0.62);
  box.add(seal);
  g.userData.seal = seal;
  const PUSH = 0.9, STEPS = 7;
  return g.userData.begin((t) => {
    const n = t / PUSH, whole = Math.floor(n), k = n - whole, trip = whole % (STEPS * 2 + 2), back = trip > STEPS;
    const done = back ? trip - STEPS - 1 : trip, slide = done >= STEPS ? 0 : smooth(k, 0.35, 0.9);
    const far = Math.min(STEPS, done + slide) / STEPS;
    const x = mix(-0.72, 0.72, back ? 1 - far : far);
    const turning = done === 0 && whole > 0 ? smooth(k, 0, 0.35) : 1;
    seal.position.set(x, FLOOR - 0.005, 0.24);
    seal.rotation.y = back ? Math.PI * turning : Math.PI * (whole > STEPS ? 1 - turning : 0);
    const heave = done >= STEPS ? 0 : bump(k, 0.02, 0.35, 0.9);
    seal.scale.set(0.62 * (1 - heave * 0.07), 0.62 * (1 + heave * 0.1), 0.62);
    head.rotation.z = -0.08 + heave * 0.22;
    flippers.forEach((f) => { f.rotation.z = -0.2 - heave * 0.5; });
    tail.rotation.z = heave * 0.25;
  });
}

/** The seal dives, bubbles rise, and it comes up again to breathe. */
function comesUpToBreathe() {
  const SEA = 0.32, FLOOR = -0.78, g = stage({ level: SEA, sand: FLOOR }), { box } = g.userData;
  const seal = moving(makeSeal({ swim: true })), { flippers, tail } = seal.userData.parts;
  seal.scale.setScalar(0.52);
  const weed = mat('#2f9e6b', { roughness: 1 });
  for (const [x, h] of [[-1.3, 0.5], [-1.18, 0.34], [1.2, 0.42], [1.32, 0.56]]) box.add(mesh(new THREE.ConeGeometry(0.04, h, 5), weed, { x, y: FLOOR + h / 2, z: 0.12, shadow: false }));
  const fish = [moving(makeFish()), moving(makeFish('#fb7185', '#ffe4e6'))];
  const bubbles = Array.from({ length: 7 }, () => { const b = moving(mesh(new THREE.SphereGeometry(0.03, 10, 8), flat('#e6fbff', { transparent: true, opacity: 0.75 }), { shadow: false })); box.add(b); return b; });
  const breath = [glow('#ffffff', 0.3, 0), glow('#ffffff', 0.24, 0)], ring = moving(mesh(new THREE.TorusGeometry(0.2, 0.012, 6, 30), flat('#ffffff', { transparent: true }), { rx: Math.PI / 2 - 0.25, shadow: false }));
  box.add(seal, ring, ...fish, ...breath);
  const EVERY = 10, UP = 0.3; // (the first part of each round it breathes at the surface)
  const path = new THREE.CatmullRomCurve3([V(-0.42, SEA - 0.27), V(-0.02, -0.2), V(0.45, -0.5), V(0.62, -0.42), V(0.42, -0.22), V(0.0, -0.3), V(-0.55, -0.45), V(-0.85, -0.25), V(-0.68, -0.02)], true, 'catmullrom', 0.5);
  Object.assign(g.userData, { seal, level: SEA, breathes: (t) => (t % EVERY) / EVERY < UP });
  const d = V(), p = V();
  return g.userData.begin((t) => {
    const k = (t % EVERY) / EVERY, swim = smooth(k, UP, 1), up = 1 - smooth(k, UP - 0.05, UP + 0.06) + smooth(k, 0.95, 1);
    path.getPointAt(swim % 1, p); path.getTangentAt(swim % 1, d);
    seal.position.set(p.x, p.y + (up > 0.5 ? g.userData.water(p.x, t) - SEA : 0), 0.24);
    const right = d.x >= 0 || up > 0.5, pitch = Math.atan2(d.y, Math.abs(d.x));
    seal.userData.turn = mix(seal.userData.turn ?? 0, right ? 0 : Math.PI, t < 0.05 ? 1 : 0.14);
    seal.rotation.set(0, seal.userData.turn, up > 0.5 ? mix(clamp(pitch, -1.1, 1.1), 0.72, up) : clamp(pitch, -1.1, 1.1), 'YXZ');
    tail.rotation.y = Math.sin(t * 6) * 0.45 * (1 - 0.7 * up);
    flippers.forEach((f, i) => { f.rotation.x = (i ? 1 : -1) * (0.35 + Math.sin(t * 3) * 0.25); });
    ring.position.set(p.x + 0.33, SEA + 0.01, 0.24);
    const puff = (t * 0.55) % 1;
    ring.visible = up > 0.6;
    ring.scale.setScalar(0.7 + puff * 0.8);
    ring.material.opacity = 0.7 * (1 - puff);
    breath.forEach((b, i) => {
      const q = (t * 0.55 + i * 0.35) % 1;
      b.position.set(p.x + 0.56 + q * 0.18, SEA + 0.17 + q * 0.22 + i * 0.03, 0.32);
      b.scale.setScalar(0.14 + q * 0.22);
      b.material.opacity = up > 0.6 ? Math.sin(q * Math.PI) * 0.6 : 0;
    });
    bubbles.forEach((b, i) => {
      const q = (t * 0.5 + i / 7) % 1;
      if (q < 0.04) b.userData.from = [p.x + d.x * 0.45, p.y + d.y * 0.45];
      const [x, y] = b.userData.from ?? [p.x, p.y];
      b.position.set(x + Math.sin(t * 4 + i) * 0.02, y + q * 0.75, 0.3);
      b.visible = up < 0.3 && b.position.y < SEA - 0.03;
      b.scale.setScalar(0.6 + (i % 3) * 0.35);
    });
    fish.forEach((f, i) => {
      const a = t * 0.4 + i * 3;
      f.position.set(Math.sin(a) * 1.1, FLOOR + 0.16 + i * 0.13, 0.1);
      f.rotation.y = Math.cos(a) > 0 ? 0 : Math.PI;
      f.scale.setScalar(0.7);
      f.userData.parts.tail.rotation.y = Math.sin(t * 9 + i) * 0.5;
    });
  });
}

const tower = ({ copy }, scale) => { const g = moving(copy('lighthouse')); g.scale.setScalar(scale); return g; };
/** The lamp of a copy of the lighthouse sits this high, in radii of the stop. */
export const LAMP_AT = 2.3;

/** Night: the light turns, and the boat follows it home to the harbour. */
function homeByTheLight(art) {
  const SEA = -0.42, SIZE = 0.46, X = -0.85, g = stage({ level: SEA, night: true }), { box } = g.userData;
  const house = tower(art, SIZE), boat = moving(makeLittleBoat('#ef4444')), light = glow('#ffe27a', 1.0, 0.8);
  house.position.set(X, SEA - 0.04, 0.2);
  boat.userData.pane.color.set('#ffd76a');
  boat.scale.setScalar(0.5);
  const lampY = SEA - 0.04 + LAMP_AT * SIZE;
  const beamShape = new THREE.BufferGeometry(); // (bright at the lamp, gone at the far end)
  beamShape.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.04, 0, 0, -0.04, 0, 2.3, -0.62, 0, 2.3, 0.2, 0], 3));
  beamShape.setAttribute('color', new THREE.Float32BufferAttribute([1, 0.93, 0.62, 0.85, 1, 0.93, 0.62, 0.85, 1, 0.93, 0.62, 0, 1, 0.93, 0.62, 0], 4));
  beamShape.setIndex([0, 1, 2, 0, 2, 3]);
  const beam = moving(mesh(beamShape, flat('#ffffff', { vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending }), { shadow: false }));
  beam.raycast = () => {};
  at(beam, X, lampY, 0.3); at(light, X, lampY, 0.32);
  box.add(house, boat, beam, light);
  Object.assign(g.userData, { boat, beam, home: X });
  return g.userData.begin((t) => {
    const turn = Math.cos(t * 1.1), k = (t % 12) / 12;
    beam.scale.x = turn > 0 ? Math.max(0.02, turn) : Math.min(-0.02, turn * 0.26); // (behind the tower it goes out of the picture)
    light.scale.setScalar(0.75 + 0.5 * (1 - Math.abs(turn)));
    const x = mix(1.05, -0.12, smooth(k, 0.03, 0.75)), fade = smooth(k, 0, 0.04) * (1 - smooth(k, 0.95, 1));
    boat.position.set(x, g.userData.water(x, t), 0.36);
    boat.rotation.set(0, Math.PI, Math.sin(t * 1.8) * 0.05);
    boat.scale.setScalar(Math.max(0.001, 0.5 * fade));
  });
}

/** Two lighthouses. The left one flashes once, the right one twice, over and over. */
export const FLASHES = { left: [0.5], right: [0.5, 1.15], every: 3.4, long: 0.5 };
function eachItsOwnWay(art) {
  const SEA = -0.5, SIZE = 0.42, g = stage({ level: SEA, night: true }), { box } = g.userData;
  const lamps = [[-0.78, FLASHES.left], [0.78, FLASHES.right]].map(([x, times]) => {
    const house = tower(art, SIZE), y = SEA - 0.04 + LAMP_AT * SIZE;
    at(house, x, SEA - 0.04, 0.2);
    house.traverse((o) => { if (o.isMesh && o.material.emissiveIntensity > 1) o.material = o.material.clone(); });
    let glass;
    house.traverse((o) => { if (o.isMesh && o.material.emissiveIntensity > 1) glass = o.material; });
    const wide = glow('#ffd34d', 2.0, 0), core = glow('#fff3b8', 0.85, 0);
    at(wide, x, y, 0.3); at(core, x, y, 0.32);
    box.add(house, wide, core);
    return { times, wide, core, glass };
  });
  g.userData.lamps = lamps.map(({ wide }) => wide);
  return g.userData.begin((t) => lamps.forEach(({ times, wide, core, glass }) => {
    const now = t % FLASHES.every, on = times.reduce((most, from) => Math.max(most, bump(now, from, from + 0.12, from + FLASHES.long)), 0);
    wide.material.opacity = on * 0.9;
    core.material.opacity = on;
    glass.emissiveIntensity = on * 3;
    glass.color.copy(LAMP_OFF).lerp(LAMP_ON, on);
  }));
}

/**
 * Why a lighthouse is tall. The sea bends away, so the light of a low tower goes over the boat. The tower grows, and its
 * light comes down to the boat. The bend is drawn far stronger than it is.
 */
export const BEND = { top: -0.3, curve: 0.36, tower: -1.0, boat: 1.02, eye: 0.13 };
export const seaBend = (x) => BEND.top - BEND.curve * x * x;
/** The steepest way down (a slope) that light from a lamp at height y can take and still pass over the sea: it touches it once. */
export function lowestSlope(y) {
  const half = 2 * BEND.curve * BEND.tower;
  return -half - Math.sqrt(Math.max(0, half * half + 4 * BEND.curve * (y - BEND.top)));
}
function tallTower(art) {
  const g = stage({ night: true, draw: (c, { x, y }) => {
    c.fillStyle = grade(c, BEND.top, -y, NIGHT.far); c.beginPath(); c.moveTo(-x, -y);
    for (let i = 0; i <= 60; i++) { const px = -x + (2 * x * i) / 60; c.lineTo(px, seaBend(px)); }
    c.lineTo(x, -y); c.fill();
  } }), { box } = g.userData;
  const bank = new THREE.Shape([[-1.6, -1.02], ...Array.from({ length: 41 }, (_, i) => { const x = -1.6 + i * 0.08; return [x, Math.max(-1.02, seaBend(x))]; }), [1.6, -1.02]].map(([x, y]) => new THREE.Vector2(x, y)));
  box.add(at(mesh(new THREE.ExtrudeGeometry(bank, { depth: 0.4, bevelEnabled: false }), mat('#2b5a9c', { roughness: 0.8 }), { shadow: false }), 0, 0, 0.02));
  const crest = new THREE.CatmullRomCurve3(Array.from({ length: 25 }, (_, i) => { const x = -1.36 + (i / 24) * 2.72; return V(x, seaBend(x), 0.42); }));
  box.add(mesh(new THREE.TubeGeometry(crest, 48, 0.012, 6), flat('#b9d2ff'), { shadow: false }));
  const FOOT = seaBend(BEND.tower), rock = mesh(new THREE.SphereGeometry(0.2, 18, 12), mat('#8d93a8', { roughness: 1 }), { x: BEND.tower, y: FOOT, z: 0.24, s: [1.3, 0.45, 0.9], shadow: false });
  const white = mat('#f8fafc', { roughness: 0.7 }), red = mat('#ef4444');
  const rings = Array.from({ length: 6 }, (_, i) => moving(mesh(new THREE.CylinderGeometry(0.1 - i * 0.007, 0.107 - i * 0.007, 1, 20), i % 2 ? red : white, { x: BEND.tower, z: 0.24, shadow: false })));
  const lamp = moving(new THREE.Group());
  lamp.add(mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.025, 18), mat('#475569'), { y: -0.06, shadow: false }),
    mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.1, 16), new THREE.MeshStandardMaterial({ color: '#fff4c0', emissive: '#ffd84a', emissiveIntensity: 2.4 }), { shadow: false }),
    mesh(new THREE.ConeGeometry(0.09, 0.09, 18), red, { y: 0.095, shadow: false }));
  const boat = moving(makeLittleBoat('#ef4444')), seen = glow('#ffe27a', 0.85, 0), shine = glow('#ffe27a', 0.6, 0.9);
  boat.scale.setScalar(0.4);
  const ray = moving(mesh(new THREE.PlaneGeometry(1, 0.05).translate(0.5, 0, 0), flat('#ffe98f', { transparent: true, opacity: 0.85, depthWrite: false }), { shadow: false }));
  ray.raycast = () => {};
  box.add(rock, ...rings, lamp, boat, ray, seen, shine);
  const BOAT = V(BEND.boat, seaBend(BEND.boat));
  Object.assign(g.userData, { height: (t) => mix(0.2, 1.12, smooth((t % 10) / 10, 0.28, 0.6)), sees: () => seen.material.opacity > 0.3, lamp, boat, ray });
  return g.userData.begin((t) => {
    const h = g.userData.height(t), y = FOOT + 0.05 + h;
    rings.forEach((ring, i) => { ring.scale.y = h / 6; ring.position.y = FOOT + 0.02 + (h / 6) * (i + 0.5); });
    lamp.position.set(BEND.tower, y, 0.24);
    boat.position.set(BOAT.x, BOAT.y + 0.045 + Math.sin(t * 1.8) * 0.008, 0.24);
    boat.rotation.set(0, Math.PI, 0.5 * Math.atan(2 * BEND.curve * BOAT.x) + Math.sin(t * 1.6) * 0.03);
    const wish = (BOAT.y + BEND.eye - y) / (BOAT.x - BEND.tower), slope = Math.max(wish, lowestSlope(y)), hits = slope === wish;
    const length = (hits ? BOAT.x - BEND.tower : 2.4) * Math.hypot(1, slope);
    ray.position.set(BEND.tower, y, 0.3);
    ray.rotation.z = Math.atan(slope);
    ray.scale.x = length;
    shine.position.set(BEND.tower, y, 0.3);
    seen.position.set(BOAT.x, BOAT.y + BEND.eye, 0.34);
    seen.material.opacity = hits ? 0.9 : 0;
    boat.userData.pane.color.set(hits ? '#fff2a8' : '#33436b');
  });
}

/** A gull circles, sees a fish near the surface, dips for it and flies up with it. */
function looksForFish() {
  const SEA = -0.22, g = stage({ level: SEA, draw: (c) => { disc(c, '#fff3b0', 1.1, 0.62, 0.17); } }), { box } = g.userData;
  const gull = moving(makeGull()), fish = moving(makeFish()), others = [moving(makeFish('#38bdf8', '#e0f2fe')), moving(makeFish('#fb7185', '#ffe4e6'))], { parts, pose } = gull.userData;
  const air = shallow(box);
  air.add(gull, fish);
  box.add(...others);
  const path = new THREE.CatmullRomCurve3([V(-0.85, 0.3), V(-0.45, 0.36), V(-0.1, 0.2), V(0.22, -0.13), V(0.6, 0.12), V(0.85, 0.34)]);
  const CATCH = 0.56, p = V(), d = V(), beak = V();
  Object.assign(g.userData, { gull, fish, level: SEA });
  return g.userData.begin((t) => {
    const k = (t % 8) / 8, go = smooth(k, 0.12, 0.8) , fade = smooth(k, 0, 0.05) * (1 - smooth(k, 0.94, 1));
    path.getPoint(go, p); path.getTangent(go, d);
    const pitch = Math.atan2(d.y, d.x), glide = go > 0.2 && go < CATCH;
    pose({ spread: true, flap: glide ? 0.35 + Math.sin(t * 3) * 0.06 : 0.12 + Math.sin(t * 9) * 0.5 });
    gull.scale.setScalar(Math.max(0.001, 0.62 * fade));
    gull.position.set(p.x, p.y - 0.26, 0);
    gull.rotation.set(0, -0.55, clamp(pitch, -0.75, 0.6) * smooth(go, 0.02, 0.2) * (1 - smooth(go, 0.85, 1)));
    parts.head.rotation.z = go < 0.2 ? -0.45 : 0;
    gull.updateMatrix(); parts.body.updateMatrix(); parts.head.updateMatrix();
    beak.set(0.44, -0.09, 0).applyMatrix4(parts.head.matrix).applyMatrix4(parts.body.matrix).applyMatrix4(gull.matrix);
    const caught = go >= CATCH;
    if (caught) { fish.position.copy(beak); fish.position.y -= 0.02; fish.rotation.set(0, 0, -0.5 + Math.sin(t * 14) * 0.2); }
    else { fish.position.set(0.32 + Math.sin(t * 1.3) * 0.05 * (1 - smooth(go, 0.4, CATCH)), SEA - 0.1, 0); fish.rotation.set(0, Math.PI, 0); }
    fish.scale.setScalar(Math.max(0.001, 0.62 * (caught ? fade : 1)));
    [fish, ...others].forEach((f, i) => { f.userData.parts.tail.rotation.y = Math.sin(t * 9 + i) * 0.5; });
    others.forEach((f, i) => { const a = t * 0.5 + i * 2.8; f.position.set(-0.3 + Math.sin(a) * 0.9, SEA - 0.32 - i * 0.18, 0.14); f.rotation.y = Math.cos(a) > 0 ? 0 : Math.PI; f.scale.setScalar(0.62); });
  });
}

/** The same gull flies, then walks over the sand, then swims. */
export const GULL_DOES = [['flies', 0, 0.33], ['walks', 0.36, 0.62], ['swims', 0.68, 1]];
function fliesWalksSwims() {
  const SEA = -0.36, slope = (x) => mix(-0.2, -0.82, smooth(x, -0.35, 0.75));
  const line = Array.from({ length: 25 }, (_, i) => { const x = -1.6 + (i / 24) * 3.2; return [x, slope(x)]; });
  const g = stage({ level: SEA, sand: line, draw: (c) => { for (const [x, y] of [[0.75, 0.6], [0.97, 0.66], [1.15, 0.58]]) disc(c, 'rgba(255,255,255,0.9)', x, y, 0.19, 0.11); } }), { box } = g.userData;
  const gull = moving(makeGull()), { parts, pose } = gull.userData;
  shallow(box).add(gull);
  Object.assign(g.userData, { gull, level: SEA, sand: slope });
  const SIZE = 0.66, EVERY = 12, air = new THREE.CatmullRomCurve3([V(0.9, 0.14), V(0.2, 0.24), V(-0.55, 0.16), V(-0.98, -0.02), V(-0.95, slope(-0.95))]);
  const p = V();
  return g.userData.begin((t) => {
    const k = (t % EVERY) / EVERY;
    gull.scale.setScalar(SIZE);
    parts.legs.forEach((l) => { l.rotation.z = 0; });
    parts.head.rotation.z = 0;
    if (k < 0.33) {
      const go = k / 0.33;
      air.getPoint(go, p);
      pose({ spread: true, flap: 0.1 + Math.sin(t * 9) * 0.5, legs: go > 0.8 });
      gull.position.copy(p);
      gull.rotation.set(0, Math.PI + 0.5, go > 0.8 ? 0.15 : 0);
      gull.scale.setScalar(SIZE * Math.max(0.001, smooth(go, 0, 0.1)));
      return;
    }
    const walk = smooth(k, 0.36, 0.62), swim = smooth(k, 0.66, 0.92);
    const x = mix(mix(-0.95, -0.02, walk), 0.95, swim), floats = smooth(x, -0.05, 0.16);
    const steps = k > 0.36 && k < 0.7 ? 1 : 0;
    pose({ legs: floats < 0.5 });
    parts.legs.forEach((l, i) => { l.rotation.z = Math.sin(t * 9 + i * Math.PI) * 0.5 * steps; });
    parts.head.position.x = 0.5 + Math.sin(t * 9) * 0.02 * steps * (1 - floats);
    gull.position.set(x, mix(slope(x) + 0.02, g.userData.water(x, t) - 0.19, floats), 0);
    gull.rotation.set(0, k < 0.38 ? mix(Math.PI + 0.5, TAU - 0.4, smooth(k, 0.33, 0.38)) : -0.4, Math.sin(t * 2) * 0.03 * floats);
    gull.scale.setScalar(SIZE * Math.max(0.001, 1 - smooth(k, 0.97, 1)));
  });
}

/** Two chicks beside their white parent: grey, with dark spots. */
function spottedChicks() {
  const FLOOR = -0.42, g = stage({ sand: FLOOR, draw: (c, { x, y }) => {
    c.fillStyle = grade(c, -0.05, -0.5, ['#5cc6e8', '#2ea6d6']); c.fillRect(-x, -y, 2 * x, y - 0.05);
    disc(c, '#fff3b0', 1.1, 0.62, 0.17);
  } }), { box } = g.userData;
  const parent = moving(makeGull()), chicks = [moving(makeChick()), moving(makeChick())];
  at(parent, -0.62, FLOOR + 0.02, 0.18, 1.02);
  parent.rotation.y = -0.35;
  const straw = mat('#b98b4e', { roughness: 1 });
  const nest = moving(new THREE.Group());
  for (let i = 0; i < 16; i++) nest.add(mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.42, 5), straw, { x: Math.cos(i * 0.8) * 0.12, y: (i % 3) * 0.024, z: Math.sin(i * 0.8) * 0.06, rz: Math.PI / 2 + ((i % 5) - 2) * 0.12, ry: i * 0.7, shadow: false }));
  at(nest, 0.98, FLOOR + 0.03, 0.2);
  box.add(parent, nest, ...chicks);
  Object.assign(g.userData, { parent, chicks });
  return g.userData.begin((t) => {
    chicks.forEach((c, i) => {
      const a = t * 0.7 + i * 2.2, x = i ? 0.98 : 0.3 + Math.sin(a) * 0.16, up = i ? 0.05 : Math.abs(Math.sin(t * 6)) * 0.018 * Math.abs(Math.cos(a));
      c.position.set(x, FLOOR + 0.005 + up, 0.27 - i * 0.05);
      c.scale.setScalar(i ? 0.82 : 0.95);
      c.rotation.y = i ? Math.PI + 0.5 + Math.sin(t * 0.5) * 0.2 : Math.cos(a) > 0 ? -0.5 : Math.PI + 0.5;
      c.userData.parts.head.rotation.z = Math.max(0, Math.sin(t * 1.6 + i * 2)) * 0.35;
    });
    parent.userData.parts.head.rotation.z = -0.2 + Math.sin(t * 0.8) * 0.12;
  });
}

const seaBed = (extra = {}) => stage({ level: 1.2, under: true, sand: -0.6, ...extra });
const weeds = (box, list) => list.forEach(([x, h, color = '#2f9e6b']) => box.add(mesh(new THREE.ConeGeometry(0.045, h, 5), mat(color, { roughness: 1 }), { x, y: -0.6 + h / 2, z: 0.08, rz: (x % 0.3) * 0.4, shadow: false })));

/** The crab looks at her the whole time, and goes to its side. */
function sideways() {
  const g = seaBed(), { box } = g.userData, crab = moving(makeCrab());
  weeds(box, [[-1.3, 0.7], [-1.16, 0.45], [1.18, 0.5], [1.32, 0.8]]);
  box.add(at(makeRock({ scale: 0.16, seed: 4 }), 0.5, -0.62, 0.08));
  crab.scale.setScalar(0.72);
  box.add(crab);
  g.userData.crab = crab;
  return g.userData.begin((t) => {
    const k = (t % 9) / 9, x = mix(-0.78, 0.78, smooth(k, 0.05, 0.45) - smooth(k, 0.55, 0.95));
    const goes = (k > 0.05 && k < 0.45) || (k > 0.55 && k < 0.95) ? 1 : 0;
    crab.position.set(x, -0.6, 0.27);
    crab.userData.step(t * 11, goes);
  });
}

/** Eight arms light up one after another, so she can count them. */
export const ARMS = { first: 1.2, each: 0.75, glow: '#fbbf24' };
function eightArms() {
  const g = seaBed(), { box } = g.userData, octopus = moving(makeOctopus()), { arms, head } = octopus.userData.parts;
  weeds(box, [[-1.34, 0.6], [1.34, 0.7]]);
  octopus.scale.setScalar(1.02);
  box.add(octopus);
  const plain = new THREE.Color('#a78bfa'), lit = new THREE.Color(ARMS.glow), skins = arms.map((a) => a.children[0].material);
  Object.assign(g.userData, { arms, skins });
  return g.userData.begin((t) => {
    const now = t % (ARMS.first + ARMS.each * 8 + 3);
    octopus.position.set(0, 0.16 + Math.sin(t * 1.2) * 0.02, 0.2);
    arms.forEach((arm, i) => {
      const since = now - ARMS.first - i * ARMS.each, on = smooth(since, 0, 0.2);
      skins[i].color.copy(plain).lerp(lit, on * (1 - smooth(now, ARMS.first + ARMS.each * 8 + 2, ARMS.first + ARMS.each * 8 + 2.6)));
      arm.rotation.z = Math.sin(t * 1.5 + i) * 0.025 + bump(since, 0, 0.2, 0.7) * 0.16 * Math.sign(i - 3.5);
    });
    head.rotation.z = Math.sin(t * 0.9) * 0.04;
  });
}

/** A coral close up: every small cup on its branches is an animal that opens its arms and catches food. */
function tinyAnimals() {
  const g = seaBed({ sand: -0.78 }), { box } = g.userData, stone = mat('#fb7185', { roughness: 0.8 }), tentacle = mat('#fff1c9', { roughness: 0.5 });
  const branch = (points, r) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(([x, y]) => V(x, y, 0.2))), 16, r, 12), stone, { shadow: false });
  box.add(branch([[0, -0.95], [-0.02, -0.5], [0.02, -0.1], [0, 0.18]], 0.17), branch([[-0.02, -0.55], [-0.35, -0.3], [-0.62, 0.02], [-0.7, 0.22]], 0.13), branch([[0.02, -0.45], [0.36, -0.2], [0.62, 0.02], [0.72, 0.26]], 0.13));
  const PLACES = [[0, 0.24, 0], [-0.72, 0.28, 0.12], [0.74, 0.32, -0.12], [-0.42, -0.02, 0.5], [0.4, 0.06, -0.5], [-0.2, -0.12, 0.35], [0.22, -0.1, -0.35], [-0.72, -0.06, 0.95], [0.72, -0.02, -0.95]], ARMS_EACH = 9;
  const cup = mat('#ff9fb0', { roughness: 0.6 }), mouth = mat('#c2415f');
  const polyps = PLACES.map(([x, y, lean]) => {
    const one = new THREE.Group();
    one.add(mesh(new THREE.CylinderGeometry(0.085, 0.07, 0.14, 14), cup, { shadow: false }), mesh(new THREE.SphereGeometry(0.05, 10, 8), mouth, { y: 0.06, s: [1, 0.4, 1], shadow: false }));
    at(one, x, y, 0.3);
    one.rotation.set(0.5, 0, lean);
    one.updateMatrix();
    return one;
  });
  const cups = new THREE.Group();
  cups.add(...polyps.map((one) => one.clone()));
  flatten(cups);
  const arms = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.009, 0.017, 0.17, 6).translate(0, 0.085, 0), tentacle, PLACES.length * ARMS_EACH);
  arms.frustumCulled = false;
  arms.raycast = () => {};
  box.add(cups, arms);
  const turn = new THREE.Object3D(), arm = new THREE.Object3D(), where = new THREE.Matrix4();
  turn.add(arm);
  const food = Array.from({ length: 12 }, () => { const f = moving(mesh(new THREE.SphereGeometry(0.013, 6, 5), flat('#fffbe0'), { shadow: false })); box.add(f); return f; });
  Object.assign(g.userData, { polyps, arms });
  return g.userData.begin((t) => {
    polyps.forEach((one, n) => {
      const open = 0.25 + 0.75 * smooth(t, 0.3 + n * 0.16, 1.3 + n * 0.16) * (0.72 + 0.28 * Math.sin(t * 1.1 + n * 1.9));
      for (let i = 0; i < ARMS_EACH; i++) {
        turn.rotation.y = (i / ARMS_EACH) * TAU;
        arm.position.set(0.066, 0.06, 0);
        arm.rotation.z = -1.15 * open + Math.sin(t * 2.2 + i + n) * 0.09;
        turn.updateMatrixWorld(true);
        arms.setMatrixAt(n * ARMS_EACH + i, where.multiplyMatrices(one.matrix, arm.matrixWorld));
      }
    });
    arms.instanceMatrix.needsUpdate = true;
    food.forEach((f, i) => {
      const q = (t * 0.07 + i / 12) % 1;
      f.position.set(-1.4 + q * 2.8, 0.35 + Math.sin(t * 0.8 + i * 2) * 0.32 - (i % 3) * 0.14, 0.36);
    });
  });
}

/** Big waves run against the wall. Behind it the water is calm, and the boat rests. */
export const WALL_AT = 0.28;
function behindTheWall() {
  const SEA = -0.22, FLOOR = -0.8;
  const wave = (x, t) => (x > WALL_AT ? 0.13 * Math.sin(x * 4.2 + t * 2.3) + 0.04 * Math.sin(x * 9 + t * 3.1) : 0.008 * Math.sin(x * 6 + t * 1.3));
  const g = stage({ level: SEA, sand: FLOOR, wave, draw: (c) => { for (const [x, y] of [[0.95, 0.62], [1.15, 0.68], [1.32, 0.6]]) disc(c, 'rgba(160,178,198,0.95)', x, y, 0.2, 0.12); disc(c, '#fff3b0', -1.05, 0.6, 0.16); } }), { box } = g.userData;
  const stones = [mat('#97a1ae', { roughness: 1 }), mat('#7f8a99', { roughness: 1 })];
  for (let row = 0; row < 5; row++) for (let i = 0; i < 6 - row; i++) {
    const s = 0.125; // (a bank of stones, wide at the bottom)
    box.add(mesh(new THREE.DodecahedronGeometry(s, 0), stones[(row + i) % 2], { x: WALL_AT + (i - (5 - row) / 2) * 0.155, y: FLOOR + 0.06 + row * 0.165, z: 0.24 + ((row * 3 + i) % 3 - 1) * 0.04, rx: i, ry: row + i * 2, s: [1, 0.92, 1.35], shadow: false }));
  }
  const boat = moving(makeLittleBoat('#f59e0b')), spray = Array.from({ length: 8 }, () => { const s = glow('#ffffff', 0.16, 0); box.add(s); return s; });
  boat.scale.setScalar(0.72);
  box.add(boat);
  Object.assign(g.userData, { boat, wave });
  return g.userData.begin((t) => {
    boat.position.set(-0.72, g.userData.water(-0.72, t), 0.24);
    boat.rotation.z = Math.sin(t * 1.2) * 0.012;
    spray.forEach((s, i) => {
      const q = (t * 0.73 + i * 0.04) % 1, a = 0.9 + (i / 7) * 1.1;
      s.position.set(WALL_AT + 0.3 + Math.cos(a) * q * 0.42, SEA + 0.08 + Math.sin(a) * q * 0.55 - q * q * 0.35, 0.36);
      s.material.opacity = Math.sin(Math.min(1, q * 1.6) * Math.PI) * 0.8;
    });
  });
}

/** Three boats, and the name of each appears on its board. */
export const BOAT_NAMES = [['KOT', '🐱', '#ef4444'], ['RYBKA', '🐟', '#2563eb'], ['FOKA', '🦭', '#f59e0b']];
function namesOfBoats() {
  const SEA = -0.3, g = stage({ level: SEA, draw: (c) => disc(c, '#fff3b0', 1.1, 0.64, 0.16) }), { box } = g.userData;
  const boats = BOAT_NAMES.map(([name, picture, color], i) => {
    const boat = moving(makeLittleBoat(color)), board = moving(new THREE.Group());
    boat.scale.setScalar(0.78);
    const map = paint(512, 224, (c, w, h) => {
      c.fillStyle = '#fffaf0'; c.fillRect(0, 0, w, h);
      c.strokeStyle = color; c.lineWidth = 18; c.strokeRect(9, 9, w - 18, h - 18);
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = '#272d5c'; c.font = `700 ${name.length > 4 ? 98 : 118}px Fredoka, sans-serif`;
      c.fillText(name, w * 0.62, h * 0.54);
      c.font = '110px "Apple Color Emoji", "Noto Color Emoji", sans-serif';
      c.fillText(picture, w * 0.19, h * 0.54);
    });
    board.add(mesh(new THREE.PlaneGeometry(0.86, 0.376), flat('#ffffff', { map }), { shadow: false }));
    box.add(boat, board);
    return { boat, board, x: (i - 1) * 0.94 };
  });
  g.userData.boats = boats;
  return g.userData.begin((t) => boats.forEach(({ boat, board, x }, i) => {
    boat.position.set(x, g.userData.water(x, t), 0.2);
    boat.rotation.z = Math.sin(t * 1.6 + i) * 0.04;
    const up = smooth(t, 0.5 + i * 0.8, 0.95 + i * 0.8);
    board.scale.setScalar(Math.max(0.001, up));
    board.position.set(x, 0.42 + Math.sin(t * 1.4 + i) * 0.015, 0.3);
  }));
}

/** The picture of each fact: [stop][index of its line in SEA_FACTS]. The seal at rest and the boats at rest are the stops themselves. */
export const SEA_SHOWS = {
  island: { 1: roundTheIsland, 2: shellsOnTheBeach, 3: farIsland },
  buoy: { 1: wayBetweenBuoys, 2: chainToTheBottom, 3: lightOfTheBuoy },
  shallows: { 1: kneeDeep, 2: grainsOfSand, 3: saltStays },
  seal: { 2: onItsBelly, 3: comesUpToBreathe },
  lighthouse: { 1: homeByTheLight, 2: eachItsOwnWay, 3: tallTower },
  gulls: { 1: looksForFish, 2: fliesWalksSwims, 3: spottedChicks },
  reef: { 1: sideways, 2: eightArms, 3: tinyAnimals },
  port: { 2: behindTheWall, 3: namesOfBoats },
};
