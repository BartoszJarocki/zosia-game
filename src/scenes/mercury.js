import * as THREE from 'three';
import { animate, ease, wait, hop } from '../engine.js';
import { mat, mesh, rbox } from '../models.js';
import { makeRocket } from '../world/rocket.js';
import { portrait } from '../world/portrait.js';
import { ground, spaceSky, surface } from '../world/space-art.js';
import { sparkle } from '../fx/particles.js';
import { glyphTexture, TILE_COLORS, texture } from '../textures.js';
import { sfx } from '../audio.js';
import { T } from '../lang/pl.js';
import { numbersIn } from '../levels/moon.js';
import { craterCells, craterChoices, nearFromLevel } from '../levels/mercury.js';
import { shuffle } from '../util.js';
import * as ui from '../ui.js';
import { Mission } from './mission.js';

const TILE = 1.55, TILE_Z = 3.8, TILE_GAP = 2.2;
const LOOK_MS = 2000, SEEN_MS = 900; // the quick look; how long the counted craters stay lit after her answer
const CRATER_AT = new THREE.Vector3(0.8, 3, 0);
const CRATER_CELL = 1.68, CRATER_R = 0.7;
const SLAB = [ // the chipped outline of the rock she counts on, wide enough for the corner craters of a die
  [2.6, 1.4], [2.45, 2.4], [1.7, 2.84], [0.6, 2.72], [-0.7, 2.86], [-1.8, 2.7], [-2.44, 2.2], [-2.6, 1], [-2.53, -0.3],
  [-2.6, -1.6], [-2.32, -2.5], [-1.4, -2.82], [-0.2, -2.68], [1, -2.8], [2.1, -2.62], [2.56, -1.9], [2.6, -0.7], [2.53, 0.4],
];
const ROCK = '#b69880', ROCK_EDGE = '#86695a', BOWL = '#4f454a', RIM = '#b9b9c2', LIT = '#ffd166', LIT_RIM = '#fff1b8';

export class MercuryMission extends Mission {
  constructor(game) {
    super(game, 'mercury');
    this.view = { pos: new THREE.Vector3(0, 10, 16), look: new THREE.Vector3(0, 1.2, 0), minWidth: 16 };
    this.post = { tilt: 0, ao: false };
    this.drift = 0;
    this.bubbleAt = 'left';
    this.phase = 'landing';
    this.blocks = [];
    this.maps = [];
    this.mats = [];
    this.roundMaps = [];
    this.craterDots = [];
    this.lastWrong = null;
  }

  build() {
    this.maps.push(spaceSky(this.scene, 0.5));
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#d9d1ed', 2.4));
    const sunLight = new THREE.DirectionalLight('#fff6eb', 2);
    sunLight.position.set(-6, 14, 10);
    this.scene.add(sunLight);

    const groundMat = new THREE.MeshStandardMaterial({ map: ground('mercury'), color: '#d2ced4', roughness: 1 }); // (as dark as on the map, so the patch she counts on stands out)
    this.maps.push(groundMat.map);
    this.mats.push(groundMat);
    this.scene.add(mesh(new THREE.CircleGeometry(7, 64), groundMat, { rx: -Math.PI / 2, shadow: false }));

    const sunMap = texture(256, (c) => {
      const g = c.createRadialGradient(128, 128, 10, 128, 128, 128);
      g.addColorStop(0.6, 'rgba(255,179,71,0.7)'); g.addColorStop(1, 'rgba(255,179,71,0)');
      c.fillStyle = g; c.fillRect(0, 0, 256, 256);
    });
    this.maps.push(sunMap);
    const sunMat = new THREE.SpriteMaterial({ map: sunMap, color: '#fff3c4', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.mats.push(sunMat);
    this.sun = new THREE.Sprite(sunMat);
    this.sun.position.set(6.5, 4.8, -5);
    this.sun.scale.setScalar(4.2);
    this.scene.add(this.sun);
    const sunBall = mesh(new THREE.SphereGeometry(1.2, 32, 24), new THREE.MeshBasicMaterial({ map: surface('sun') }), { x: 6.5, y: 4.8, z: -5, shadow: false });
    this.maps.push(sunBall.material.map);
    this.scene.add(sunBall);

    this.rocket = makeRocket();
    this.rocket.position.set(-6.2, 7, 2);
    this.rocket.scale.setScalar(0.8);
    this.rocket.userData.flame.visible = true;
    this.scene.add(this.rocket);
    this.landed = animate(1800, (t) => { this.rocket.position.y = 1.4 + (1 - t) * 5.6; }, ease.out).then(() => {
      this.rocket.userData.flame.visible = false;
    });

    this.portrait = portrait();
    this.chase = new THREE.Group();
    const discMat = new THREE.MeshBasicMaterial({ map: this.portrait.texture });
    this.mats.push(discMat);
    const disc = mesh(new THREE.CircleGeometry(1.4, 64), discMat, { shadow: false });
    this.chase.userData.disc = disc;
    this.chase.add(disc);
    this.chase.add(mesh(new THREE.TorusGeometry(1.46, 0.12, 10, 64), mat('#f4cf87'), { shadow: false }));
    this.chase.position.set(6.4, 1.2, -2.5);
    this.chase.lookAt(this.view.pos);
    this.scene.add(this.chase);
    this.onUpdate((dt, t) => this.chase.scale.setScalar(t < this.cheerUntil ? 1 + Math.sin(t * 5) * 0.035 : 1));

    const dustMap = texture(128, (c) => {
      const g = c.createRadialGradient(64, 64, 4, 64, 64, 64);
      g.addColorStop(0, '#fde7ef'); g.addColorStop(0.55, '#f9c6d3'); g.addColorStop(1, 'rgba(249,198,211,0)');
      c.fillStyle = g; c.fillRect(0, 0, 128, 128);
    });
    this.maps.push(dustMap);
    this.dust = new THREE.Group();
    for (let i = 0; i < 5; i++) {
      const m = new THREE.SpriteMaterial({ map: dustMap, color: '#f9c6d3', transparent: true, opacity: 0, depthWrite: false });
      this.mats.push(m);
      const s = new THREE.Sprite(m);
      s.position.set((i - 2) * 1.05, i % 2 ? 0.35 : -0.35, 0);
      s.scale.setScalar(2.3 + (i % 3) * 0.25);
      this.dust.add(s);
    }
    const toCam = this.view.pos.clone().sub(CRATER_AT).normalize();
    this.dustAt = CRATER_AT.clone().addScaledVector(toCam, 0.9);
    this.dust.position.copy(this.dustAt);
    this.dust.visible = false;
    this.scene.add(this.dust);

    this.rockMap = texture(512, (c) => { // broken faces, all corners: nothing round that she could count
      let seed = 11;
      const r = () => (seed = seed * 16807 % 2147483647) / 2147483647;
      c.fillStyle = ROCK; c.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 40; i++) {
        const x = r() * 512, y = r() * 512, w = 50 + r() * 110, h = w * (0.25 + r() * 0.4), sides = 5 + i % 3;
        c.fillStyle = i % 2 ? '#fff1dc1c' : '#5a3a300a';
        c.beginPath();
        for (let j = 0; j < sides; j++) {
          const a = (j + r() * 0.6) / sides * Math.PI * 2;
          c.lineTo(x + Math.cos(a) * w, y + Math.sin(a) * h - Math.cos(a) * w * 0.35);
        }
        c.fill();
      }
    });
    this.rockMap.repeat.setScalar(1 / 6); // (the slab's picture is laid out in its own units)
    this.rockMap.offset.setScalar(0.5);
    this.maps.push(this.rockMap);

    this.scene.traverse((o) => { o.castShadow = false; o.receiveShadow = false; });
  }

  makeCraters(n) {
    const group = new THREE.Group();
    const slab = new THREE.ExtrudeGeometry(new THREE.Shape(SLAB.map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.2, bevelThickness: 0.2, bevelSize: 0.12, bevelSegments: 1 });
    const patch = mesh(slab, [
      new THREE.MeshStandardMaterial({ map: this.rockMap, roughness: 1 }),
      new THREE.MeshStandardMaterial({ color: ROCK_EDGE, roughness: 1 }),
    ], { z: -0.44, shadow: false });
    group.add(patch);
    group.userData.patch = patch;
    this.craterDots = [];
    for (const k of craterCells(n)) {
      const crater = new THREE.Group();
      const bowl = mesh(new THREE.CircleGeometry(CRATER_R * 0.88, 32), new THREE.MeshStandardMaterial({ color: BOWL, roughness: 1 }), { z: 0.01, shadow: false });
      const rim = mesh(new THREE.RingGeometry(CRATER_R * 0.88, CRATER_R, 32), new THREE.MeshStandardMaterial({ color: RIM, roughness: 1 }), { z: 0.02, shadow: false });
      crater.add(bowl, rim);
      crater.position.set(((k % 3) - 1) * CRATER_CELL, (1 - Math.floor(k / 3)) * CRATER_CELL, 0);
      crater.userData.bowl = bowl;
      crater.userData.rim = rim;
      group.add(crater);
      this.craterDots.push(crater);
    }
    group.position.copy(CRATER_AT);
    group.lookAt(this.view.pos);
    this.scene.add(group);
    this.craters = group;
    return group;
  }

  async makeTiles(nums) {
    const colors = shuffle(TILE_COLORS);
    const blocks = nums.map((num, i) => {
      const map = glyphTexture(String(num), { solid: true, bg: colors[i], dots: this.L.labels === 'both' ? num : 0 });
      this.roundMaps.push(map);
      const b = mesh(rbox(TILE, TILE, 0.32, 0.16), new THREE.MeshStandardMaterial({ map, roughness: 0.6 }), {
        x: (i - (nums.length - 1) / 2) * TILE_GAP, y: TILE / 2, z: TILE_Z, shadow: false,
      });
      b.userData.num = num;
      b.userData.tapHeight = 0;
      b.scale.setScalar(0.001);
      this.scene.add(b);
      return b;
    });
    this.blocks = blocks;
    await Promise.all(blocks.map((b, i) => wait(i * 70).then(() => animate(240, (t) => b.scale.setScalar(0.001 + t), ease.back)).then(() => sfx.pop())));
    blocks.forEach((b) => this.tappable(b, () => this.tapTile(b)));
    return blocks;
  }

  async hideCraters() {
    const from = this.dustAt.clone(); from.x -= 4.5;
    const to = this.dustAt.clone();
    this.dust.visible = true;
    this.dust.position.copy(from);
    await animate(650, (t) => {
      this.dust.position.lerpVectors(from, to, t);
      for (const s of this.dust.children) s.material.opacity = 0.94 * t;
    }, ease.out);
    this.craters.visible = false;
  }

  async revealCraters() {
    this.craters.visible = true;
    if (!this.dust?.visible) return;
    const from = this.dust.position.clone();
    const to = this.dustAt.clone(); to.x += 5;
    await animate(550, (t) => {
      this.dust.position.lerpVectors(from, to, t);
      for (const s of this.dust.children) s.material.opacity = 0.94 * (1 - t);
    }, ease.in);
    this.dust.visible = false;
    this.dust.position.copy(this.dustAt);
  }

  lightCrater(crater, on) {
    crater.userData.bowl.material.color.set(on ? LIT : BOWL);
    crater.userData.rim.material.color.set(on ? LIT_RIM : RIM);
  }

  /** Light and count the craters, for as long as still() holds (a count for help stops when she answers). */
  async countCraters({ keep = false, still = () => this.alive } = {}) {
    const craters = this.craterDots || [];
    for (let i = 0; i < craters.length; i++) {
      if (!still()) return;
      const crater = craters[i];
      this.lightCrater(crater, true);
      sparkle(this, crater.getWorldPosition(new THREE.Vector3()), { count: 5, size: 0.1, speed: 1.4 });
      await this.say(T.number(i + 1));
    }
    if (!keep) craters.forEach((crater) => this.lightCrater(crater, false));
  }

  async tapTile(b) {
    if (this.phase !== 'choosing') return;
    this.poke();
    this.lookAt(b.position);
    const num = b.userData.num;
    if (num !== this.last) {
      this.lastWrong = b;
      this.wrong(num, { obj: b, said: T.mercuryWrong() });
      hop(b, 0.3, 300);
      return;
    }
    this.phase = 'solved';
    this.correct(num);
    this.stopIdle();
    this.blocks.forEach((x) => this.untap(x));
    sfx.good();
    this.success(b.position.clone().add(new THREE.Vector3(0, 1, 0)));
    this.talk = this.say(T.mercuryRight(num)); // "Tak! Dwa kratery!": her number, once
    this.blocks.filter((x) => x !== b && x.parent).forEach((x) => this.shrinkAway(x, 250));
    await this.revealCraters();
    (this.craterDots || []).forEach((crater) => this.lightCrater(crater, true));
    await wait(SEEN_MS);
    this.resolveRound?.();
  }

  /** Craters to count; at the flash levels a quick look ("Szybkie oko! Patrz!", 2 s), and the question starts with it. */
  async craterRound() {
    const n = this.pick('quantity', numbersIn(this.L.craters));
    this.last = n;
    this.phase = 'looking';
    this.lastWrong = null;
    const flash = this.L.show === 'flash';
    if (flash) await this.talk; // (the praise for her last answer first: the look is short)
    if (!this.alive) return;
    const nums = craterChoices(n, this.L.craters, this.L.choices, nearFromLevel(this.level));
    const ask = flash ? T.flashAsk() : T.mercuryStayAsk();
    const short = () => (this.craters?.visible ? T.mercuryStayAsk() : ask);
    let right = null;
    this.question('quantity', n, {
      short,
      hint: async (said = []) => { // she counts them: no number is said before her answer
        if (!this.craters) return;
        await this.revealCraters();
        if (!this.alive || this.phase !== 'choosing') return;
        this.say([...said, ...short()]);
        await this.pointAlong(this.craterDots, (c) => this.lightCrater(c, true));
        if (this.phase === 'choosing') this.craterDots.forEach((c) => this.lightCrater(c, false)); // (her answer counts them lit)
      },
      simplify: () => { this.revealCraters(); this.removeOption(this.lastWrong?.parent ? this.lastWrong : this.blocks.find((b) => b !== right && b.parent)); },
      reveal: () => right && this.hint(right, () => this.phase !== 'choosing'),
    }, { options: nums.length });
    ui.bubble({ big: '?', pic: '🪨', onTap: () => this.replay(), passthrough: true });
    if (flash) {
      await this.say(T.flashStart());
      if (!this.alive) return;
      this.makeCraters(n);
      await wait(LOOK_MS);
      if (!this.alive) return;
      await this.hideCraters();
      if (!this.alive) return;
    } else this.makeCraters(n);
    const done = new Promise((resolve) => { this.resolveRound = resolve; });
    await this.makeTiles(nums);
    if (!this.alive) return;
    right = this.blocks.find((b) => b.userData.num === n);
    if (flash) this.ask(ask); else this.askAfter(this.talk, ask);
    this.phase = 'choosing';
    await done;
    if (!this.alive) return;
    this.clearRound();
  }

  clearRound() {
    const stuff = [...this.blocks];
    if (this.craters) stuff.push(this.craters);
    for (const o of stuff) {
      this.untap(o);
      o.traverse((x) => {
        if (x.geometry) x.geometry.dispose();
        for (const m of [x.material].flat()) if (m) m.dispose();
      });
      o.removeFromParent();
    }
    this.roundMaps.forEach((map) => map.dispose());
    this.roundMaps = [];
    this.blocks = [];
    this.craters = null;
    this.craterDots = [];
    this.lastWrong = null;
    this.resolveRound = null;
  }

  async round(r) {
    if (r === 0) {
      await this.landed;
      if (!this.alive) return;
      await this.say(T.mercuryStart());
    }
    if (!this.alive) return;
    await this.craterRound();
    if (!this.alive) return;
    this.phase = 'clearing';
  }

  doneLine() { return T.mercuryDone(); }

  success(at) {
    super.success(null);
    this.cheer(2);
    if (at) sparkle(this, at, { count: 8 });
  }

  exit() {
    super.exit();
    this.clearRound();
    this.maps.forEach((map) => map.dispose());
    this.mats.forEach((m) => m.dispose());
    this.portrait?.dispose();
  }
}
