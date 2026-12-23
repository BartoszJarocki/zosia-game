import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mat, mesh } from '../models.js';
import { makeCloud, makeTree } from './nature.js';
import { makeHome } from '../scenes/area-map.js';
import { PLANETS } from '../levels/telescope.js';
import { paint, newCrater } from './space-art.js';

const TAU = Math.PI * 2;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const mix = THREE.MathUtils.lerp, smooth = THREE.MathUtils.smoothstep;
const untouchable = (o) => { o.raycast = () => {}; return o; };

/** Real numbers: km from the middle to the edge, and Earth years for one turn round the Sun. */
export const RADIUS_KM = { mercury: 2440, venus: 6052, earth: 6371, mars: 3390, jupiter: 69911, saturn: 58232, uranus: 25362, neptune: 24622 };
export const YEARS = { mercury: 0.24, venus: 0.62, earth: 1, mars: 1.88, jupiter: 11.9, saturn: 29.4, uranus: 84, neptune: 165 };

/**
 * Eight planets round a small Sun, in their order. Distances, sizes and speeds are squeezed: with the true ones most
 * planets would be too small to see, or would seem to stand still. They start (FROM) where none touches another on her
 * screen for 50 s. Some orbits lie a little nearer to her than others (NEAR), so a planet that catches up later passes in
 * front or behind, never through. A change of size, distance or speed needs new starts: tests/space-facts.test.js says so.
 * who: the planet she visits, with a ring round it.
 */
function planetsRoundSun(who) {
  return ({ copy }) => {
    const g = new THREE.Group(), sun = copy('sun');
    const SUN = 0.32, FLAT = 0.405, AT = [1.09, 1.36, 1.48, 1.72, 2, 2.23, 2.67, 2.81];
    const NEAR = [0.02, -0.12, 0.08, -0.28, -0.06, 0.36, -0.3, 0], FROM = [0.56, 0.11, 4.81, 3.69, 3.15, 0.29, 3.04, 5.07];
    const lines = AT.map((r, i) => new THREE.RingGeometry(r - 0.007, r + 0.007, 128).scale(1, FLAT, 1).translate(0, 0, NEAR[i]));
    const lanes = untouchable(new THREE.Mesh(mergeGeometries(lines), new THREE.MeshBasicMaterial({
      color: '#7f93dd', side: THREE.DoubleSide, polygonOffset: true, polygonOffsetUnits: 16000 }))); // (so far back that no line crosses a planet)
    lines.forEach((line) => line.dispose());
    const planets = PLANETS.map((kind, i) => {
      const planet = copy(kind), size = 0.086 * (RADIUS_KM[kind] / RADIUS_KM.earth) ** 0.22;
      g.add(planet);
      return (t, open) => {
        const angle = FROM[i] + t * TAU / (12 * YEARS[kind] ** (1 / 3));
        planet.position.set(Math.cos(angle) * AT[i], Math.sin(angle) * AT[i] * FLAT, NEAR[i]).multiplyScalar(open);
        planet.scale.setScalar(mix(kind === who ? 1 : 0.001, size, open));
        if (kind === who) { mark.position.copy(planet.position); mark.scale.setScalar(size * open + 0.001); }
      };
    });
    const mark = mesh(new THREE.RingGeometry(1.45, 1.75, 40), new THREE.MeshBasicMaterial({ color: '#ffffff' }), { shadow: false });
    mark.visible = !!who;
    g.add(sun, lanes, mark);
    g.userData.alone = true;
    g.userData.wide = who ? 3.2 : 0;
    g.userData.move = (t) => {
      const open = smooth(t, 0, 1.4);
      g.position.set(who ? 0 : 0.65 * open, -0.11 * open, 0);
      sun.scale.setScalar(mix(who ? 0.001 : 1, SUN, open));
      lanes.scale.setScalar(Math.max(0.001, open));
      planets.forEach((move) => move(t, open));
    };
    return g;
  };
}

/** Where Mercury's painted ground has no crater yet, all round it: a new one shows best there. */
const CLEAR_GROUND = [[-0.96, -0.16, -0.22], [-0.75, 0.09, 0.66], [-0.25, 0.54, 0.81], [0.17, -0.25, 0.95], [0.86, 0, 0.52], [0.79, 0.34, -0.51], [0, -0.19, -0.98], [-0.55, -0.22, -0.81]].map((at) => V(...at).normalize());

/** One rock hits Mercury and leaves one crater, which then turns with the planet. */
function impact({ ball, tilt }) {
  const g = new THREE.Group(), ground = new THREE.Group(), out = V(0, 0, 1), up = V();
  const HIT = 2.4, SIZE = 0.17, FROM = V(3.1, 1.5, 0.9), ABOVE = V(), HALF = SIZE / 0.8;
  const cap = new THREE.SphereGeometry(1.004, 32, 12, 0, TAU, 0, Math.asin(HALF * 1.2)).rotateX(Math.PI / 2), { position: at, uv } = cap.attributes;
  for (let i = 0; i < at.count; i++) uv.setXY(i, 0.5 + at.getX(i) / HALF / 2, 0.5 + at.getY(i) / HALF / 2);
  const crater = new THREE.Mesh(cap, new THREE.MeshStandardMaterial({ map: newCrater('mercury'), transparent: true, depthWrite: false, roughness: 0.75 }));
  const stone = mat('#e9e4ee');
  const rock = mesh(new THREE.DodecahedronGeometry(0.19, 0), stone, { shadow: false });
  rock.add(mesh(new THREE.DodecahedronGeometry(0.215, 0), new THREE.MeshBasicMaterial({ color: '#33222c', side: THREE.BackSide }), { shadow: false }));
  const flash = untouchable(mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: '#fff3c4', transparent: true, depthWrite: false }), { shadow: false }));
  const bits = untouchable(new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), stone, 16));
  bits.frustumCulled = false;
  const bit = new THREE.Object3D();
  ground.add(crater, flash, bits);
  g.add(ground, rock);
  const turn = new THREE.Quaternion(), aim = new THREE.Quaternion();
  g.userData.move = (t) => {
    turn.copy(tilt).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), ball.rotation.y));
    if (t === 0) {
      const facing = V(-0.35, 0.15, 0.92).applyQuaternion(aim.copy(turn).invert());
      const place = CLEAR_GROUND.reduce((a, b) => (b.dot(facing) > a.dot(facing) ? b : a));
      aim.setFromRotationMatrix(new THREE.Matrix4().lookAt(place, V(), V(0, 1, 0))); // (north up, so its shade falls as in the other craters)
    }
    ground.quaternion.copy(turn).multiply(aim);
    up.copy(out).applyQuaternion(ground.quaternion);
    const fall = Math.min(1, Math.max(0, (t - 0.2) / (HIT - 0.2))), after = t - HIT;
    rock.visible = after < 0;
    ABOVE.copy(up).multiplyScalar(2.2);
    rock.position.copy(FROM).lerp(ABOVE, fall).lerp(ABOVE.lerp(up, fall), fall); // (it bends down to the ground, never through the planet)
    rock.rotation.set(t * 2.2, t * 1.7, 0);
    crater.visible = after >= 0;
    crater.material.opacity = smooth(after, 0, 0.25);
    flash.visible = after >= 0 && after < 0.4;
    flash.position.set(0, 0, 1);
    flash.scale.setScalar(0.08 + Math.max(0, after) * 0.9);
    flash.material.opacity = 1 - Math.max(0, after) / 0.4;
    bits.visible = after >= 0 && after < 1.3;
    for (let i = 0; i < bits.count; i++) {
      const a = i * 2.4, speed = 0.35 + (i % 5) * 0.09, x = speed * after;
      bit.position.set(Math.cos(a) * x, Math.sin(a) * x, Math.sqrt(Math.max(0, 1 - x * x)) + Math.max(0, after * (1.1 - (0.85 + (i % 3) * 0.12) * after)));
      bit.rotation.set(a + after * 4, i, 0);
      bit.scale.setScalar(0.018 + (i % 4) * 0.007);
      bit.updateMatrix();
      bits.setMatrixAt(i, bit.matrix);
    }
    bits.instanceMatrix.needsUpdate = true;
  };
  return g;
}

/** Moons go the way their planet turns: against the clock, seen from the north. They start in front of it, where she sees them. */
function moons(list) {
  return ({ copy }) => {
    const g = new THREE.Group();
    const moves = list.map(({ size, shape = [1, 1, 1], color, orbit, from, speed }) => {
      const moon = copy('moon');
      moon.scale.set(...shape).multiplyScalar(size);
      if (color) moon.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.set(color); } });
      const lane = untouchable(mesh(new THREE.RingGeometry(orbit - 0.006, orbit + 0.006, 128),
        new THREE.MeshBasicMaterial({ color: '#b5e3ff', transparent: true, opacity: 0.48, side: THREE.DoubleSide, forceSinglePass: true }), { rx: -1.22, shadow: false }));
      const arm = new THREE.Group(); // (it turns with the moon on it, so the planet always sees the same side of the moon)
      arm.add(moon);
      moon.position.x = orbit;
      moon.rotation.set(Math.PI / 2, -Math.PI / 2, 0);
      g.add(lane.add(arm));
      return (t) => { arm.rotation.z = from + t * speed; };
    });
    g.userData.move = (t) => moves.forEach((move) => move(t));
    return g;
  };
}
const EARTH_MOON = [{ size: 0.26, orbit: 1.48, from: Math.PI, speed: 0.48 }];
const POTATO = { shape: [1, 0.86, 1.13], color: '#e5c4a0' };
const MARS_MOONS = [{ size: 0.16, orbit: 1.39, from: 3.6, speed: 0.14, ...POTATO }, { size: 0.11, orbit: 1.7, from: 5.5, speed: 0.09, ...POTATO }];

/** A ball lit by the Sun from one side. The other side is dark, or (clear) lets the day sky through. */
function sunlit(map, from, clear = false) {
  const geometry = new THREE.SphereGeometry(1, 96, 64), { normal } = geometry.attributes, sun = V(...from).normalize(), n = V();
  const colors = [];
  for (let i = 0; i < normal.count; i++) {
    const lit = smooth(n.fromBufferAttribute(normal, i).dot(sun), -0.06, 0.18);
    colors.push(...(clear ? [1, 1, 1, lit] : [mix(0.05, 1, lit), mix(0.06, 1, lit), mix(0.13, 1, lit), 1]));
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map, vertexColors: true, transparent: clear }));
}

/** The light of the Sun reaches the dark Moon, and the side it falls on shines. */
function moonlight({ copy, ball }) {
  const g = new THREE.Group(), sun = copy('sun'), FROM = V(-3.1, 0.25, 0), AT = V(1.1, -0.08, 0), R = 0.86, SUN = 1.6;
  const moon = sunlit(ball.material.map, [FROM.x - AT.x, FROM.y - AT.y, 0.5]);
  const beam = untouchable(new THREE.Mesh(new THREE.PlaneGeometry(1, 2, 1, 12).translate(0.5, 0, 0), new THREE.MeshBasicMaterial({
    color: '#ffc648', vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true })));
  const at = beam.geometry.attributes.position, colors = [];
  for (let i = 0; i < at.count; i++) {
    const far = at.getX(i), across = at.getY(i);
    colors.push(1, 1, 1, (1 - across * across) * mix(0.8, 0.4, far));
    at.setY(i, across * R);
  }
  beam.geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  beam.position.copy(FROM).setZ(-0.3);
  beam.rotation.z = Math.atan2(AT.y - FROM.y, AT.x - FROM.x);
  g.add(sun, beam, moon);
  g.userData.alone = true;
  g.userData.wide = 2.95;
  g.userData.move = (t) => {
    const open = smooth(t, 0, 1), light = smooth(t, 0.6, 2);
    moon.position.copy(AT).multiplyScalar(open);
    moon.scale.setScalar(mix(1, R, open));
    moon.material.color.setScalar(mix(0.22, 1.08, smooth(t, 1.9, 3)));
    sun.position.copy(FROM).setX(FROM.x - 1.6 * (1 - open));
    sun.scale.setScalar(SUN);
    beam.scale.x = Math.max(0.001, light * AT.distanceTo(FROM));
    beam.material.opacity = light * (0.85 + 0.15 * Math.sin(t * 1.6));
  };
  return g;
}

/** Home by day: the same Moon, pale over the house. Its unlit side is as blue as the sky. */
function dayMoon({ ball }) {
  const g = new THREE.Group(), moon = sunlit(ball.material.map, [0.75, 0.42, 0.5], true);
  const sky = untouchable(new THREE.Mesh(new THREE.PlaneGeometry(26, 18, 1, 12), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false })));
  const top = new THREE.Color('#2f8fe6'), low = new THREE.Color('#bdeaff'), color = new THREE.Color(), colors = [];
  for (let i = 0; i < sky.geometry.attributes.position.count; i++) {
    color.copy(low).lerp(top, smooth(sky.geometry.attributes.position.getY(i), -2.5, 3));
    colors.push(color.r, color.g, color.b);
  }
  sky.geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  sky.position.z = -1.6;
  const land = new THREE.Group();
  land.add(mesh(new THREE.SphereGeometry(7, 48, 24), mat('#62c257'), { y: -7.95, z: -0.6, s: [1, 1, 0.12], shadow: false }));
  const home = makeHome({ at: [-1.35, -1.06, 0.3], scale: 0.2 });
  home.rotation.set(0.12, 0.35, 0);
  const tree = makeTree({ type: 'round', seed: 4, scale: 0.26 });
  tree.position.set(1.5, -1.12, 0.3);
  land.add(home, tree);
  const cloud = makeCloud({ seed: 3, scale: 0.2 });
  g.add(sky, moon, cloud, land);
  g.userData.alone = true;
  g.userData.wide = 2.3;
  g.userData.move = (t) => {
    const day = smooth(t, 0, 1.2);
    sky.material.opacity = day;
    land.position.y = -1.6 * (1 - day);
    moon.position.set(0.1 * day, 0.42 * day, 0);
    moon.scale.setScalar(mix(1, 0.56, day));
    cloud.position.set(mix(4.4, 2.1, day) - t * 0.09, 0.5, 0.5);
  };
  return g;
}

/** The Earth comes and stops beside Jupiter, as small beside it as it really is. */
function earthBesideJupiter({ copy }) {
  const g = new THREE.Group(), earth = copy('earth');
  earth.scale.setScalar(RADIUS_KM.earth / RADIUS_KM.jupiter);
  g.add(earth);
  g.userData.move = (t) => {
    const come = 1 - (1 - smooth(t, 0, 1.5)) ** 2;
    earth.position.set(mix(3.1, 1.26, come), Math.sin(t * 1.1) * 0.03, 0);
  };
  return g;
}

/** Ice and a few rocks going round Saturn, in the plane of its rings. */
function ringPieces({ tilt }) {
  const pieces = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial(), 136);
  const piece = new THREE.Object3D();
  for (let i = 0; i < pieces.count; i++) {
    const a = i * 2.4, distance = 1.35 + (i % 19) * 0.038;
    piece.position.set(distance * Math.cos(a), 0.045, distance * Math.sin(a));
    piece.rotation.set(a, i, 0.3);
    piece.scale.setScalar(0.026 + (i % 7) * 0.009);
    piece.updateMatrix();
    pieces.setMatrixAt(i, piece.matrix);
    pieces.setColorAt(i, new THREE.Color(i % 6 ? '#bdeeff' : '#a36a4a'));
  }
  pieces.userData.move = (t) => {
    pieces.quaternion.copy(tilt);
    pieces.rotateY(t * 0.28);
  };
  return pieces;
}

/** A block of ice from the rings comes and stops beside a house: it is as big. */
function iceBesideHouse() {
  const g = new THREE.Group(), SIZE = 0.52;
  const lump = new THREE.IcosahedronGeometry(1, 1), at = lump.attributes.position, v = V();
  for (let i = 0; i < at.count; i++) {
    v.fromBufferAttribute(at, i);
    v.multiplyScalar(1 + 0.16 * Math.sin(v.x * 5.1 + v.y * 3.7) * Math.cos(v.z * 4.3 + v.y));
    at.setXYZ(i, v.x, v.y, v.z);
  }
  const ice = mesh(lump, new THREE.MeshStandardMaterial({ color: '#c9f1ff', roughness: 0.25, flatShading: true }), { shadow: false });
  const house = new THREE.Group();
  house.add(makeHome({ at: [0, -1.15, 0] }));
  g.add(ice, house);
  g.position.set(0, -0.1, 1.7);
  g.userData.move = (t) => {
    const come = 1 - (1 - smooth(t, 0.3, 2.6)) ** 2;
    ice.position.set(mix(-4, -0.68, come), 0, 0);
    ice.rotation.set(t * 0.12, t * 0.2, 0.2);
    ice.scale.setScalar(SIZE * 1.1);
    house.position.set(0.7, Math.sin(t * 0.9) * 0.03, 0);
    house.rotation.set(0.25, -0.35 + Math.sin(t * 0.5) * 0.08, 0);
    house.scale.setScalar(SIZE * 0.82 * Math.max(0.001, smooth(t, 0, 0.6)));
  };
  return g;
}

/** Streaks of cloud race round Neptune against its turn, as most of its winds do (NASA's Voyager fact sheet). */
function wind({ tilt }) {
  const g = new THREE.Group(), v = V(), middle = V();
  g.quaternion.copy(tilt);
  const white = new THREE.MeshBasicMaterial({ color: '#f1fdff', transparent: true, opacity: 0.9 });
  const streaks = [-0.72, -0.44, -0.16, 0.12, 0.4, 0.68].map((height, i) => {
    const far = Math.sqrt(1 - height * height) + 0.03, arcs = [0, 2.1, 4.2].map((start) => {
      const length = 0.7 + ((i + start) % 3) * 0.2, arc = new THREE.TorusGeometry(far, 0.024, 6, 24, length), at = arc.attributes.position;
      for (let k = 0; k < at.count; k++) {
        const angle = arc.attributes.uv.getX(k) * length;
        middle.set(Math.cos(angle) * far, Math.sin(angle) * far, 0);
        v.fromBufferAttribute(at, k).lerp(middle, 1 - Math.sin(angle / length * Math.PI));
        at.setXYZ(k, v.x, v.y, v.z);
      }
      return arc.rotateZ(start);
    });
    const streak = mesh(mergeGeometries(arcs), white, { y: height, rx: Math.PI / 2, shadow: false });
    arcs.forEach((arc) => arc.dispose());
    g.add(streak);
    return streak;
  });
  g.userData.move = (t) => streaks.forEach((streak, i) => { streak.rotation.z = i * 2.2 + t * (0.9 + (i % 3) * 0.2); });
  return g;
}

/** The comet goes round the Sun on a long loop, seen a little from above. The nearer it is, the longer its tail, which always points away from the Sun. */
function cometTail({ copy }) {
  const g = new THREE.Group(), sun = copy('sun'), head = copy('comet');
  const LONG = 2.75, E = 0.5, FLAT = 0.68, NEAR = LONG * (1 - E), TURN = 26, FIRST = 6, SUN = V(-0.5, 0.12, 0);
  const picture = paint(256, 128, (c, w, h) => {
    const along = c.createLinearGradient(0, 0, w, 0);
    along.addColorStop(0, '#ffffff'); along.addColorStop(0.35, '#b5efff'); along.addColorStop(1, 'rgba(130,205,255,0)');
    c.fillStyle = along;
    c.globalAlpha = 0.24;
    for (let k = 1; k <= 8; k++) { // (fans on top of each other: a bright middle and soft edges)
      const near = k / 8 * h * 0.2, far = k / 8 * h * 0.48;
      c.beginPath(); c.moveTo(0, h / 2 - near); c.quadraticCurveTo(w * 0.4, h / 2 - near * 1.1, w, h / 2 - far); c.lineTo(w, h / 2 + far); c.quadraticCurveTo(w * 0.4, h / 2 + near * 1.1, 0, h / 2 + near); c.fill();
    }
  });
  const tail = untouchable(new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0), new THREE.MeshBasicMaterial({ map: picture, transparent: true, depthWrite: false })));
  g.add(sun, tail, head);
  g.userData.alone = true;
  g.userData.wide = 5.1;
  const at = V(), away = V();
  g.userData.move = (t) => {
    const mean = TAU * (t - FIRST) / TURN, open = smooth(t, 0, 1.2);
    let angle = mean;
    for (let i = 0; i < 6; i++) angle -= (angle - E * Math.sin(angle) - mean) / (1 - E * Math.cos(angle)); // (Kepler: it hurries past the Sun)
    at.set(-LONG * (Math.cos(angle) - E), -LONG * Math.sqrt(1 - E * E) * Math.sin(angle), 0);
    const near = NEAR / at.length();
    away.copy(at).normalize().multiplyScalar(3 * near ** 1.5);
    at.y *= FLAT;
    away.y *= FLAT;
    head.position.copy(SUN).add(at).multiplyScalar(open);
    head.scale.setScalar(mix(1, 0.5, open));
    tail.position.copy(head.position);
    tail.rotation.z = Math.atan2(away.y, away.x);
    tail.scale.set(away.length(), 1.5 * near ** 0.4, 1);
    sun.position.copy(SUN).setX(SUN.x - 8 * (1 - open));
    sun.scale.setScalar(0.62);
  };
  return g;
}

/**
 * What she sees while Chase says a fact: FACT_SHOWS[kind][number of the line in SPACE_FACTS]. No entry: the planet's own
 * picture shows it already.
 * An entry is a builder. It gets the stop's art: copy(kind) (a stop's own picture, one unit in radius), ball (the globe
 * that turns) and tilt (how its axis leans). It returns a group measured in the planet's own radius: x right, y up,
 * z towards her. userData.move(t) places everything t seconds after the fact began, and move(0) begins it again.
 * userData.alone: the planet steps aside. userData.wide: how far it reaches to each side, so it shrinks to fit a narrow screen.
 */
export const FACT_SHOWS = {
  sun: { 2: planetsRoundSun() },
  mercury: { 2: impact, 3: planetsRoundSun('mercury') },
  earth: { 2: moons(EARTH_MOON) },
  moon: { 2: moonlight, 3: dayMoon },
  mars: { 2: moons(MARS_MOONS) },
  jupiter: { 3: earthBesideJupiter },
  saturn: { 2: ringPieces, 3: iceBesideHouse },
  neptune: { 1: planetsRoundSun('neptune'), 2: wind },
  comet: { 1: cometTail },
};
