import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { makeGirl, makePup } from '../src/characters.js';
import { makeTruck, seatRiders } from '../src/models.js';
import { optimizeScene } from '../src/fx/optimize.js';

const noop = () => {};
globalThis.document = { createElement: () => ({ getContext: () => new Proxy({}, { get: () => noop }) }) };

function riders(options) {
  const truck = makeTruck();
  const girl = makeGirl(undefined, options);
  const pup = makePup(options);
  seatRiders(truck, girl, pup);
  const scene = new THREE.Scene();
  scene.add(truck);
  optimizeScene(scene);
  return [girl, pup];
}

function submissions(who) {
  let draws = 0, triangles = 0;
  who.traverseVisible((o) => {
    if (!o.isMesh) return;
    const passes = o.castShadow ? 2 : 1;
    draws += passes;
    triangles += passes * (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3;
  });
  return { draws, triangles };
}

test('each seated rider needs fewer draws and triangles including the sun shadow pass', () => {
  const full = riders().map(submissions);
  riders({ seated: true }).map(submissions).forEach(({ draws, triangles }, i) => {
    assert.ok(draws < full[i].draws);
    assert.ok(triangles < full[i].triangles);
  });
});

test('both riders can turn to look, smile and close their eyes as the girl cheers', () => {
  const [girl, pup] = riders({ seated: true });
  for (const who of [girl, pup]) {
    const { parts, lookAt, idle, setHappy, cheer } = who.userData;
    const eyes = [];
    who.traverse((o) => { if (o.userData.inner) eyes.push(o.userData); });
    assert.equal(eyes.length, 2);
    idle(0);
    assert.ok(eyes.every((e) => e.inner.visible && !e.closed.visible));
    const head = parts.head.getWorldPosition(new THREE.Vector3());
    lookAt(head.add(new THREE.Vector3(2, 0, 1)));
    setHappy();
    for (let i = 1; i <= 5; i++) (who === girl ? cheer : idle)(i / 60);
    assert.ok(parts.head.rotation.y > 0);
    assert.ok(eyes.every((e) => !e.inner.visible && e.closed.visible));
  }
  assert.ok(girl.userData.parts.arms.every((a) => Math.abs(a.rotation.z) > Math.PI / 2));
});
