// The little stage a fact is shown on: a white frame seen from the side, with a painted back and room for things that move.
// The bay (sea-facts.js) and the island (island-facts.js) both use it, so on every map a picture in this frame means "look, it is true".
import * as THREE from 'three';
import { mat, mesh } from '../models.js';
import { mergeModel } from '../fx/optimize.js';
import { paint } from './space-art.js';

export const TAU = Math.PI * 2;
export const mix = THREE.MathUtils.lerp, smooth = THREE.MathUtils.smoothstep, clamp = THREE.MathUtils.clamp;
export const bump = (t, from, top, to) => smooth(t, from, top) * (1 - smooth(t, top, to));
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const moving = (o) => { o.userData.dynamic = true; return o; };
export const flat = (color, opts = {}) => new THREE.MeshBasicMaterial({ color, ...opts });
export const at = (o, x, y, z = 0, scale) => { o.position.set(x, y, z); if (scale) o.scale.setScalar(scale); return o; };

// ---------- the stage ----------
/** The frame's outer size, and the opening things are seen through. The back is a little wider than the opening, since it stands farther away. */
export const FRAME = { width: 3.24, height: 2.08, open: { x: 1.5, y: 0.92 }, depth: 0.5 };
export const DAY = { sky: ['#8fd3f7', '#dff5ff'], far: ['#6cd0ea', '#2ea6d6', '#0f6da6'], near: [['#ffffff', 0.95], ['#8fe6f5', 0.34], ['#1590cb', 0.5]], sand: ['#f8e3a8', '#e6c67b'] };
export const NIGHT = { sky: ['#0d1c4a', '#38508f'], far: ['#27508e', '#1a3b75', '#0f2856'], near: [['#b9d2ff', 0.7], ['#3f6cb5', 0.42], ['#12306a', 0.62]], sand: ['#8b8aa6', '#6b6a8a'] };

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
export const grade = (c, from, to, colors) => {
  const g = c.createLinearGradient(0, from, 0, to);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
};
export const disc = (c, color, x, y, rx, ry = rx) => { c.fillStyle = color; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill(); };

const RIM = () => {
  const { width, height, open } = FRAME;
  const ring = rounded(new THREE.Shape(), width / 2, height / 2, 0.24);
  ring.holes.push(rounded(new THREE.Path(), open.x, open.y, 0.16));
  return mesh(new THREE.ExtrudeGeometry(ring, { depth: 0.05, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 8 }), flat('#ffffff'), { shadow: false });
};

/**
 * A stage. level: how high the water stands (null: none). sand: how high the bottom lies, a number or a line [[x, y], ...].
 * ground: its colour, where it is not sand.
 * wave(x, t): how the surface moves. Its things stand between the back (z 0) and the frame (z 0.5).
 */
export function stage({ level = null, sand = null, ground = null, night = false, wave = (x, t) => 0.018 * Math.sin(x * 5 + t * 1.6) + 0.01 * Math.sin(x * 11 - t * 2.3), under = false, draw } = {}) {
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
    box.add(at(mesh(bank, mat(ground ?? look.sand[0], { roughness: 1 }), { shadow: false }), 0, 0, 0.005));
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
  g.userData.begin = (move) => { box.traverse((o) => { o.castShadow = o.receiveShadow = false; }); mergeModel(box); g.userData.move = (t) => { flow(t); move(t); }; return g; };
  return g;
}

let halo;
/** A soft light. It lies over things, so a lamp can shine without lighting the scene. */
export function glow(color, size, opacity = 0.9) {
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
export const shallow = (box) => { const g = moving(new THREE.Group()); g.position.z = 0.24; g.scale.z = 0.28; box.add(g); return g; };
