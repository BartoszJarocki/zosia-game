import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, BoxGeometry, Mesh, InstancedMesh } from 'three';
import { disposeScene } from '../src/fx/optimize.js';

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
