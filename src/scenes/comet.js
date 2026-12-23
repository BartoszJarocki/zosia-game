import * as THREE from 'three';
import { animate, ease, wait, camera } from '../engine.js';
import { mat, mesh } from '../models.js';
import { makeRocket } from '../world/rocket.js';
import { spaceSky, surface } from '../world/space-art.js';
import { sparkle } from '../fx/particles.js';
import { labelTexture, texture } from '../textures.js';
import { showLetter, letterWord } from '../config.js';
import { sfx } from '../audio.js';
import { T } from '../lang/pl.js';
import { cometLetters, cometPlan, skyEdge } from '../levels/comet.js';
import { ALL_LETTERS, LEVELS } from '../levels/data.js';
import { paced } from '../levels/easier.js';
import { getTargetSpeed } from '../progress.js';
import * as ui from '../ui.js';
import { Mission } from './mission.js';

// A comet leaves once its tail (it reaches 2.8 right of the centre) is past the left edge and comes in from beyond the
// right edge (its glow is 1.05 round it), so it never appears or disappears inside the sky. SWAY is the camera's
// drift. A comet can be caught while its whole letter (0.6 either side of the centre, standing 0.6 in front of the
// comet, where the screen is 0.3 narrower) is on screen. Outside that it flies up to 7 times faster, so one that has
// left is soon back.
const TAIL = 2.8, GLOW = 1.05, LABEL = 0.6, NEAR = 0.3, SWAY = 0.3;
const OUT_LEFT = TAIL + SWAY, OUT_RIGHT = GLOW + SWAY, READ = LABEL + NEAR + SWAY;
const RAMP = 1.2, SURGE = 6;
const smooth = (t) => t * t * (3 - 2 * t);
// How far beyond its readable part a comet is after so much flying at the level's speed, every STEP of it.
const STEP = 0.002, BEYOND = [0];
while (BEYOND.at(-1) < OUT_LEFT + READ) BEYOND.push(BEYOND.at(-1) + STEP * (1 + SURGE * smooth(Math.min(1, BEYOND.at(-1) / RAMP))));
const beyond = (flown) => {
  const i = Math.min(BEYOND.length - 2, Math.floor(flown / STEP));
  return BEYOND[i] + (BEYOND[i + 1] - BEYOND[i]) * (flown / STEP - i);
};
const flownTo = (far) => {
  const i = BEYOND.findIndex((b) => b >= far);
  return STEP * (i - (BEYOND[i] - far) / (BEYOND[i] - BEYOND[i - 1]));
};
const COMING = flownTo(OUT_RIGHT + READ), GOING = flownTo(OUT_LEFT + READ);

/**
 * A lane's way across a screen that reaches `edge`, from beyond the right edge to past the left one: how long it is,
 * counted as flying at the level's speed, and where a comet is a given part (0 to 1) of the way along.
 */
function way(edge) {
  const half = edge - READ, long = COMING + 2 * half + GOING;
  return {
    long,
    at(part) {
      const d = part * long;
      if (d < COMING) return half + beyond(COMING - d);
      if (d < COMING + 2 * half) return half - (d - COMING);
      return -half - beyond(d - COMING - 2 * half);
    },
  };
}

// Two limits for a clip that never comes. Both are well over what is heard in a normal round: the praise is 4.5 s at
// most and the letter after it 2.3 s.
const DEAF_MAX_S = 10; // from the comets coming: after this they can be caught, heard or not
const PRAISE_MAX_MS = 10000; // after this the praise holds back nothing
// Four lanes, all below the speech bubble (it fills the top left, down to a third of the screen: a lane above these
// passed under it, hid the comet and sent a tap on it to the bubble), clear of the rocket below them.
// A comet is 1.16 tall and the lanes are 1.25 apart, less what their bob and the camera's tilt take: two comets side by
// side in neighbouring lanes would just meet, so glide also keeps them apart along the way.
const LANES = [1.65, 2.9, 4.15, 5.4];

function tailTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 128;
  const c = canvas.getContext('2d');
  const grad = c.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.3, '#c9f4ff');
  grad.addColorStop(1, 'rgba(190,235,255,0)');
  c.fillStyle = grad;
  c.beginPath();
  c.moveTo(0, 64);
  c.quadraticCurveTo(90, 8, 256, 20);
  c.quadraticCurveTo(150, 64, 256, 108);
  c.quadraticCurveTo(90, 120, 0, 64);
  c.fill();
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function makeComet(letter, tailMap, haloMap) {
  const g = new THREE.Group();
  const body = mesh(new THREE.SphereGeometry(0.58, 24, 18), new THREE.MeshStandardMaterial({
    color: '#eafcff', emissive: '#7dd3fc', emissiveIntensity: 0.45, roughness: 0.25,
  }), { shadow: false });
  const tail = mesh(new THREE.PlaneGeometry(2.6, 0.9), new THREE.MeshBasicMaterial({
    map: tailMap, transparent: true, opacity: 0.9, depthWrite: false,
  }), { x: 1.5, shadow: false });
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: haloMap, color: '#bfefff', transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  halo.scale.setScalar(2.1);
  const label = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), new THREE.MeshBasicMaterial({
    map: labelTexture(letter, { fg: '#1e4fbf' }), transparent: true, depthWrite: false,
  }));
  label.position.set(0, 0.04, 0.6);
  tail.renderOrder = 1;
  label.renderOrder = 2;
  g.add(tail, halo, body, label);
  g.userData.body = body;
  g.userData.label = label;
  return g;
}

// "Comet Catch": catch every comet with the asked letter, counting them as they come.
export class CometMission extends Mission {
  constructor(game) {
    super(game, 'comet');
    this.L = paced(this.L, LEVELS.comet[this.level - 1], getTargetSpeed());
    this.view = { pos: new THREE.Vector3(0, 8, 14), look: new THREE.Vector3(0, 4.6, 0), minWidth: 15 };
    this.post = { tilt: 0, ao: false };
    this.bubbleAt = 'left';
    this.phase = 'starting';
    this.comets = [];
    this.maps = [];
    this.speedK = 1;
    this.pace = 0;
  }

  build() {
    this.maps.push(spaceSky(this.scene));
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#d9d1ed', 2.4));
    const sun = new THREE.DirectionalLight('#fff6eb', 2);
    sun.position.set(-6, 14, 10);
    this.scene.add(sun);

    this.tailMap = tailTexture();
    this.haloMap = texture(128, (c, size) => {
      const g = c.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.4, 'rgba(255,255,255,0.4)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, size, size);
    });
    this.maps.push(this.tailMap, this.haloMap);

    this.sun = mesh(new THREE.SphereGeometry(2.6, 40, 28), new THREE.MeshBasicMaterial({ map: surface('sun') }), { y: 3.4, z: -7, shadow: false });
    this.sun.userData.dynamic = true;
    this.maps.push(this.sun.material.map);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.haloMap, color: '#ffcf57', transparent: true, opacity: 0.65, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    glow.scale.setScalar(11);
    this.sun.add(glow);
    this.scene.add(this.sun);

    this.rocket = makeRocket();
    this.rocket.position.set(-5.9, 0.12, 0.4);
    this.rocket.scale.setScalar(0.5);
    this.rocket.userData.flame.visible = false;
    this.scene.add(this.rocket);
    this.net = new THREE.Group();
    this.net.add(mesh(new THREE.TorusGeometry(0.44, 0.055, 8, 24), mat('#f3f7ff'), { shadow: false }));
    this.net.add(new THREE.Mesh(new THREE.CircleGeometry(0.4, 24), new THREE.MeshBasicMaterial({
      color: '#bfe9ff', transparent: true, opacity: 0.22, depthWrite: false,
    })));
    this.net.add(mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.1, 8), mat('#f3f7ff'), { y: -0.6, shadow: false }));
    this.net.position.set(0.95, 0.45, 0.15);
    this.rocket.add(this.net);
    this.onUpdate((dt, t) => {
      this.rocket.position.y = 0.12 + Math.sin(t * 0.8) * 0.05;
    });

    this.onUpdate((dt, t) => {
      this.sun.position.x = -skyEdge(this.view, camera.aspect, camera.fov, this.sun.position.y) * 1.5; // the comets fly towards the Sun, so every tail points away from it
      this.glide(dt, t);
    });
    this.scene.traverse((o) => { o.castShadow = false; o.receiveShadow = false; });
  }

  /** How far right of the middle the screen reaches in each lane, for the screen as it is now. */
  edges() {
    return LANES.map((y) => skyEdge(this.view, camera.aspect, camera.fov, y));
  }

  glide(dt, t) {
    if (!this.comets.length) return;
    this.waited += dt;
    const edges = this.edges(), ways = edges.map(way);
    // One clock for all: each comet stays the same part of its way ahead of the next, so the gaps the plan set last as
    // long as the round (flown one by one they drifted, and heads met). The ways differ by a few percent in length, so
    // the lanes' speeds do too.
    const long = ways.reduce((sum, w) => sum + w.long, 0) / ways.length;
    this.flown = (this.flown + this.pace * this.speedK * dt / long) % 1;
    for (const c of this.comets) {
      const d = c.userData, edge = edges[d.lane];
      c.position.x = ways[d.lane].at((this.flown + d.part) % 1); // (gone off the left: in from the right)
      c.position.y = LANES[d.lane] + Math.sin(t * 0.9 + d.phase) * 0.06;
      c.rotation.z = Math.sin(t * 1.1 + d.phase) * 0.05 + Math.sin(t * 18) * 0.2 * d.wobble;
      d.wobble = Math.max(0, d.wobble - dt * 2.5);
      this.catchable(c, Math.abs(c.position.x) <= edge - READ);
    }
  }

  /** A comet can be tapped while its letter is on screen. */
  catchable(c, on) {
    if (on && !c.userData.onTap) this.tappable(c, () => this.tapComet?.(c));
    else if (!on && c.userData.onTap) this.untap(c);
  }

  /** It grows for a moment and settles back (its place is glide's, so its size is what moves). */
  bounce(c) {
    animate(260, (t) => c.scale.setScalar(1 + Math.sin(t * Math.PI) * 0.18), ease.linear);
  }

  /** The letter is heard: what she taps from now on is an answer. */
  noteHeard(heard = []) {
    super.noteHeard(heard);
    if (heard.some((line) => this.letterLines?.includes(line))) this.knows = true;
  }

  /** Back with the letter still unheard (she left as it was said): it is said again now, not at the first clue. */
  resumed(ms) {
    super.resumed(ms);
    if (!this.knows && this.aid && !this.aid.queued && !this.speaking) this.ask(this.prompt);
  }

  catchComet(c) {
    sfx.pop();
    const to = this.net.getWorldPosition(new THREE.Vector3());
    this.jumpTo(c, to, { height: 0.8, ms: 320 }).then(() => {
      c.removeFromParent();
      sparkle(this, to, { count: 10, size: 0.1 });
      this.net.scale.setScalar(1.35);
      animate(280, (t) => this.net.scale.setScalar(1 + 0.35 * (1 - t)), ease.out);
    });
  }

  async round(r) {
    if (r === 0) await this.greet(T.cometStart());
    await this.keep; // (she outran her praise and the last one still waits: these comets come as it begins)
    if (!this.alive) return;
    return new Promise((resolve) => {
      const pool = [...this.L.pool];
      const named = this.L.ask === 'name'; // the letter is only said: she has to know it
      const skill = named ? 'letterAudio' : 'letterVisual';
      const target = this.pick(skill, pool);
      this.last = target;
      this.phase = 'catch';
      this.speedK = 1;
      this.waited = 0; // seconds of flying since these comets came
      this.flown = 0; // how far round they have all flown, as a part of their way
      let popped = 0, done = false, lastWrong = null, help = 0;
      this.letterLines = [...T.cometAsk(target), ...T.letterLike(target)]; // (either one tells her the letter)
      this.knows = !named; // she can tell which letter: it is on screen, or she has heard it
      this.keepWhole(this.talk); // (the praise for the last letter, said while these comets come)

      const letters = cometLetters({ ...this.L, alphabet: ALL_LETTERS }, target, pool);
      const plan = cometPlan(this.L);
      this.pace = plan.speed;

      const letter = showLetter(target), emoji = letterWord(target)[1];
      const bubble = (big, pic = '') => ui.bubble({ big, pic, onTap: () => this.replay() });
      const showAsked = () => (named ? bubble('?', '☄️') : bubble(letter));

      const floatAway = (c) => {
        if (!c || c.userData.popped) return;
        c.userData.popped = true;
        this.untap(c);
        this.comets = this.comets.filter((x) => x !== c);
        animate(400, (t) => {
          c.position.x -= t * 1.5;
          c.scale.setScalar(Math.max(0.001, 1 - t));
        }, ease.in).then(() => c.removeFromParent());
      };

      const tap = async (c) => {
        if (done || c.userData.popped) return;
        if (!this.knows) {
          if (this.waited < DEAF_MAX_S) { sfx.tick(); this.bounce(c); return; } // (not an answer: she cannot know yet what to catch)
          this.learn.unscored(); // (the letter never came: she plays on, and a miss is not hers)
        }
        this.poke();
        if (c.userData.letter !== target) {
          lastWrong = c;
          this.wrong(c.userData.letter, { obj: c.userData.body, said: this.lookalikeNo(target, c.userData.letter) });
          c.userData.wobble = 1;
          return;
        }
        c.userData.popped = true;
        this.untap(c);
        this.comets = this.comets.filter((x) => x !== c);
        this.catchComet(c);
        popped++;
        const unasked = this.aid?.queued;
        this.correct(target);
        if (popped < this.L.targets) {
          this.question(skill, target, hooks, { options: choices() });
          if (help) this.helped(help);
          if (named && help > 1) showAsked(); // (the next comet is a new question: the clue's picture or the shown letter goes)
          const counted = this.say([...this.yes(), ...T.number(popped)]);
          if (unasked) this.askAfter(counted, T.cometAsk(target)); // (she was quicker than the question: she still hears the letter)
          return counted;
        }
        done = true;
        this.phase = 'solved';
        this.stopIdle();
        sfx.good();
        this.success(this.net.getWorldPosition(new THREE.Vector3()), { big: true });
        this.talk = this.say([...this.yes(), ...T.number(popped), ...T.cometRoundDone()], { endMs: PRAISE_MAX_MS }); // (the next comets come up meanwhile)
        rest.forEach(floatAway);
        this.tapComet = null;
        resolve();
      };

      const edges = this.edges();
      const rest = letters.map((l, i) => {
        const { lane, phase } = plan.comets[i], edge = edges[lane];
        const c = makeComet(l, this.tailMap, this.haloMap);
        Object.assign(c.userData, { letter: l, lane, part: phase, phase: Math.random() * 6, tapHeight: 0, wobble: 0 });
        c.position.set(way(edge).at(phase), LANES[lane], 0);
        this.scene.add(c);
        this.catchable(c, Math.abs(c.position.x) <= edge - READ);
        return c;
      });
      this.comets = rest;
      this.tapComet = tap;

      const live = (x) => x.userData.onTap !== undefined;
      const hooks = {
        short: T.cometAsk(target),
        hint: () => { // her letter's picture word, said ("Be jak banan!") and shown when the letter was not
          help = Math.max(help, 2);
          this.speedK = 0.6;
          if (named) bubble('', emoji);
          return T.letterLike(target);
        },
        simplify: () => {
          const wrong = this.comets.filter((x) => x.userData.letter !== target);
          floatAway(lastWrong?.parent ? lastWrong : wrong.find(live) ?? wrong[0]);
        },
        reveal: () => {
          help = 3;
          this.knows = true;
          if (named) bubble(letter, emoji);
          this.comets.filter((x) => x.userData.letter === target).forEach((x) => {
            this.hint(x, () => done || x.userData.popped);
          });
        },
      };
      // Several comets can be right at once, so a guess is right more often than 1 in n.
      const choices = () => this.comets.length / (this.L.targets - popped);

      this.question(skill, target, hooks, { options: choices() });
      showAsked();
      this.askAfter(Promise.all([wait(500), this.talk]), T.cometAsk(target));
    });
  }

  doneLine() { return [...T.cometDone(), ...T.cometFact()]; }

  success(at, options) {
    super.success(null, options);
    if (at) sparkle(this, at, { count: 6 });
  }

  exit() {
    super.exit();
    this.maps.forEach((map) => map.dispose());
  }
}
