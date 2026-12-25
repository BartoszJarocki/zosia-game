import * as THREE from 'three';
import { SEA_QUIZ } from '../levels/binoculars.js';
import { paint } from '../world/space-art.js';
import { makeChannelBuoy, makeCoral, makeCrab, makeGull, makeLittleBoat, makeOctopus, makeSeal, makeTower } from '../world/sea-life.js';
import { shell } from '../world/sea-facts.js';
import { TelescopeMission } from './telescope.js';

const LENS = { r: 7.9, off: 2.2, z: -2.5 }; // two round glasses side by side: the middle of each is `off` from the middle
const PAD = 1.28; // the round pad under a thing, in its own radius: the same white-rimmed pads as on the bay map

/** The things as they stand on their pads: which way they are turned. */
const BUILD = {
  buoy: () => [makeChannelBuoy(), 0.12, 0], seal: () => [makeSeal(), 0.1, -0.35], lighthouse: () => [makeTower(1), 0.1, 0],
  gull: () => [makeGull(), 0.1, -0.3], boat: () => [makeLittleBoat('#2563eb'), 0.15, -0.3], crab: () => [makeCrab(), 0.15, 0],
  octopus: () => [makeOctopus(), 0, 0], coral: () => [makeCoral(), 0, 0], shell: () => [shell('fan', '#ff9db1', '#d6537a'), 0, 0],
};

/** The box round what can be seen of it (a standing gull has its spread wings hidden away). */
function seen(thing) {
  const box = new THREE.Box3();
  thing.updateWorldMatrix(true, true);
  thing.traverseVisible((o) => { if (o.isMesh) box.union(new THREE.Box3().setFromBufferAttribute(o.geometry.attributes.position).applyMatrix4(o.matrixWorld)); });
  return box;
}

/** The outline of both glasses as one: right round one, then the other. grow: how far outside the edge. */
function outline(grow = 0) {
  const r = LENS.r + grow, meet = Math.acos(-LENS.off / r), points = [];
  for (const side of [1, -1]) for (let i = 0; i < 64; i++) {
    const a = (side > 0 ? 0 : Math.PI) - meet + (2 * meet * i) / 63;
    points.push(new THREE.Vector2(side * LENS.off + Math.cos(a) * r, Math.sin(a) * r));
  }
  return points;
}

function seaView() {
  return paint(1024, 784, (c, w, h) => {
    const sky = c.createLinearGradient(0, 0, 0, h * 0.5), sea = c.createLinearGradient(0, h * 0.5, 0, h);
    sky.addColorStop(0, '#6cc3ee'); sky.addColorStop(1, '#d9f5ff');
    sea.addColorStop(0, '#48c3df'); sea.addColorStop(1, '#0e78ac');
    c.fillStyle = sky; c.fillRect(0, 0, w, h * 0.5);
    c.fillStyle = sea; c.fillRect(0, h * 0.5, w, h * 0.5);
    c.fillStyle = 'rgba(255,255,255,0.85)';
    for (const [x, y, s] of [[250, 250, 1], [760, 190, 1.25]]) for (const [dx, dy, r] of [[-44, 6, 24], [0, -8, 36], [42, 6, 26]]) { c.beginPath(); c.ellipse(x + dx * s, y + dy * s, r * 1.5 * s, r * s, 0, 0, Math.PI * 2); c.fill(); }
    c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 5; c.lineCap = 'round';
    for (let i = 0; i < 26; i++) { const x = ((i * 0.7549) % 1) * w, y = h * (0.54 + ((i * 0.5698) % 1) * 0.42), l = 26 + (i % 4) * 14; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + l / 2, y - 9, x + l, y); c.stroke(); }
  });
}

/** Things in the sea, through binoculars: the Telescope's questions about the bay. */
export class BinocularsMission extends TelescopeMission {
  constructor(game) {
    super(game, 'binoculars', SEA_QUIZ);
    this.at = 'island';
    this.view.minWidth = 2 * (LENS.r + LENS.off) + 0.8;
  }

  addBackdrop() {
    this.scene.background = new THREE.Color('#0b3f58');
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#8fc7d6', 2.1));
    const light = new THREE.DirectionalLight('#fff4dd', 2);
    light.position.set(-10, 24, 28);
    this.scene.add(light);
    const glass = new THREE.ShapeGeometry(new THREE.Shape(outline())), at = glass.attributes.position, uv = glass.attributes.uv;
    for (let i = 0; i < at.count; i++) uv.setXY(i, 0.5 + at.getX(i) / (2 * (LENS.r + LENS.off)), 0.5 + at.getY(i) / (2 * LENS.r));
    const view = new THREE.Mesh(glass, new THREE.MeshBasicMaterial({ map: seaView() }));
    view.position.z = LENS.z;
    this.scene.add(view);
    for (const [grow, tube, color] of [[0.15, 0.27, '#1583a8'], [-0.06, 0.07, '#bff0ff'], [0.4, 0.09, '#f6c04d']]) {
      const line = new THREE.CatmullRomCurve3(outline(grow).map((p) => new THREE.Vector3(p.x, p.y, 0)), true, 'centripetal');
      const rim = new THREE.Mesh(new THREE.TubeGeometry(line, 260, tube, 8, true), new THREE.MeshStandardMaterial({ color, roughness: 0.6 }));
      rim.position.z = LENS.z;
      this.scene.add(rim);
    }
  }

  /** The thing in the middle of its pad, as big as fits. */
  model(kind) {
    const g = new THREE.Group(), [thing, rx, ry] = BUILD[kind]();
    thing.rotation.set(rx, ry, 0);
    const box = seen(thing), size = box.getSize(new THREE.Vector3()), middle = box.getCenter(new THREE.Vector3());
    const scale = 2.15 / Math.hypot(size.x, size.y) * (size.x > size.y * 1.6 || size.y > size.x * 1.6 ? 1.08 : 1);
    thing.scale.setScalar(scale);
    thing.position.copy(middle).multiplyScalar(-scale);
    const back = -size.z * scale / 2 - 0.1;
    for (const [r, color, z] of [[PAD, '#ffffff', back - 0.04], [PAD * 0.92, '#a9e9fa', back]]) {
      const pad = new THREE.Mesh(new THREE.CircleGeometry(r, 48), new THREE.MeshBasicMaterial({ color }));
      pad.position.z = z;
      g.add(pad);
    }
    g.add(thing);
    return g;
  }

  radius() { return 1.75; }
}
