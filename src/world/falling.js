// What falls on the island: snow in winter, leaves from the trees in autumn. One drawing, moved on the GPU.
import * as THREE from 'three';
import { windTime } from './nature.js';

const LEAF = ['#e8a33a', '#d9622b', '#c8452f', '#e7c23f'];

/** from: [x, z, spread, height] of each thing it falls from. color(i), size (of 1 unit), speed: units a second. */
function falling(n, { from, color, size, speed, flat }) {
  const start = new Float32Array(n * 3), fall = new Float32Array(n * 3), colors = new Float32Array(n * 3), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const [x, z, wide, high] = from[i % from.length], a = i * 2.39996, r = Math.sqrt((i * 0.7549) % 1) * wide;
    start.set([x + Math.cos(a) * r, high, z + Math.sin(a) * r], i * 3);
    fall.set([(i * 0.5698) % 1, speed * (0.75 + ((i * 0.319) % 1) * 0.5), i * 1.7], i * 3); // [how far down it begins, speed, its own sway]
    c.set(color(i)).toArray(colors, i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(start, 3));
  geo.setAttribute('fall', new THREE.BufferAttribute(fall, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const points = new THREE.Points(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: windTime, size: { value: size }, tall: { value: 1 }, flat_: { value: flat } },
    vertexShader: `attribute vec3 fall; attribute vec3 color; uniform float uTime, size, tall; varying vec3 vC; varying float vA, vTurn;
      void main(){
        float down = mod(fall.x * position.y + uTime * fall.y, position.y);
        vec3 p = vec3(position.x + sin(uTime * 0.9 + fall.z) * 0.45, position.y - down, position.z + cos(uTime * 0.7 + fall.z) * 0.3);
        vC = color; vTurn = uTime * 1.6 + fall.z;
        vA = smoothstep(0.0, 0.12, down / position.y) * smoothstep(0.0, 0.25, p.y);
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(p, 1.0);
        gl_PointSize = size * tall * projectionMatrix[1][1] * 0.5 / gl_Position.w;
      }`,
    fragmentShader: `uniform float flat_; varying vec3 vC; varying float vA, vTurn;
      void main(){
        vec2 q = gl_PointCoord - 0.5;
        q = mat2(cos(vTurn), sin(vTurn), -sin(vTurn), cos(vTurn)) * q;
        q.y *= 1.0 + flat_;
        float a = 1.0 - smoothstep(0.36, 0.5, length(q));
        if (a * vA < 0.02) discard;
        gl_FragColor = vec4(vC, a * vA);
        #include <colorspace_fragment>
      }`,
  }));
  points.frustumCulled = false;
  points.raycast = () => {};
  points.renderOrder = 3;
  points.userData.dynamic = true;
  points.onBeforeRender = (renderer) => { points.material.uniforms.tall.value = renderer.getRenderTarget()?.height ?? renderer.domElement.height; };
  return points;
}

/** detail: 0 … 1 (graphics tier). trees: [x, z, spread, height] of those with leaves. Null when nothing falls. */
export function makeFalling(season, { detail = 1, trees = [] } = {}) {
  if (season === 'winter') return falling(Math.round(260 + 340 * detail), { from: [[0, 0, 27, 15]], color: () => '#ffffff', size: 0.24, speed: 1.5, flat: 0 });
  if (season === 'autumn' && trees.length) return falling(trees.length * 7, { from: trees, color: (i) => LEAF[(i * 7) % LEAF.length], size: 0.42, speed: 0.6, flat: 0.8 });
  return null;
}
