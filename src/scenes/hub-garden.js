// The letter garden, on the lawn by Kitty Park: one flower for every letter she knows by its name (adventure/rewards.js
// growGarden). Each letter has its own spot, in the order of the alphabet, so a flower is always where it was; it never
// goes away again. From the home camera the flowers stand closer than a finger, so the first tap only brings her near.
// There a tap says the letter with its word and shows both ("Be jak banan!"); the next tap, its other word. A tap beside
// the garden, or a while without one, takes her back.
import * as THREE from 'three';
import { animate, ease, camera } from '../engine.js';
import { mat, mesh } from '../models.js';
import { say, sfx } from '../audio.js';
import { glyphTexture, pictureTexture } from '../textures.js';
import { paintWhole } from '../fx/optimize.js';
import { letterWord, showLetter, wordChoices } from '../config.js';
import { T } from '../lang/pl.js';
import { FRAME, at, disc, moving, smooth, stage } from '../world/fact-stage.js';
import { ball, rod } from '../world/sea-life.js';

// between the roads to Kitty Park and the post office, clear of both and of every star: [z, x of the first, letters]
const ROWS = [[-4.5, -11, 'ABCD'], [-3.5, -11.5, 'EFGHIJ'], [-2.5, -9, 'KLMNO'], [-1.5, -7.5, 'PRST'], [-0.5, -6, 'UW'], [0.5, -4.5, 'Z']];
/** { A: [x, z], … }: where each letter's flower stands. */
export const GARDEN_SPOTS = Object.freeze(Object.fromEntries(ROWS.flatMap(([z, x, row]) => [...row].map((l, i) => [l, [x + i, z]]))));
const COLORS = ['#f472b6', '#a78bfa', '#fb923c', '#38bdf8', '#facc15', '#f87171'];
const colorOf = (l) => COLORS[Object.keys(GARDEN_SPOTS).indexOf(l) % COLORS.length];
const HIGH = 0.95, HEART = 0.35, CELLS = 5; // (the hearts' letters are one picture of 5 × 5)

/** Many parts painted into one shape, to be drawn once for every flower. */
function shape(...parts) {
  const g = new THREE.Group();
  g.add(...parts);
  paintWhole(g);
  return g.children[0].geometry;
}

function heartsTexture(letters) {
  const S = 128, c = document.createElement('canvas');
  c.width = c.height = S * CELLS;
  const g = c.getContext('2d');
  g.fillStyle = '#fffbe8';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#1f2a5a';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `700 ${S * 0.82}px "Fredoka", "Arial Rounded MT Bold", "Helvetica Neue", Arial, sans-serif`;
  letters.forEach((l, i) => g.fillText(showLetter(l), (i % CELLS + 0.5) * S, (Math.floor(i / CELLS) + 0.54) * S));
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** The flowers of these letters in three drawings. userData.pose(letter, { grow, nod }): how far it has grown, 0 to 1, and its head's swing. */
export function makeGarden(letters) {
  const n = letters.length, g = moving(new THREE.Group()), green = mat('#3f9b46', { roughness: 0.8 });
  const part = (geo, m, o) => mesh(geo, m, { shadow: false, ...o });
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
  const stems = new THREE.InstancedMesh(shape(
    part(ball(0.36, 12), mat('#8a5a35', { roughness: 1 }), { y: 0.03, s: [1, 0.28, 0.8] }), rod([0, 0, 0], [0, HIGH, 0], 0.045, green, 6),
    ...[-1, 1].map((side) => part(ball(0.2, 10), green, { x: side * 0.19, y: 0.3 + side * 0.05, s: [1, 0.32, 0.5], rz: side * 0.6 }))), paint, n);
  const white = mat('#ffffff', { roughness: 0.6 }), petals = new THREE.InstancedMesh(shape(...Array.from({ length: 9 }, (_, i) => {
    const a = (i / 9) * Math.PI * 2;
    return part(ball(0.17, 10), white, { x: Math.cos(a) * 0.35, y: Math.sin(a) * 0.35, s: [1.05, 0.78, 0.4], rz: a });
  })), paint, n);
  const disk = new THREE.CircleGeometry(HEART, 20), count = disk.attributes.position.count;
  const pos = new Float32Array(n * count * 3), nor = new Float32Array(n * count * 3), uv = new Float32Array(n * count * 2), index = [];
  letters.forEach((l, i) => {
    for (let v = 0; v < count; v++) uv.set([(i % CELLS + disk.attributes.uv.getX(v)) / CELLS, 1 - (Math.floor(i / CELLS) + 1 - disk.attributes.uv.getY(v)) / CELLS], (i * count + v) * 2);
    for (const k of disk.index.array) index.push(i * count + k);
    petals.setColorAt(i, new THREE.Color(colorOf(l)));
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(index);
  const hearts = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: heartsTexture(letters), roughness: 0.9 }));
  for (const m of [stems, petals, hearts]) { m.frustumCulled = false; m.raycast = () => {}; g.add(moving(m)); }
  const stand = new THREE.Object3D(), p = new THREE.Vector3(), face = new THREE.Vector3();
  g.userData.pose = (letter, { grow = 1, nod = 0 } = {}) => {
    const i = letters.indexOf(letter), [x, z] = GARDEN_SPOTS[letter], up = Math.max(0.001, grow);
    stand.position.set(x, 0.05, z);
    stand.rotation.set(0, 0, 0);
    stand.scale.setScalar(up);
    stand.updateMatrix();
    stems.setMatrixAt(i, stand.matrix);
    stand.position.y += HIGH * up;
    stand.rotation.set(-0.62, 0, Math.sin(nod * Math.PI * 4) * 0.25 * (1 - nod)); // (it looks up at her)
    stand.scale.setScalar(up * (1 + Math.sin(nod * Math.PI) * 0.4));
    stand.updateMatrix();
    petals.setMatrixAt(i, stand.matrix);
    face.set(0, 0, 1).transformDirection(stand.matrix);
    for (let v = 0; v < count; v++) {
      p.fromBufferAttribute(disk.attributes.position, v).setZ(0.09).applyMatrix4(stand.matrix).toArray(pos, (i * count + v) * 3);
      face.toArray(nor, (i * count + v) * 3);
    }
    stems.instanceMatrix.needsUpdate = petals.instanceMatrix.needsUpdate = geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true;
  };
  letters.forEach((l) => g.userData.pose(l));
  return g;
}

/** The picture a flower opens: its letter, then the thing that starts with it. */
export function letterPicture(letter, emoji) {
  const g = stage({ sand: -0.62, ground: '#74c95c', draw: (c) => { disc(c, '#a9dea0', -0.95, -0.7, 1.1, 0.5); disc(c, '#97d58c', 0.85, -0.78, 1.3, 0.55); } });
  const card = (map, x) => at(moving(new THREE.Mesh(new THREE.PlaneGeometry(1.16, 1.16), new THREE.MeshBasicMaterial({ map, transparent: true }))), x, 0.04, FRAME.depth - 0.14);
  const sign = card(glyphTexture(showLetter(letter), { bg: colorOf(letter) }), -0.7), thing = card(pictureTexture(emoji, '#fff4d6'), 0.7);
  g.userData.box.add(sign, thing);
  Object.assign(g.userData, { sign, thing, lasts: 4 });
  return g.userData.begin((t) => {
    const k = smooth(t, 0.55, 0.95);
    thing.visible = k > 0.002;
    thing.scale.setScalar(Math.max(0.001, k));
    sign.rotation.z = Math.sin(t * 1.6) * 0.03;
    thing.rotation.z = Math.sin(t * 2.2) * 0.05;
  });
}

const HEAD = HIGH + 0.05, TAP = 0.44; // (a flower answers from its own head only: a taller box would hide the one behind it)
const AWAY = 9; // seconds without a tap, once the picture has gone

/**
 * Where the camera stands to see these letters large: every flower below the picture (PICTURE_H of the screen's height at
 * the top, scenes/hub-living.js) and off the edges. toward: the direction the home camera looks from.
 */
export function nearView(letters, [W, H], toward, top) {
  const eye = new THREE.PerspectiveCamera(camera.fov, W / H, 0.1, 100), dir = toward.clone().normalize(), p = new THREE.Vector3();
  const spots = letters.map((l) => GARDEN_SPOTS[l]), look = new THREE.Vector3(), up = new THREE.Vector3();
  const box = () => {
    const b = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
    for (const [x, z] of spots) for (const [dx, y] of [[-0.6, 0], [0.6, 0], [0, HEAD + 0.6]]) {
      p.set(x + dx, y, z).project(eye);
      const px = (p.x + 1) / 2 * W, py = (1 - p.y) / 2 * H;
      b.left = Math.min(b.left, px); b.right = Math.max(b.right, px); b.top = Math.min(b.top, py); b.bottom = Math.max(b.bottom, py);
    }
    return b;
  };
  const edge = 24, room = { left: edge, right: W - edge, top: top + edge, bottom: H - edge };
  look.set(spots.reduce((a, [x]) => a + x, 0) / spots.length, 0.5, spots.reduce((a, [, z]) => a + z, 0) / spots.length);
  for (let far = 10; ; far += 0.5) {
    const px = H / (2 * Math.tan(THREE.MathUtils.degToRad(eye.fov / 2)) * far);
    let b;
    for (let i = 0; i < 5; i++) { // (put the flowers in the middle of that room)
      eye.position.copy(look).addScaledVector(dir, far);
      eye.lookAt(look);
      eye.updateMatrixWorld(true);
      b = box();
      if (i === 4) break;
      up.set(0, 1, 0).applyQuaternion(eye.quaternion);
      look.x += ((b.left + b.right) / 2 - (room.left + room.right) / 2) / px;
      look.addScaledVector(up, ((room.top + room.bottom) / 2 - (b.top + b.bottom) / 2) / px);
    }
    if (far > 40 || (b.left >= room.left && b.right <= room.right && b.top >= room.top && b.bottom <= room.bottom)) return { pos: eye.position.clone(), look };
  }
}

/** Plant them. fresh: the letters that come up now, one after another. */
export function addGarden(hub, living, known, fresh = []) {
  const letters = Object.keys(GARDEN_SPOTS).filter((l) => known.includes(l));
  if (!letters.length) return null;
  const garden = makeGarden(letters), { pose } = garden.userData, heard = {};
  hub.scene.add(garden);
  let quiet = 0, met = false;
  const swing = (l) => animate(900, (nod) => pose(l, { nod }), ease.linear);
  const near = async () => {
    const said = met;
    met = true;
    sfx.rustle();
    letters.forEach(swing); // (all of them: none was chosen yet)
    quiet = performance.now();
    const talk = said ? null : say(T.gardenNear());
    await hub.leanIn(() => nearView(letters, [innerWidth, innerHeight], hub.home.pos.clone().sub(hub.home.look), living.pictureHeight()));
    await talk;
    quiet = performance.now();
  };
  for (const l of letters) {
    const [x, z] = GARDEN_SPOTS[l], first = letterWord(l), words = [first, ...wordChoices(l).filter(([w]) => w !== first[0])];
    const head = new THREE.Mesh(new THREE.SphereGeometry(TAP, 10, 8), new THREE.MeshBasicMaterial({ visible: false }));
    head.position.set(x, HEAD, z);
    head.userData.tapHeight = 0;
    hub.scene.add(head);
    const tell = () => {
      quiet = performance.now();
      const i = (heard[l] = (heard[l] ?? -1) + 1) % words.length, [word, emoji] = words[i];
      return living.explain(`letter ${l}`, i, head, { lines: T.letterLike(l, word), make: () => letterPicture(l, emoji), again: tell });
    };
    living.answer(head, () => {
      if (!hub.near) return near();
      if (hub.gliding) return; // (the flowers are still moving under her finger)
      sfx.pop();
      swing(l);
      tell();
    });
  }
  hub.onUpdate(() => { if (hub.near && !living.open && performance.now() - quiet > AWAY * 1000) hub.leanOut(); });
  const coming = letters.filter((l) => fresh.includes(l));
  coming.forEach((l, i) => {
    pose(l, { grow: 0 });
    setTimeout(() => {
      if (!hub.alive) return;
      sfx.rustle();
      animate(1300, (grow) => pose(l, { grow }), ease.out);
    }, 900 + i * 300);
  });
  return garden;
}
