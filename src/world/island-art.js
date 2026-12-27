// What the pictures of the island's facts share (island-facts.js, island-facts-more.js): small parts, weather, a branch with a nest.
import * as THREE from 'three';
import { mat, mesh } from '../models.js';
import { TAU, mix, bump, moving, flat, at, disc } from './fact-stage.js';
import { ball, rod } from './sea-life.js';

export const GRASS = '#74c95c';
export const part = (geo, material, opts) => mesh(geo, material, { shadow: false, ...opts });
export const sunny = (c) => { disc(c, 'rgba(255,240,150,0.45)', 1.12, 0.6, 0.27); disc(c, '#ffe978', 1.12, 0.6, 0.18); };
export const meadow = (c, y = -0.35) => { disc(c, '#a9dea0', -0.95, y - 0.32, 1.1, 0.5); disc(c, '#97d58c', 0.85, y - 0.4, 1.3, 0.55); };
export const pop = (o, k, size = 1) => { o.visible = k > 0.002; o.scale.setScalar(Math.max(0.001, k * size)); };

/** White lines of wind that run from left to right. move(t, strong): how hard it blows, 0 to 1. */
export function wind(box, n = 5, { y = 0.25, spread = 0.95, z = 0.42 } = {}) {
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

/** A branch from the right, with leaves. A nest stands on it at NEST. */
export const branch = (box) => {
  const wood = mat('#8a5a3a', { roughness: 0.9 }), leaf = mat('#4aa651', { roughness: 0.8 });
  box.add(rod([1.7, -0.72, 0.18], [0.1, -0.5, 0.2], 0.09, wood, 12), rod([0.5, -0.56, 0.2], [-0.62, -0.38, 0.2], 0.05, wood, 10), rod([0.7, -0.58, 0.2], [1.02, -0.02, 0.18], 0.045, wood, 8));
  for (const [x, y, rz] of [[1.0, 0.1, 0.9], [1.24, 0.02, -0.3], [0.86, -0.02, 2.2], [-0.72, -0.3, 0.6], [-0.75, -0.46, -0.4], [1.36, -0.5, 0.5]]) box.add(part(ball(0.16, 14), leaf, { x, y, z: 0.12, s: [1.3, 0.55, 0.14], rz }));
};
export const treetop = (c, { x, y }) => { sunny(c); for (const [a, b, r] of [[-1.3, -0.95, 0.6], [-0.4, -1.1, 0.55], [0.6, -1.05, 0.6], [1.5, -0.9, 0.6]]) disc(c, '#a9dea0', a, b, r); };
export const NEST = [0.32, -0.47, 0.24];

/** n drops that fall. move(t, strong, dx): how hard it rains, 0 to 1. */
export function drops(box, n, { from, to, x: [x0, x1], size = 0.02 }) {
  const water = flat('#3f9fe0'), geo = ball(size, 8);
  const all = Array.from({ length: n }, () => { const d = moving(part(geo, water, { s: [0.75, 1.9, 0.75] })); box.add(d); return d; });
  return (t, strong, dx = 0) => all.forEach((d, i) => {
    const k = (t * 1.25 + ((Math.sin(i * 12.99) * 43758.5) % 1) + 1) % 1, x = mix(x0, x1, (i * 0.7549) % 1);
    d.visible = i / n < strong;
    at(d, x + dx, mix(from, to, k), 0.2 + (i % 3) * 0.08);
  });
}
/** One soft colour for a whole cloud, that can grow dark. */
export const grey = (cloud) => { const tone = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 1, emissive: '#dfefff', emissiveIntensity: 0.3 }); cloud.traverse((o) => { if (o.isMesh) o.material = tone; }); return tone; };

/** An apple, 2 high, with a skin that can ripen. */
export function makeApple(skin) {
  const apple = moving(new THREE.Group());
  apple.add(part(new THREE.LatheGeometry(new THREE.SplineCurve([[0, -0.78], [0.26, -0.88], [0.56, -0.78], [0.86, -0.36], [0.98, 0.18], [0.86, 0.62], [0.52, 0.9], [0.2, 0.84], [0, 0.72]].map(([x, y]) => new THREE.Vector2(x, y))).getPoints(40), 40), skin));
  apple.add(part(ball(0.12, 10), flat('#ffffff', { transparent: true, opacity: 0.65 }), { x: -0.42, y: 0.38, z: 0.74, s: [1, 1.5, 0.4], rz: -0.4 }));
  return apple;
}
