// The living things of the island. A tap on one of the eight makes it stir for a reason she can see (wind, rain, a door),
// Chase says one true sentence about it, and a picture of that opens beside it (world/island-facts.js). The next tap,
// on the thing or on its picture, tells the next of its four facts. After a game Chase may ask a riddle about one of
// them (ask). A tap that hits nothing opens a flower in the grass, puffs the
// sand or leaves a ring on the water. The ground also catches those taps so that a place starts only from its own spot
// (the engine's fallback otherwise gives the nearest place any tap within 14 % of the screen).
import * as THREE from 'three';
import { animate, ease, camera } from '../engine.js';
import { makeKitten, mat, mesh, rbox } from '../models.js';
import { dust } from '../fx/particles.js';
import { paintWhole } from '../fx/optimize.js';
import { say, sfx } from '../audio.js';
import { strayTarget } from '../input/stray.js';
import { T, ISLAND_FACTS, WINTER_FACTS } from '../lang/pl.js';
import { noteTold } from '../adventure/rewards.js';
import { ASKS } from '../adventure/after-game.js';
import { learning } from '../learning/events.js';
import { ISLAND_SHOWS, WINTER_SHOWS } from '../world/island-facts.js';
import { FRAME } from '../world/fact-stage.js';
import { makeBigButterfly, makeFlower, makeLawnFlower, makeNest, makeSongbird } from '../world/island-life.js';
import { makeCloud, makeTree } from '../world/nature.js';

const GRASS_R = 23.6, SAND_R = 27;
/** Where the things stand that are here only for their facts: [x, z, how much lawn they keep clear]. */
export const LIVING_SPOTS = { flower: [-8.6, 7.6, 1.2], nest: [-13.4, 13.1, 1.8], tree: [18.4, -10.4, 2], cloud: [10.2, 3.4, 2.4] };
const LAWN = ['#f472b6', '#a78bfa', '#fb923c', '#60a5fa', '#fde047'];
const PICTURE = { far: 14, near: 4, wide: 0.62, high: 0.42, edge: 14, seconds: 6, after: 1.2 }; // (it stays at least this long, and this long after the line)

/** Add them all. { boats, lighthouse, windmill, houses } come from the hub. nearRoad(x, z): bare earth there. */
export function addLiving(hub, { boats = [], lighthouse, windmill, houses = [], nearRoad = () => false }) {
  const living = new Living(hub);
  boats.forEach((b) => sailing(living, b));
  if (lighthouse) beacon(living, lighthouse);
  if (windmill) whirl(living, windmill);
  houses.forEach((h, i) => peekaboo(living, h, i));
  appleTree(living);
  nest(living);
  if (hub.season !== 'winter') butterfly(living); // (they sleep through it, and nothing is in flower)
  cloud(living);
  living.dropGround = ground(hub, nearRoad);
  hub.onUpdate(() => living.move());
  return living;
}

/** A riddle: how long she may be quiet before Chase asks again, then before the right thing stirs, then before he lets it go (ms). */
const QUIET = 8000;
const step = new THREE.Matrix4();
const pictureWidth = () => Math.min(innerWidth * PICTURE.wide, innerHeight * PICTURE.high * FRAME.width / FRAME.height);

class Living {
  constructor(hub) {
    this.hub = hub;
    this.shows = new Map(); // every picture once, built when it is first asked for
    this.things = {}; // kind: [{ obj, stir }]
    this.open = null; // the picture on screen
    this.question = null; // the riddle Chase has asked
    this.frame = new THREE.Group();
    this.frame.visible = false;
    this.frame.userData.dynamic = true;
    this.frame.matrixAutoUpdate = false;
    this.tail = mesh(new THREE.ShapeGeometry(new THREE.Shape([[-0.15, 0], [0.15, 0], [0, 0.36]].map(([x, y]) => new THREE.Vector2(x, y)))), new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide }), { shadow: false });
    this.tail.userData.dynamic = true;
    this.panel = new THREE.Mesh(new THREE.PlaneGeometry(FRAME.width, FRAME.height), new THREE.MeshBasicMaterial({ visible: false }));
    this.panel.position.z = 0.1;
    this.panel.visible = false;
    this.frame.add(this.tail, this.panel);
    hub.scene.add(this.frame);
    hub.tappable(this.panel, () => this.open?.again?.(), { directOnly: true });
  }

  /** obj answers taps with the facts of kind; stir() is what it does itself. */
  tell(kind, obj, stir) {
    (this.things[kind] ||= []).push({ obj, stir });
    this.answer(obj, () => { stir(); if (this.question) this.reply(kind, obj); else this.tellNext(kind, obj); });
  }

  /** obj answers taps with tell(), unless the island is asleep or she is on her way. */
  answer(obj, tell) {
    this.hub.tappable(obj, () => {
      const { hub } = this;
      if (hub.night) return hub.asleep && hub.sleepy(T.asleep());
      if (!hub.busy) tell();
    });
  }

  /** The spot a thing's picture points to. */
  spot(obj) {
    const at = obj.getWorldPosition(new THREE.Vector3());
    at.y += (obj.userData.tapHeight ?? 0.8) * obj.scale.y;
    return at;
  }

  inView({ obj }) {
    const { x, y, z } = this.spot(obj).project(camera);
    return Math.abs(x) < 0.95 && Math.abs(y) < 0.95 && z < 1;
  }

  /** The kinds of which she can see one now. */
  onScreen() { return Object.keys(this.things).filter((kind) => this.things[kind].some((thing) => this.inView(thing))); }

  /** One of them stirs by itself, without a word. Returns where. */
  stir(kind) {
    const thing = this.things[kind].find((t) => this.inView(t)) ?? this.things[kind][0];
    thing.stir();
    return this.spot(thing.obj);
  }

  /** The next fact about it; while a riddle waits, Chase asks it once more after the fact. */
  tellNext(kind, obj) {
    const i = noteTold(kind) % ISLAND_FACTS[kind].length; // (kept between days: she goes on where she was)
    return this.asking((ask) => this.tellFact(kind, i, obj, { after: ask }));
  }

  tellFact(kind, i, obj, { before = [], after = [] } = {}) {
    const snowy = this.hub.season === 'winter' && i === 0 && WINTER_FACTS[kind];
    return this.explain(kind, i, obj, { lines: [...before, snowy || ISLAND_FACTS[kind][i], ...after], make: snowy ? WINTER_SHOWS[kind] : undefined, again: () => this.tellNext(kind, obj) });
  }

  // ---------- the riddle ----------
  /** Chase asks which living thing it is. She may answer, look at something else first, or drive off: nothing is ever wrong. */
  ask(kind) {
    this.question = { kind, misses: 0, help: 0, turn: 0, heardAt: null, quietAt: Infinity, options: this.onScreen().length };
    return this.asking((ask) => say([...T.riddle(), ...ask]));
  }

  /** Say something that ends with the riddle: talk(its line). The quiet is counted from the end of it. */
  async asking(talk) {
    const q = this.question, turn = q && ++q.turn;
    if (q) q.quietAt = Infinity;
    await talk(q ? T.islandAsk(q.kind, this.hub.season) : []);
    if (!q || this.question !== q || q.turn !== turn || !this.hub.alive) return;
    q.quietAt = performance.now();
    q.heardAt ??= q.quietAt;
    if (q.misses > 1 && q.help < 2) this.clue();
  }

  /** She taps Chase, or is quiet: the riddle again. */
  askAgain() {
    this.question.help = Math.max(1, this.question.help);
    return this.asking(say);
  }

  /** The right one stirs by itself, and they look at it. */
  clue() {
    const { hub, question: q } = this, at = this.stir(q.kind);
    q.help = 2;
    q.quietAt = performance.now();
    for (const who of [hub.pup, hub.girl]) who.userData.lookAt(at, 3);
  }

  /** She taps a living thing while the riddle waits. */
  reply(kind, obj) {
    const q = this.question, right = kind === q.kind;
    learning.emit({ mission: 'island', skill: 'nature', item: q.kind, correct: right, firstTry: q.misses === 0, attempt: q.misses + 1, options: q.options,
      latencyMs: q.heardAt === null ? 0 : performance.now() - q.heardAt, assistLevel: [0, 1, 3][q.help], ...(!right && { errorType: 'wrongChoice', chosen: kind }) });
    if (right) {
      this.question = null;
      this.hub.pup.userData.setHappy(2);
      return this.tellFact(kind, ASKS[kind], obj, { before: T.yes() });
    }
    if (++q.misses > 2) this.question = null; // (she would rather look round)
    return this.tellNext(kind, obj);
  }

  /** While the riddle waits: once more, then the right one stirs, then he lets it go. */
  wait(now) {
    const q = this.question;
    if (!q || now - q.quietAt < QUIET) return;
    if (document.querySelector?.('.parent-view')) q.quietAt = now; // (a grown-up is reading)
    else if (!q.help) this.askAgain();
    else if (q.help === 1) this.clue();
    else this.question = null;
  }

  /** Say the lines and show their picture. again(): what a tap on the picture does. */
  async explain(kind, i, obj, { lines, make, again }) {
    const open = this.show(kind, i, obj, make);
    open.again = again;
    await say(lines);
    if (this.open !== open || !this.hub.alive) return;
    open.until = Math.max(open.until, performance.now() + PICTURE.after * 1000);
    if (this.hub.cutShort) { this.hub.cutShort = false; say(this.hub.invite); } // (her tap cut off the invitation: once more)
  }

  show(kind, i, obj, make = ISLAND_SHOWS[kind]?.[i]) {
    this.clear();
    const key = `${kind} ${i}`;
    if (!this.shows.has(key)) this.shows.set(key, make());
    const picture = this.shows.get(key), from = performance.now();
    this.frame.add(picture);
    this.frame.visible = this.panel.visible = true;
    picture.userData.move(0);
    this.open = { kind, i, obj, picture, spot: this.spot(obj), from, until: from + (picture.userData.lasts ?? PICTURE.seconds) * 1000 };
    this.fit();
    return this.open;
  }

  /** How far down the screen a picture reaches that hangs at the top (pixels). */
  pictureHeight() { return PICTURE.edge + pictureWidth() * FRAME.height / FRAME.width; }

  /** Beside the thing on the screen, above it where there is room, and always whole. In the garden it hangs at the top, clear of every flower. */
  fit() {
    const { spot, from, closing } = this.open, { near } = this.hub, W = innerWidth, H = innerHeight, far = near ? PICTURE.near : PICTURE.far;
    const high = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * far, px = high / H;
    const p = spot.clone().project(camera), x = (p.x + 1) / 2 * W, y = (1 - p.y) / 2 * H;
    const w = pictureWidth(), h = w * FRAME.height / FRAME.width, gap = H * 0.06, { edge } = PICTURE;
    const above = near || y - gap - h > H * 0.1;
    const cx = THREE.MathUtils.clamp(x, w / 2 + edge, W - w / 2 - edge), cy = near ? h / 2 + edge : THREE.MathUtils.clamp(above ? y - gap - h / 2 : y + gap + h / 2, h / 2 + edge, H - h / 2 - edge);
    const now = performance.now(), k = ease.out(Math.min(1, (now - from) / 280)) * (closing ? 1 - Math.min(1, (now - closing) / 220) : 1);
    // it grows out of the thing and goes back into it, flat to the screen; its box leans along her line of sight, so its
    // back never shows beside the rim
    const mx = (x + (cx - x) * k - W / 2) * px, my = (H / 2 - y - (cy - y) * k) * px, size = Math.max(0.001, k * w * px / FRAME.width);
    camera.updateMatrixWorld();
    this.frame.matrix.copy(camera.matrixWorld).multiply(step.makeTranslation(mx, my, -far))
      .multiply(step.set(1, 0, -mx / far, 0, 0, 1, -my / far, 0, 0, 0, 1, 0, 0, 0, 0, 1)).multiply(step.makeScale(size, size, size * 1.6)); // (deep enough for the rim to cover the edge of the painted back)
    this.frame.matrixWorldNeedsUpdate = true;
    const unit = FRAME.width / w, side = above ? -1 : 1;
    this.tail.position.set(THREE.MathUtils.clamp((x - cx) * unit, -FRAME.width / 2 + 0.4, FRAME.width / 2 - 0.4), side * (FRAME.height / 2 - 0.02), 0.01);
    this.tail.rotation.z = side > 0 ? 0 : Math.PI;
    this.tail.visible = !near; // (it would point at a flower in between)
    return !closing || now - closing < 220;
  }

  move() {
    const now = performance.now();
    this.wait(now);
    if (!this.open) return;
    if (!this.open.closing && now > this.open.until) this.open.closing = now;
    if (!this.fit()) return this.clear();
    this.open.picture.userData.move((now - this.open.from) / 1000);
  }

  clear() {
    this.open?.picture.removeFromParent();
    this.open = null;
    this.frame.visible = this.panel.visible = false;
  }

  /** (the pictures that are not on screen are freed with the rest) */
  drop() {
    this.question = null;
    this.dropGround();
    this.clear();
    for (const picture of this.shows.values()) this.hub.scene.add(picture);
  }
}

/** A sailing boat: the wind takes it for a moment. (Its own tick sails it round the bay; this rides on top.) */
function sailing(living, boat) {
  const sail = boat.userData.tick;
  let gust = 0;
  boat.userData.tick = (dt, t) => { sail(dt, t); boat.position.y += gust * 0.35; boat.rotation.z -= gust * 0.22; };
  boat.userData.tapHeight = 1;
  living.tell('boat', boat, () => {
    sfx.whoosh();
    animate(1800, (k) => { gust = Math.sin(k * Math.PI); }, ease.inOut);
  });
}

/** The lighthouse: its lamp flashes twice and the beam goes round. */
function beacon(living, lh) {
  let lamp = null, pivot = null, beam = null;
  lh.traverse((o) => {
    if (o.userData.tick) pivot = o;
    if (o.material?.emissiveIntensity === 3.5) lamp = o;
  });
  beam = pivot?.children[0];
  if (!lamp || !pivot || !beam) return;
  lamp.material = lamp.material.clone(); // (the shared one lights other scenes too)
  const turn = pivot.userData.tick;
  let fast = 0;
  pivot.userData.tick = (dt, t) => { turn(dt, t); pivot.rotation.y += dt * fast; };
  lh.userData.tapHeight = 6;
  living.tell('lighthouse', lh, () => {
    animate(2600, (k) => {
      const flash = Math.sin(k * Math.PI * 2) ** 2;
      lamp.material.emissiveIntensity = 3.5 + flash * 10;
      beam.material.opacity = 0.18 + flash * 0.4;
      fast = 3 * Math.sin(k * Math.PI);
    }, ease.linear);
  });
}

/** Balloon Hill's windmill: a gust, and the sails go round. (A real thing: it wins over the place's tap zone.) */
function whirl(living, w) {
  let sails = null;
  w.traverse((o) => { if (o.userData.tick) sails = o; });
  if (!sails) return;
  const turn = sails.userData.tick;
  let fast = 0;
  sails.userData.tick = (dt, t) => { turn(dt, t); sails.rotation.z -= dt * fast; };
  w.userData.tapHeight = 3;
  living.tell('windmill', w, () => {
    sfx.whoosh();
    animate(2600, (k) => { fast = 7 * Math.sin(k * Math.PI); }, ease.linear);
  });
}

/** A model that never moves here: one drawing, merged with the rest of the scenery (fx/optimize.js: no data = static). */
function still(model) {
  paintWhole(model);
  model.traverse((o) => { o.userData = {}; });
}

/** The thing itself stays merged scenery: an invisible box over it takes the tap. at: how high its picture points to. */
function tapBox(home, [w, h, d], at) {
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ visible: false }));
  box.position.y = h / 2;
  box.userData.tapHeight = at - h / 2;
  home.add(box);
  return box;
}

/** A house: its door opens, the kitten that lives there looks out, and goes back in. */
function peekaboo(living, house, i) {
  const { hub } = living;
  const hinge = new THREE.Group();
  hinge.position.set(-0.3, 0, 1.12); // the door's left edge, just in front of the painted one (house-local)
  hinge.add(mesh(rbox(0.6, 1.0, 0.07, 0.04), mat('#8b4513'), { x: 0.3, y: 0.5 }));
  hinge.add(mesh(new THREE.SphereGeometry(0.045, 8, 6), mat('#fbbf24', { metalness: 0.5 }), { x: 0.5, y: 0.5, z: 0.05, shadow: false }));
  hinge.userData.dynamic = true;
  house.add(hinge);
  let kitten = null, open = false;
  const box = tapBox(house, [2.4, 2.6, 2.3], 1.3);
  living.tell('house', box, async () => {
    if (open) return;
    open = true;
    if (!kitten) {
      kitten = makeKitten(['#9ca3af', '#f8fafc', '#fb923c', '#374151'][i % 4]);
      kitten.userData.tick = (dt, t) => kitten.userData.idle(t);
      kitten.userData.dynamic = true;
      house.add(kitten);
      hub.collect(kitten);
    }
    kitten.position.set(0, 0, 0.75);
    kitten.scale.setScalar(0.001);
    sfx.doors();
    await animate(350, (k) => { hinge.rotation.y = -1.7 * k; }, ease.out);
    setTimeout(() => hub.alive && sfx.meow(), 150);
    await animate(450, (k) => { kitten.position.z = 0.75 + 0.6 * k; kitten.scale.setScalar(Math.max(0.001, 0.75 * k)); }, ease.back);
    await animate(1600, () => {}, ease.linear);
    await animate(350, (k) => { kitten.position.z = 1.35 - 0.6 * k; kitten.scale.setScalar(Math.max(0.001, 0.75 * (1 - k))); }, ease.in);
    await animate(350, (k) => { hinge.rotation.y = -1.7 * (1 - k); }, ease.inOut);
    open = false;
  });
}

/** What falls out of the apple tree when it is touched: [colour, shape, does it roll]. */
const FROM_TREE = { spring: ['#ffd3e0', [0.7, 0.2, 0.7]], summer: ['#ec5c55', [1, 1, 1], true], autumn: ['#ec5c55', [1, 1, 1], true], winter: ['#f7fbff', [1.7, 0.9, 1.4]] };

/** An apple tree. An apple falls out of it; in spring a blossom, in winter some snow. */
function appleTree(living) {
  const { hub } = living, [x, z] = LIVING_SPOTS.tree, tree = makeTree({ type: 'apple', scale: 1.15, seed: 7, season: hub.season });
  tree.position.set(x, 0, z);
  const box = tapBox(tree, [1.7, 2.1, 1.6], 1.6); // (no wider: a shell for the harbour lies on the sand behind it)
  const [color, wide, rolls] = FROM_TREE[hub.season], apple = mesh(new THREE.SphereGeometry(0.17, 14, 10).scale(...wide), mat(color, { roughness: 0.5 }), { shadow: false });
  apple.userData.dynamic = true;
  apple.visible = false;
  hub.scene.add(tree, apple);
  let falls = 0;
  living.tell('tree', box, async () => {
    const mine = ++falls;
    sfx.rustle();
    apple.visible = true;
    apple.scale.setScalar(1);
    await animate(1100, (k) => {
      const drop = Math.min(1, k / 0.55), roll = rolls ? Math.max(0, (k - 0.55) / 0.45) : 0;
      apple.position.set(x - 0.5 - roll * 0.8, 1.7 - 1.53 * drop * drop + Math.sin(roll * Math.PI) * 0.18, z + 1.05 + roll * 0.25);
    }, ease.linear);
    await animate(5000, () => {}, ease.linear);
    if (mine === falls) await animate(400, (k) => apple.scale.setScalar(Math.max(0.001, 1 - k)), ease.in);
    if (mine === falls) apple.visible = false;
  });
}

/** A bird on its nest in a low tree. It flies once round the tree and comes back. */
function nest(living) {
  const { hub } = living, [x, z] = LIVING_SPOTS.nest, home = new THREE.Group(), tree = makeTree({ type: 'round', scale: 0.95, seed: 4, season: hub.season }), winter = hub.season === 'winter';
  tree.position.set(0, 0, 0);
  const twigs = makeNest(), bird = makeSongbird(), TOP = 2.35;
  twigs.position.set(0, TOP - 0.12, 0.35);
  twigs.scale.setScalar(1.5);
  still(twigs);
  twigs.visible = !winter; // (nobody nests in the snow: the bird sits on its branch)
  bird.scale.setScalar(1.35);
  bird.userData.dynamic = true;
  const rest = winter ? new THREE.Vector3(0, new THREE.Box3().setFromObject(tree).max.y + 0.12, 0) : new THREE.Vector3(-0.1, TOP + 0.18, 0.4);
  bird.position.copy(rest);
  home.position.set(x, 0, z);
  home.add(tree, twigs, bird);
  const box = tapBox(home, [2.6, 3.2, 2.4], 2.4);
  hub.scene.add(home);
  let flying = false;
  bird.userData.tick = (dt, t) => { if (!flying) bird.userData.pose({ nod: Math.max(0, Math.sin(t * 0.9)) ** 8 * 0.5 }); };
  living.tell('bird', box, async () => {
    if (flying) return;
    flying = true;
    sfx.chirp();
    await animate(2600, (k) => {
      const a = k * Math.PI * 2, r = 1.7 * Math.sin(k * Math.PI);
      bird.position.set(rest.x + Math.sin(a) * r, rest.y + Math.sin(k * Math.PI) * 0.9, rest.z + (1 - Math.cos(a)) * 0.5 * r);
      bird.rotation.y = -a + Math.PI * 2 * (k > 0.5 ? 1 : 0);
      bird.userData.pose({ fly: Math.sin(k * 80) * 0.8 });
    }, ease.inOut);
    bird.rotation.y = 0;
    flying = false;
  });
}

/** A butterfly on a big flower. It flies up and comes back for more. */
function butterfly(living) {
  const { hub } = living, [x, z] = LIVING_SPOTS.flower, bed = new THREE.Group();
  for (const [dx, dz, color, s] of [[0, 0, '#f472b6', 1.75], [-0.85, 0.35, '#fde047', 1.25], [0.75, 0.45, '#a78bfa', 1.3]]) {
    const f = makeFlower({ color, heart: color === '#fde047' ? '#f59e0b' : '#ffd23f' });
    f.userData.parts.head.rotation.x = -0.85;
    f.userData.open(1);
    still(f); // (these stay open)
    f.position.set(dx, 0, dz);
    f.scale.setScalar(s);
    bed.add(f);
  }
  const fly = makeBigButterfly(), rest = new THREE.Vector3(-0.25, 1.62, 0.2);
  fly.scale.setScalar(1.25);
  fly.position.copy(rest);
  fly.userData.dynamic = true;
  bed.add(fly);
  bed.position.set(x, 0, z);
  const box = tapBox(bed, [2.6, 2.6, 1.6], 1.5);
  hub.scene.add(bed);
  let up = 0;
  fly.userData.tick = (dt, t) => fly.userData.pose({ wings: up ? 0.45 + 0.42 * Math.sin(t * 24) : 0.3 + 0.24 * Math.sin(t * 1.7), sip: up ? 0 : 1 });
  living.tell('butterfly', box, async () => {
    if (up) return;
    up = 1;
    await animate(2400, (k) => {
      const a = k * Math.PI * 2;
      fly.position.set(rest.x + Math.sin(a) * 1.1, rest.y + Math.sin(k * Math.PI) * 1.2, rest.z + Math.sin(a * 2) * 0.3);
      fly.rotation.y = Math.cos(a) < 0 ? Math.PI : 0;
    }, ease.inOut);
    fly.rotation.y = 0;
    up = 0;
  });
}

/** A small cloud low over the lawn. It rains, and the flowers under it open; later they close again. In winter it snows. */
function cloud(living) {
  const { hub } = living, winter = hub.season === 'winter', [x, z] = LIVING_SPOTS.cloud, g = new THREE.Group(), HIGH = 3.7;
  const puff = makeCloud({ scale: 0.78, seed: 13 }), tone = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 1, emissive: '#dfefff', emissiveIntensity: 0.35 });
  puff.traverse((o) => { if (o.isMesh) o.material = tone; });
  puff.userData.dynamic = true;
  puff.userData.mergeOK = true;
  puff.position.y = HIGH;
  const flowers = (winter ? [] : LAWN).map((color, i) => {
    const f = makeLawnFlower(color, color === '#fde047' ? '#f59e0b' : '#ffd23f');
    f.position.set((i - 2) * 0.72, 0, (i % 2) * 0.7 - 0.2);
    f.scale.setScalar(1.15);
    f.userData.open(0);
    g.add(f);
    return f;
  });
  const N = 26, drops = new THREE.InstancedMesh(winter ? new THREE.SphereGeometry(0.09, 6, 5) : new THREE.SphereGeometry(0.05, 6, 5).scale(0.8, 2.6, 0.8), new THREE.MeshBasicMaterial({ color: winter ? '#a9cdf0' : '#3f9fe0' }), N), m = new THREE.Matrix4();
  drops.userData.dynamic = true;
  drops.visible = false;
  drops.frustumCulled = false;
  g.add(puff, drops);
  g.position.set(x, 0, z);
  g.userData.tapHeight = HIGH;
  hub.scene.add(g);
  let rains = 0, shut = 0, raining = false;
  const open = (k) => flowers.forEach((f, i) => f.userData.open(THREE.MathUtils.smoothstep(k, i * 0.1, 0.55 + i * 0.1)));
  puff.userData.tick = (dt, t) => {
    puff.position.x = Math.sin(t * 0.35) * 0.35;
    if (!raining) return;
    for (let i = 0; i < N; i++) {
      const k = (t * (winter ? 0.45 : 1.5) + ((Math.sin(i * 12.99) * 43758.5) % 1) + 1) % 1;
      drops.setMatrixAt(i, m.makeTranslation(((i * 0.7549) % 1 - 0.5) * 3.6, HIGH - 0.4 - k * (HIGH - 0.5), ((i * 0.5698) % 1 - 0.5) * 1.6));
    }
    drops.instanceMatrix.needsUpdate = true;
  };
  living.tell('cloud', g, async () => {
    const mine = ++rains;
    if (!winter) sfx.rain(); // (snow makes no sound)
    raining = drops.visible = true;
    await animate(3600, (k) => {
      const dark = Math.min(1, k * 5) * Math.min(1, (1 - k) * 4);
      tone.color.setRGB(1 - 0.42 * dark, 1 - 0.34 * dark, 1 - 0.22 * dark);
      tone.emissiveIntensity = 0.35 - 0.28 * dark;
      open(Math.max(shut, k));
    }, ease.linear);
    if (mine !== rains) return;
    shut = 1;
    raining = drops.visible = false;
    await animate(14000, () => {}, ease.linear);
    if (mine !== rains) return;
    await animate(2500, (k) => open(1 - k), ease.inOut);
    shut = 0;
  });
}

/**
 * The ground under everything (an invisible tap zone, so any place's own zone in front of it wins).
 * Its tap: a real thing within the island's stray radius (the hub's `stray`) gets it; otherwise the ground answers.
 */
function ground(hub, nearRoad) {
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ visible: false }));
  plane.userData.zone = true;
  plane.userData.tapHeight = 0;
  hub.scene.add(plane);
  const at = { x: 0, y: 0 };
  const where = (e) => { at.x = e.clientX; at.y = e.clientY; };
  window.addEventListener('pointerdown', where, true); // (before the engine's own handler on the canvas)
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  hub.tapGround = () => {
    const near = strayTarget(realSpots(hub), at, Math.min(innerWidth, innerHeight), hub.stray);
    if (near) return near.userData.onTap(near);
    if (hub.near) return hub.leanOut();
    ndc.set((at.x / innerWidth) * 2 - 1, -(at.y / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObject(plane)[0];
    if (hit) hub.touchGround(hit.point.clone());
  };
  hub.tappable(plane, hub.tapGround);
  const flowers = [];
  hub.touchGround = (p) => {
    const r = Math.hypot(p.x, p.z);
    if (r > SAND_R) return ripple(hub, p);
    if (r > GRASS_R || nearRoad(p.x, p.z) || hub.season === 'winter') return dust(hub, p.setY(0.25), { count: 4, size: 0.4 });
    return openFlower(hub, p, flowers);
  };
  return () => window.removeEventListener('pointerdown', where, true);
}

/** Where every real tappable (not a zone) is on the screen, in pixels. */
function realSpots(hub) {
  const w = new THREE.Vector3();
  const spots = [];
  for (const o of hub.tappables) {
    if (!o.visible || o.userData.zone || o.userData.directOnly) continue;
    o.getWorldPosition(w);
    w.y += (o.userData.tapHeight ?? 0.8) * o.scale.y;
    w.project(camera);
    if (w.z < 1) spots.push({ x: (w.x + 1) / 2 * innerWidth, y: (1 - w.y) / 2 * innerHeight, target: o });
  }
  return spots;
}

const MOST = 7;
/** A flower comes up where she touched the grass and opens. With more than a handful, the first one closes again. */
function openFlower(hub, p, flowers) {
  const f = flowers.length < MOST ? makeLawnFlower(LAWN[flowers.length % LAWN.length]) : flowers.shift();
  flowers.push(f);
  const mine = (f.userData.turn = (f.userData.turn || 0) + 1);
  f.position.set(p.x, 0, p.z);
  if (!f.parent) hub.scene.add(f);
  return animate(1100, (k) => {
    if (f.userData.turn !== mine) return;
    f.scale.setScalar(Math.max(0.001, 1.5 * Math.min(1, k * 2)));
    f.userData.open(Math.max(0, k * 2 - 1));
  }, ease.out);
}

const rippleMat = () => new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, depthWrite: false });
/** Rings on the water. */
function ripple(hub, p) {
  sfx.splash();
  for (const late of [0, 0.25]) {
    const ring = mesh(new THREE.RingGeometry(0.85, 1, 36), rippleMat(), { rx: -Math.PI / 2, shadow: false });
    ring.position.set(p.x, -0.15, p.z);
    ring.scale.setScalar(0.001);
    hub.scene.add(ring);
    animate(1700, (k) => {
      const on = Math.max(0, (k - late) / (1 - late));
      ring.scale.setScalar(0.001 + on * 3.2);
      ring.material.opacity = on ? 0.75 * (1 - on) : 0;
    }, ease.out).then(() => { ring.removeFromParent(); ring.geometry.dispose(); ring.material.dispose(); });
  }
}
