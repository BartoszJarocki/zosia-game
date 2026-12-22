import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, BoxGeometry, Mesh, InstancedMesh, Group, MeshBasicMaterial, DirectionalLight, WebGLRenderTarget, Vector3 } from 'three';
import { disposeScene, optimizeScene } from '../src/fx/optimize.js';
import { makeWater } from '../src/world/water.js';
import { labelTexture } from '../src/textures.js';
import { dust, fireworks } from '../src/fx/particles.js';

const noop = () => {};
const gradient = () => ({ addColorStop: noop });
globalThis.document = { createElement() {
  const canvas = { width: 0, height: 0 };
  const ctx = new Proxy({ createRadialGradient: gradient, createLinearGradient: gradient }, { get: (o, k) => o[k] ?? noop });
  canvas.getContext = () => ctx;
  return canvas;
} };

/** How many times each resource has been released, read when asked. */
function released(...resources) {
  const counts = resources.map(() => 0);
  resources.forEach((r, i) => r.addEventListener('dispose', () => counts[i]++));
  return () => counts;
}
const sceneOf = (...objects) => new Scene().add(...objects);

test('leaving a meadow releases each batch and preserves the shared blade geometry', () => {
  const scene = new Scene();
  const blade = new BoxGeometry();
  blade.userData.shared = true;
  const first = new InstancedMesh(blade, undefined, 2);
  const second = new InstancedMesh(blade, undefined, 4);
  const box = new Mesh(new BoxGeometry());
  scene.add(first, second, box);

  const released = [];
  for (const resource of [first, second, blade, box.geometry]) {
    resource.addEventListener('dispose', () => released.push(resource));
  }
  disposeScene(scene);
  assert.equal(released.length, 3);
  assert.ok(released.includes(first) && released.includes(second) && released.includes(box.geometry));
});

test('leaving a pond releases its colours and both ripple layers', () => {
  const { material } = makeWater();
  const counts = released(material.map, material.normalMap, material.clearcoatNormalMap);
  disposeScene(sceneOf(new Mesh(new BoxGeometry(), material)));
  assert.deepEqual(counts(), [1, 1, 1]);
});

test('a texture two places share is released with each and stays ready to draw again', () => {
  const tile = labelTexture('A');
  const counts = released(tile);
  const place = () => sceneOf(new Mesh(new BoxGeometry(), [new MeshBasicMaterial(), new MeshBasicMaterial({ map: tile })]));
  disposeScene(place());
  assert.equal(labelTexture('A'), tile);
  assert.ok(tile.image.width > 0 && tile.version > 0, 'its canvas is still there to upload');
  disposeScene(place());
  assert.deepEqual(counts(), [2]);
});

test('a picture rendered once keeps its render target texture', () => {
  const target = new WebGLRenderTarget(4, 4);
  const counts = released(target.texture);
  disposeScene(sceneOf(new Mesh(new BoxGeometry(), new MeshBasicMaterial({ map: target.texture }))));
  assert.deepEqual(counts(), [0]);
});

test('leaving a place releases the shadow map of its sun', () => {
  const sun = new DirectionalLight();
  sun.shadow.map = new WebGLRenderTarget(4, 4); // (as the renderer makes it at the first frame)
  const counts = released(sun.shadow.map);
  disposeScene(sceneOf(sun));
  assert.deepEqual(counts(), [1]);
});

test('parts merged into one leave nothing behind, though they were drawn before the merge', () => {
  const paint = new MeshBasicMaterial();
  const parts = [new Mesh(new BoxGeometry(), paint), new Mesh(new BoxGeometry(), paint)];
  const counts = released(...parts.map((p) => p.geometry));
  optimizeScene(sceneOf(new Group().add(...parts)));
  assert.ok(parts.every((p) => !p.parent), 'they were merged');
  assert.deepEqual(counts(), [1, 1]);
});

test('parts baked inside a moving group leave nothing behind either', () => {
  const paint = new MeshBasicMaterial();
  const parts = [new Mesh(new BoxGeometry(), paint), new Mesh(new BoxGeometry(), paint)];
  const street = new Group().add(...parts);
  street.userData.bakeInside = true;
  const counts = released(...parts.map((p) => p.geometry));
  optimizeScene(sceneOf(street));
  assert.ok(parts.every((p) => !p.parent), 'they were merged');
  assert.deepEqual(counts(), [1, 1]);
});

test('however many dust puffs and fireworks play, they leave nothing new on the GPU', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const ticks = new Set();
  const stage = { alive: true, scene: new Scene(), onUpdate(fn) { ticks.add(fn); return () => ticks.delete(fn); } };
  const show = () => {
    dust(stage, new Vector3());
    fireworks(stage, new Vector3(), { bursts: 1 });
    t.mock.timers.tick(1000);
    const meshes = [...stage.scene.children];
    let freed = 0;
    meshes.filter((m) => m.isInstancedMesh).forEach((m) => m.addEventListener('dispose', () => freed++));
    for (let i = 0; i < 50; i++) ticks.forEach((fn) => fn(0.05));
    assert.equal(stage.scene.children.length, 0, 'they faded');
    assert.equal(freed, 1, 'the burst gave its buffers back');
    return new Set(meshes.map((m) => m.geometry));
  };
  assert.deepEqual([...show()], [...show()], 'the same two balls each time');
});
