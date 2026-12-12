import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { sparkle } from '../../src/fx/particles.js';
import { disposeScene } from '../../src/fx/optimize.js';

function stage() {
  const updates = new Set();
  return {
    scene: new THREE.Scene(),
    cameraPosition: new THREE.Vector3(2, 4, 12),
    onUpdate(fn) { updates.add(fn); return () => updates.delete(fn); },
    advance(dt) { for (const fn of updates) fn(dt); },
  };
}

test('a burst starts at the reward, keeps its bright palette and spins toward the camera', (t) => {
  t.mock.method(Math, 'random', () => 0.75);
  const s = stage(), at = new THREE.Vector3(-3, 1, 0);
  sparkle(s, at, { count: 26, colors: ['#ff0000', '#00ff00'] });
  assert.equal(s.scene.children.length, 1);
  const [stars] = s.scene.children;
  assert.equal(stars.count, 26);
  const matrix = new THREE.Matrix4(), color = new THREE.Color();
  for (let i = 0; i < stars.count; i++) {
    stars.getMatrixAt(i, matrix);
    assert.deepEqual(new THREE.Vector3().setFromMatrixPosition(matrix), at);
    stars.getColorAt(i, color);
    color.multiply(stars.material.color);
    assert.ok(i % 2 ? color.g > 1 && color.r === 0 : color.r > 1 && color.g === 0);
  }

  const spin = () => {
    stars.getMatrixAt(0, matrix);
    const pos = new THREE.Vector3(), q = new THREE.Quaternion();
    matrix.decompose(pos, q, new THREE.Vector3());
    assert.ok(pos.y > at.y);
    const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    assert.ok(normal.distanceTo(s.cameraPosition.clone().sub(pos).normalize()) < 1e-6);
    const facing = new THREE.Object3D();
    facing.position.copy(pos);
    facing.lookAt(s.cameraPosition);
    return q.angleTo(facing.quaternion);
  };
  s.advance(0.1);
  const angle = spin();
  assert.ok(angle > 0.01);
  s.cameraPosition.x += 3;
  s.advance(0.1);
  assert.ok(Math.abs(spin() - 2 * angle) < 1e-5);
});

test('overlapping bursts release their own buffers on expiry or scene exit', () => {
  const s = stage();
  sparkle(s, new THREE.Vector3(), { life: 0.5 });
  sparkle(s, new THREE.Vector3(), { life: 1 });
  const [first, second] = s.scene.children;
  const released = [];
  for (const obj of [first, second, first.geometry]) obj.addEventListener('dispose', () => released.push(obj.uuid));
  s.advance(0.5);
  assert.deepEqual(s.scene.children.map(obj => obj.uuid), [second.uuid]);
  s.advance(0.1);
  assert.deepEqual(released, [first.uuid]);
  disposeScene(s.scene);
  assert.deepEqual(released, [first.uuid, second.uuid]);
});
