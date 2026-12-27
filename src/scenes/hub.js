import * as THREE from 'three';
import { Stage, animate, ease, addSkyAndLights, hop, wait, camera } from '../engine.js';
import { makeTruck, seatRiders, makeKitten, makeBone, makeCone, makeBalloon, makeStone, makeTrain, starShape, mat, mesh, rbox } from '../models.js';
import { makePup, makeGirl } from '../characters.js';
import { makeTree, makeBush, makeRock, makeCloud, makeHills, makeMeadowDetail, makeButterfly, makeBird, contactShadow } from '../world/nature.js';
import { makeLookout, makeHouse, makePupHouse, makeLighthouse, makeBoat, makeWindmill, makeFence } from '../world/props.js';
import { makeWater, makeShoreFoam } from '../world/water.js';
import { dust } from '../fx/particles.js';
import { glyphTexture, labelTexture, discTexture, keep, freePictures } from '../textures.js';
import { groundMat } from '../scenery.js';
import { CONFIG } from '../config.js';
import { getSkills, getWorld, getVisited, getSessions, getLastTrip } from '../progress.js';
import { detail } from './mission.js';
import { say, sfx, hush } from '../audio.js';
import { pick } from '../util.js';
import { T, HOME_TASKS } from '../lang/pl.js';
import { getSession, seasonNow, startSession, dev } from '../session/session.js';
import { nextStep, suggestNext, suggestTrip, callFinale, ending, sayGoodbye, firstTrip } from '../session/director.js';
import { homeTaskKind } from '../session/home-task.js';
import { PAW_PARTS } from '../paw.js';
import { STRAY } from '../input/stray.js';
import { growGarden, takeUnseen } from '../adventure/rewards.js';
import { addWorld, KITTEN_LAWN } from './hub-world.js';
import { addStory } from './hub-stories.js';
import { addGarden, GARDEN_SPOTS } from './hub-garden.js';
import { addLiving, LIVING_SPOTS } from './hub-living.js';
import { HILLS, LAWN } from '../world/season.js';
import { makeFalling } from '../world/falling.js';
import { pickMoment, momentDue } from '../adventure/after-game.js';
import { pickEvent, eventById } from '../adventure/events.js';
import { makeGarageLandmark } from '../world/garage-props.js';
import { makeLaunchPad } from '../world/rocket.js';
import { addKeepsakes, KEEPSAKE_CLEAR } from '../world/keepsakes.js';
import { makeNightSky, nightSkyLine } from '../world/night-sky.js';
import { addShells, SHELL_LAYOUT } from '../world/shells.js';
import { makeLighthouseBeam, goodnightLines } from '../world/beam.js';
import { PLACES, placesIn } from '../places.js';

const START = new THREE.Vector3(0, 0, 0);
const HOME_VIEW = { pos: new THREE.Vector3(0, 27, 31), look: new THREE.Vector3(0, 2.2, 1.2) };
const portrait = () => innerHeight > innerWidth;
const DRIFT = 0.25; // the camera's idle sway
const PAW_BASE = 1.5; // the paw is this much bigger than its star

// Letter games on the left, number games on the right.
const LAYOUT = {
  // (the paw must read as pointing at its own place, and the badge shelf takes the top left. A wide screen has room for
  // the rocket's paw on the grass left of the rocket, a little smaller: [x, y, size])
  rocket: { at: [-6, -19], via: [[-2.6, -1.8], [-5, -4.6], [-6.6, -10]], marker: [-6, 7, -19], starSize: 2, hit: [3.2, 5.5], pawAt: [-2.9, -4.1, 3.2], pawTall: [-4.4, -1.6] },
  harbour: { at: [10.8, -23.1], via: [[2.6, -1.8], [5.2, -5.2], [7.6, -10.4], [9.4, -16.5]], marker: [10.8, 6.4, -23.1], starSize: 2, hit: [4.2, 4], pawAt: [-3.4, -1], pawTall: [-3.1, -1] },
  letters: { at: [-15, -3] },
  balloons: { at: [-13.5, 8], pawAt: [3, -0.7] },
  name: { at: [-5.5, 14.5] },
  cones: { at: [5.5, 14.5] },
  stones: { at: [13.5, 8], pawAt: [-3, -0.7] },
  counting: { at: [15, -3] },
  // the Lookout itself: drive round the sandy circle and up to its door
  // behind, either side of the Lookout (roads curve back to them)
  delivery: { at: [-9.5, -8.5], via: [[-2.6, -1.8], [-5, -4.6]] },
  picnic: { at: [9.5, -8.5], via: [[2.6, -1.8], [5, -4.6]], pawAt: [2.8, 0.2] },
  garage: { at: [0, 12.4], pawAt: [2.4, 0.8] }, // shapes and patterns: in front, between the letter and the number games (the paw sits aside: above it, in portrait, it would hide the cruiser)
  lookout: { at: [0, -10.5], marker: [2.9, 7.9, -5.9], hit: [3.8, 14], pawAt: [1.5, 2.6],
    drive: [[0, 0], [1.7, 1.1], [2.0, -1.6], [0.5, -3.7], [0, -6.1]], road: [[0, -2.6], [0, -6.4]] },
};
for (const kind of placesIn('island')) {
  if (!LAYOUT[kind]) throw new Error(`Missing island layout for ${kind}`);
}

// the island's houses: [x, z, wall, roof] (Pup Delivery's parcels end up at their doors)
const HOUSES = [[-20, 2.5, '#fbcfe8', '#16a34a'], [20, 2.5, '#fed7aa', '#2563eb'], [-11, -14, '#bbf7d0', '#f97316'], [11, -14, '#fecaca', '#0891b2']];

export class Hub extends Stage {
  constructor(game, { greet = false, silent = false } = {}) {
    super();
    this.game = game;
    this.area = 'island';
    this.season = seasonNow();
    this.greet = greet;
    this.silent = silent; // behind the start screen: slow orbit, no talking
    this.invite = []; // what the hub is offering ("Może do Kociego Parku? Dotknij gwiazdki!"), until she picks a place
    // portrait: a little wider than landscape, so the places at the sides (Kitty Park, the balloons, the river, the Treat House) are not cut
    this.near = false; // the camera has left its home for the letter garden (leanIn)
    const width = () => (this.near ? 0 : portrait() ? 42 : 40);
    this.view = { pos: HOME_VIEW.pos.clone(), look: HOME_VIEW.look.clone(), get minWidth() { return width(); } };
    this.home = HOME_VIEW;
    this.post = { tilt: 0 };
    this.stray = STRAY.island; // a tap on the sea or the grass starts no drive
    this.drift = DRIFT;
  }

  enter() {
    const s = this.scene, { season } = this, lawn = LAWN[season], winter = season === 'winter';
    addSkyAndLights(s, { shadowSize: 27, sunPos: [16, 28, 18], fogNear: 90, fogFar: 260 });

    // sea: turquoise shallows fading to deep blue, sun glints, shore foam
    const water = makeWater({ repeat: 46, radial: true, flow: [0.006, 0.004], scale: 0.5,
      stops: [[0, '#7ff0e6'], [0.12, '#62e2e4'], [0.17, '#33c1ec'], [0.35, '#1f8fdf'], [1, '#1a5fbf']] });
    const sea = mesh(new THREE.CircleGeometry(230, 96), water.material, { y: -0.3, rx: -Math.PI / 2, shadow: false });
    sea.receiveShadow = true;
    sea.userData.tick = water.update;
    s.add(sea);
    const foam = makeShoreFoam(27.1, 1.6);
    foam.mesh.position.y = -0.25;
    foam.mesh.userData.tick = foam.update;
    s.add(foam.mesh);
    s.add(mesh(new THREE.CylinderGeometry(26.4, 27.4, 1, 128), mat('#f4d88f', { roughness: 1 }), { y: -0.55 }));
    s.add(mesh(new THREE.CylinderGeometry(24, 24.8, 1, 128), groundMat(lawn.ground, 34), { y: -0.44 }));

    // the mainland across the bay + lighthouse + boats (the lighthouse and the back of the bay are in view: she can tap them)
    s.add(makeHills({ radius: 105, count: 16, height: [9, 22], seed: 7, trees: detail() > 0.5, ...HILLS[season] }));
    const rock = makeRock({ scale: 4, seed: 3 });
    rock.position.set(18.5, -1, -21.5);
    s.add(rock);
    const lh = makeLighthouse();
    lh.position.set(18.5, 1.2, -21.5); // back right: in view, and clear of the badge shelf (top left)
    lh.scale.setScalar(1);
    s.add(lh);
    this.lighthouse = lh;
    const boats = [['#ef4444', 36, 0.03], ['#f59e0b', 41, -0.022], ['#8b5cf6', 47, 0.017]].map(([c, r, sp], i) => {
      const b = makeBoat(c);
      b.scale.setScalar(1.4);
      const a0 = i * 2.1;
      b.userData.mergeOK = true;
      b.userData.tick = (dt, t) => {
        const a = a0 + t * sp;
        b.position.set(Math.cos(a) * r, -0.35 + Math.sin(t * 1.4 + i) * 0.12, Math.sin(a) * r);
        b.rotation.y = -a + (sp > 0 ? 0 : Math.PI);
        b.rotation.z = Math.sin(t * 1.1 + i) * 0.05;
      };
      s.add(b);
      return b;
    });

    // Lookout
    const lookout = makeLookout();
    lookout.traverse((o) => { if (o.material?.color?.getHexString() === '8fd8ff') this.glass = o.material; }); // its windows light up at dusk (found now: the static scenery is merged after enter)
    lookout.position.set(0, 0, -10.5);
    lookout.scale.setScalar(0.95);
    s.add(lookout);

    // roads to every place
    s.add(mesh(new THREE.CircleGeometry(3.4, 48), mat('#e8d5a3', { roughness: 1 }), { y: 0.09, rx: -Math.PI / 2 }));
    s.add(mesh(new THREE.RingGeometry(3.4, 3.75, 48), mat('#c9b27a', { roughness: 1 }), { y: 0.085, rx: -Math.PI / 2, shadow: false }));
    for (const kind of placesIn('island')) {
      const p = LAYOUT[kind];
      p.pos = new THREE.Vector3(p.at[0], 0, p.at[1]);
      if (p.drive) {
        p.curve = new THREE.CatmullRomCurve3(p.drive.map(([x, z]) => new THREE.Vector3(x, 0, z)));
        s.add(makeRoad(new THREE.CatmullRomCurve3(p.road.map(([x, z]) => new THREE.Vector3(x, 0, z)))));
        continue;
      }
      const park = p.pos.clone().add(START.clone().sub(p.pos).setLength(4.2));
      if (p.via) { // places behind: straight out the back of the roundabout
        p.curve = new THREE.CatmullRomCurve3([START.clone(), ...p.via.map(([x, z]) => new THREE.Vector3(x, 0, z)), park]);
        s.add(makeRoad(p.curve));
        continue;
      }
      const p1 = new THREE.Vector3(0, 0, 2.8);
      const mid = p1.clone().lerp(park, 0.5).add(new THREE.Vector3(0, 0, 1.5));
      p.curve = new THREE.CatmullRomCurve3([START.clone(), p1, mid, park]);
      s.add(makeRoad(p.curve));
    }
    const roadPts = placesIn('island').filter((kind) => PLACES[kind].game || PLACES[kind].leadsTo).flatMap((kind) => LAYOUT[kind].curve.getSpacedPoints(24));
    const nearRoad = (x, z) => roadPts.some((q) => Math.hypot(q.x - x, q.z - z) < 2.6);
    const rocketRoad = LAYOUT.rocket.curve.getSpacedPoints(24);
    const [rocketX, rocketZ] = LAYOUT.rocket.at;
    const nearRocket = (x, z) => Math.hypot(x - rocketX, z - rocketZ) < KEEPSAKE_CLEAR || rocketRoad.some((q) => Math.hypot(q.x - x, q.z - z) < 2.6);
    const harbourRoad = LAYOUT.harbour.curve.getSpacedPoints(24);
    const [harbourX, harbourZ] = LAYOUT.harbour.at;
    const nearHarbour = (x, z) => Math.hypot(x - harbourX, z - harbourZ) < 4.6 || harbourRoad.some((q) => Math.hypot(q.x - x, q.z - z) < 2.6);

    // places
    const builders = { rocket: makeLaunchPad, harbour: makeHarbour, letters: makeLetterPark, balloons: makeBalloonHill, name: makeNameTrain, cones: makeConeRoad, stones: makeRiver, counting: makeTreatHouse, delivery: makePostOffice, picnic: makePicnic, garage: makeGarageLandmark };
    this.starMat = new THREE.MeshBasicMaterial({ vertexColors: true });
    this.placeGroups = {};
    for (const kind of placesIn('island')) this.addPlace(kind, (this.placeGroups[kind] = builders[kind]?.(season))); // (the Lookout is already standing)
    this.addKeepsakes();
    this.addShells();
    const houses = HOUSES.map(([x, z, w, r]) => {
      const h = makeHouse(w, r, { snow: winter });
      h.position.set(x, 0, z);
      h.scale.setScalar(1.15);
      h.lookAt(new THREE.Vector3(x * 0.4, 0, 40));
      s.add(h);
      return h;
    });
    this.living = addLiving(this, { boats, lighthouse: lh, windmill: this.placeGroups.balloons?.windmill, houses, nearRoad });
    // what she has done shows on the island (new things are revealed, but not behind the start screen)
    ({ lines: this.worldLines, objs: this.worldObjs } = addWorld(this, getWorld(), this.silent ? [] : takeUnseen(), { places: this.placeGroups, houses }));
    const grown = this.silent ? [] : growGarden();
    addGarden(this, this.living, getWorld().garden, grown);
    if (grown.length) this.worldLines = T.gardenNew(grown); // (what she has learned comes before what she has collected)

    // trees, bushes, grass — kept off the roads, places, houses and the kittens' lawn; the same every visit
    // (the shells' arc stays open, with its sightline to the home camera)
    const shellClear = SHELL_LAYOUT.flatMap(({ x, z }) => {
      const sx = harbourX + x, sz = harbourZ + z;
      return [0, 3, 6, 9].map((up) => {
        const t = (HOME_VIEW.pos.z - (sz + up)) / (HOME_VIEW.pos.z - sz);
        return [HOME_VIEW.pos.x + (sx - HOME_VIEW.pos.x) * t, sz + up, up ? 2.6 : 3.4];
      });
    });
    const keepOut = [[0, -10.5, 5], [0, 0, 4], KITTEN_LAWN, ...HOUSES.map(([x, z]) => [x, z, 2]), ...placesIn('island').filter((kind) => PLACES[kind].game).map((kind) => [...LAYOUT[kind].at, 4]), [harbourX, harbourZ, 4.6], ...shellClear];
    const clear = (x, z, pad = 1) => keepOut.every(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) > kr + pad) && !nearRoad(x, z);
    const nearLiving = (x, z) => [...Object.values(LIVING_SPOTS), ...Object.values(GARDEN_SPOTS)].some(([lx, lz, r = 0.8]) => Math.hypot(x - lx, z - lz) < r);
    const rnd = seeded(20261028), leafy = []; // [x, z, spread, height] of the trees that shed their leaves
    let seed = 1;
    for (let i = 0; i < 140; i++) {
      const a = rnd() * Math.PI * 2, r = 5 + Math.sqrt(rnd()) * 18;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (!clear(x, z, 1.2) || (z > 9 && Math.abs(x) < 17) || (z > 4 && Math.abs(x) > 17)) continue;
      if (i % 4 === 0) { const b = makeBush({ season, seed: seed++, scale: 0.8 + rnd() * 0.4 }); b.position.set(x, 0, z); if (!nearRocket(x, z) && !nearHarbour(x, z) && !nearLiving(x, z)) s.add(b); continue; }
      const t = makeTree({ season, scale: 0.95 + rnd() * 0.6, seed: seed++ });
      t.position.set(x, 0, z);
      if (!nearRocket(x, z) && !nearHarbour(x, z) && !nearLiving(x, z)) { s.add(t); if (t.name !== 'pine') leafy.push([x, z + 0.6, 2 * t.scale.y, 2.5 * t.scale.y]); }
    }
    const falls = makeFalling(season, { detail: detail(), trees: leafy });
    if (falls) s.add(falls);
    const k = detail();
    const meadow = makeMeadowDetail({ radius: 23.6, blades: Math.round(9000 * k * lawn.blades), flowers: Math.round((260 * k + 60) * lawn.flowers), tints: lawn.tints, keepOut: keepOut.map(([x, z, r]) => [x, z, r - 0.5]), reject: nearRoad, seed: 5 });
    // Clear only the new pad and road without changing the seeded scenery elsewhere.
    const instance = new THREE.Matrix4(), at = new THREE.Vector3();
    meadow.traverse((o) => {
      if (!o.isInstancedMesh) return;
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, instance);
        at.setFromMatrixPosition(instance);
        if (nearRocket(at.x, at.z) || nearHarbour(at.x, at.z) || nearLiving(at.x, at.z)) o.setMatrixAt(i, instance.scale(new THREE.Vector3(0, 0, 0)));
      }
      o.instanceMatrix.needsUpdate = true;
    });
    s.add(meadow);
    if (season === 'spring' || season === 'summer') for (let i = 0; i < 4; i++) s.add(makeButterfly({ center: [(i - 1.5) * 8, 4 + (i % 2) * 6], radius: 4, height: 1.4, color: ['#f472b6', '#fbbf24', '#60a5fa', '#a78bfa'][i] }));
    for (let i = 0; i < 4; i++) s.add(makeBird({ radius: 34 + i * 5, height: 20 + i * 2, speed: 0.08 + i * 0.01, seed: i * 1.7 }));
    for (let i = 0; i < 8; i++) {
      const c = makeCloud({ scale: 2.4 + rnd() * 1.8, seed: i * 13 });
      c.position.set(-90 + i * 26, 26 + rnd() * 10, -70 - rnd() * 30);
      c.userData.tick = (dt) => { c.position.x += dt * 0.6; if (c.position.x > 110) c.position.x = -110; };
      c.userData.mergeOK = true;
      s.add(c);
    }

    // the cruiser with our heroes inside
    const truck = (this.truck = makeTruck());
    truck.position.copy(START);
    truck.scale.setScalar(1.9);
    s.add(truck);
    const sh = contactShadow(2.6, 0.4);
    s.add(sh);
    this.onUpdate(() => sh.position.set(truck.position.x, 0.12, truck.position.z));
    const girl = (this.girl = makeGirl(CONFIG.avatar, { seated: true }));
    const pup = (this.pup = makePup({ seated: true }));
    seatRiders(truck, girl, pup);
    this.cheerUntil = 0;
    this.speed = 0;
    this.eyes = new Map([pup, girl].map((who) => { const e = []; who.traverse((o) => o.userData.inner && e.push(o.userData.inner)); return [who, e]; }));
    this.drowsy = 0; // 0 awake … 1 asleep (the end of a session)
    this.yawnAt = -10;
    this.onUpdate((dt, t) => {
      truck.userData.update(t, this.speed);
      pup.userData.idle(t);
      t < this.cheerUntil ? girl.userData.cheer(t) : girl.userData.idle(t);
      if (this.drowsy || t - this.yawnAt < 2) this.nod(t);
    });
    this.tappable(girl, () => this.tapGirl());
    this.tappable(pup, () => this.tapPup());
    this.tappable(truck, () => this.tapTruck()); // honk!
    truck.userData.tapHeight = 1;
    girl.userData.tapHeight = 1.7;
    pup.userData.tapHeight = 1.6;

    if (this.silent) {
      // attract mode behind the start button: slow orbit
      this.busy = true;
      this.onUpdate((dt, t) => {
        const a = t * 0.05;
        this.view.pos.set(Math.sin(a) * 36, 22, Math.cos(a) * 36 + 3.5);
      });
      return;
    }
    if (this.greet) {
      // swoop in from high above the bay
      const from = new THREE.Vector3(-30, 48, 60), to = HOME_VIEW.pos.clone();
      this.view.pos.copy(from);
      this.busy = true;
      this.arriving = animate(2800, (t) => this.view.pos.lerpVectors(from, to, t), ease.inOut).then(() => { this.busy = false; this.arriving = null; });
    }
    // session director: gently suggest where to go next (every place can still be tapped)
    const session = (this.session = getSession());
    const step = nextStep(session);
    const end = ending(session);
    const finished = session.completed.length > (session.shownUpTo || 0); // (not just back from the home button)
    // after each finished game something on the island stirs (not after the finale or the goodnight: their own moment)
    const showsOne = momentDue({ completed: session.completed.length, shownUpTo: session.shownUpTo || 0, finaleJustDone: !!end });
    session.shownUpTo = session.completed.length;
    const forced = step === 'mission' && (dev.suggestOnce || dev.suggest);
    dev.suggestOnce = null;
    const games = placesIn('island').filter((kind) => PLACES[kind].game);
    this.suggested = (games.includes(forced) && forced) || suggestTrip(session, getSessions().recent, getLastTrip()) || suggestNext(session, games);
    // …told as a little story when there is one ("Ojej! Kotek potrzebuje pomocy!")
    const event = pickEvent({ step, suggested: this.suggested, season });
    session.pendingEvent = event?.id || null;
    const shown = event && addStory(this, event);
    if (this.suggested) this.highlight(shown?.focus ?? this.markers[this.suggested]);
    const invite = (this.invite = (event && T[event.line]()) || (step === 'finale' ? T.finaleCall() : this.suggested ? [...T.suggest(this.suggested), ...T.tapStar()] : []));
    if (end === 'goodnight') { sayGoodbye(session); this.goodnight(this.worldLines); return; }
    let line = [];
    if (end === 'thanks') {
      // the finale is done: thank her once, a little mission for home, then it's free play (no more nudging)
      sayGoodbye(session);
      line = [...T.sessionDone(), ...T.homeTask(homeTaskKind(session.completed, HOME_TASKS)), ...T.playOn()];
      this.cheerUntil = performance.now() / 1000 + 3;
    } else if (end === 'asleep') {
      this.sleep({ now: true });
      line = T.asleep();
    } else if (step === 'finale') {
      callFinale(session);
      line = invite;
    } else if (step === 'mission') {
      line = [...(this.greet ? T.greet() : finished ? [pick(T.hubAgain())] : T.hubBack()), ...invite]; // no "Brawo!" after a quit
    } else if (finished) line = [pick(T.hubAgain())]; // free play: one gentle line after each mission
    const about = this.greet && !end ? T.season(season, new Date().getDate()) : []; // (while the camera comes down to the island)
    line = [...about, ...this.worldLines, ...line]; // "Zobacz! …" first
    const talk = line.length ? say(line) : Promise.resolve();
    this.cutShort = invite.length > 0; // (until she has heard the whole of it)
    talk.then(() => { this.cutShort &&= !!this.living.open; });
    if (this.suggested) hop(pup, 0.4);
    // (once the island has finished talking, and not while she is asking about something herself)
    talk.then(() => { if (showsOne && this.alive && !this.busy && !this.night && !this.near && !this.living.open) this.showOne(session); });
    // a nudge when she goes quiet, at most twice per visit (never endless): the invitation again, never old news
    if (step !== 'mission' && step !== 'finale') return;
    let nudges = 0;
    this.idleTimer = setInterval(() => {
      if (!this.alive || this.busy || this.living.question) return;
      if (++nudges > 2) { clearInterval(this.idleTimer); return; }
      shown?.nudge();
      say(invite);
    }, 25000);
  }

  highlight({ marker, paw: { size, at: wide, tall = wide } }) {
    this.focus = marker;
    const paw = new THREE.Sprite(new THREE.SpriteMaterial({ map: pawTexture(), transparent: true, depthTest: false, depthWrite: false }));
    paw.renderOrder = 6; // (always whole: nothing on the island stands in front of it)
    marker.add(paw);
    const at = new THREE.Vector3();
    let next = 0.6;
    this.onUpdate((dt, t) => {
      const [x, y, scale = size] = portrait() ? tall : wide;
      paw.scale.setScalar(scale);
      paw.position.set(x, y + Math.abs(Math.sin(t * 4.5)) * scale * 0.24, 0);
      paw.material.opacity = this.asleep || this.living.open || this.living.question ? 0 : 1; // (not over a picture, nor while a riddle waits)
      if (t < next || this.busy || this.asleep) return;
      next = t + 2.4;
      marker.getWorldPosition(at);
      this.pup.userData.lookAt(at, 2.6);
    });
  }

  exit() {
    this.starMat.dispose();
    this.living?.drop();
    freePictures(); // (the garden's)
    clearInterval(this.idleTimer);
    this.night?.restore(); // (the windows' glass is shared with every scene)
  }

  addPlace(kind, group) {
    const p = LAYOUT[kind];
    if (group) {
      group.position.copy(p.pos);
      group.lookAt(new THREE.Vector3(p.pos.x * 0.4, 0, 40)); // face the camera
      this.scene.add(group);
    }
    const [mx, my, mz] = p.marker || [p.pos.x, 5.4, p.pos.z];
    // a bouncing star says "tap me!" (its level stars are on the mission screen, not here)
    const marker = new THREE.Group();
    marker.position.set(mx, my, mz);
    const size = p.starSize || 0.95;
    const big = new THREE.Mesh(markerStar, this.starMat);
    big.scale.set(size, size, 1);
    big.userData.dynamic = true;
    marker.add(big);
    const pawSize = PAW_BASE + size;
    (this.markers ||= {})[kind] = { marker, big, paw: { size: pawSize, at: p.pawAt || [0, size * 0.85 + pawSize / 2 + 0.15], tall: p.pawTall } };
    this.scene.add(marker);
    this.onUpdate((dt, t) => {
      if (!this.asleep && (!this.focus || this.focus === marker)) {
        big.rotation.y = Math.sin(t * 2 + p.pos.x) * 0.6;
        marker.position.y = my + Math.sin(t * 3 + p.pos.x) * 0.3;
      }
      marker.scale.setScalar(portrait() ? 1.35 : 1);
      marker.lookAt(this.cameraPosition);
    });
    // invisible tap zone, so the landmark itself stays plain scenery (and can be merged into a few meshes)
    const [hr, hh] = p.hit || [3.0, 3.2]; // about the place itself (its star is tappable too)
    const hit = new THREE.Mesh(new THREE.CylinderGeometry(hr, hr, hh, 16), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.set(p.pos.x, hh / 2, p.pos.z);
    hit.userData.tapHeight = 0;
    hit.userData.zone = true; // invisible: anything real behind it gets the tap first
    this.scene.add(hit);
    marker.userData.tapHeight = 0;
    this.tappable(hit, () => (this.near ? this.tapGround() : this.tapPlace(kind))); // (from the garden only its star starts a drive: a tap beside a flower must not)
    this.tappable(marker, () => this.tapPlace(kind));
  }

  /** After a game: one thing on the island stirs, once, and the two of them turn to look; or Chase asks a riddle (adventure/after-game.js). */
  showOne(session) {
    const seen = (session.shown ||= []), { kittens = [], visit } = this.worldObjs || {};
    const kind = pickMoment({ told: getWorld().told, seen, kittens: kittens.length, onScreen: this.living.onScreen(), season: this.season, answered: getSkills().nature });
    if (!kind) return;
    seen.push(kind);
    if (kind.startsWith('ask:')) { this.living.ask(kind.slice(4)); return; }
    const at = kind === 'kitten' ? visit() : this.living.stir(kind);
    for (const who of [this.pup, this.girl]) who.userData.lookAt(at, 3);
  }

  /** The camera glides from its home to view() ({ pos, look }) and stays there, also when the iPad turns, until leanOut. */
  async leanIn(view) {
    if (this.near || this.busy) return;
    this.near = true;
    this.living.question = null;
    this.living.clear();
    const from = this.homeEye(), look0 = HOME_VIEW.look.clone();
    let to = view(), shape = innerWidth / innerHeight;
    const place = (k) => { this.view.pos.lerpVectors(from, to.pos, k); this.view.look.lerpVectors(look0, to.look, k); this.drift = DRIFT * (1 - 0.85 * k); };
    this.stopNear = this.onUpdate(() => {
      if (this.gliding || shape === innerWidth / innerHeight) return;
      shape = innerWidth / innerHeight;
      to = view();
      place(1);
    });
    await this.glide(place);
  }

  /** And back home. */
  async leanOut() {
    if (!this.near || this.gliding || this.busy) return;
    this.letGo();
    this.living.clear();
    const pos0 = this.view.pos.clone(), look0 = this.view.look.clone(), drift0 = this.drift;
    const back = await this.glide((k) => {
      this.view.pos.lerpVectors(pos0, this.homeEye(), k);
      this.view.look.lerpVectors(look0, HOME_VIEW.look, k);
      this.drift = drift0 + (DRIFT - drift0) * k;
    });
    if (!back) return;
    this.view.pos.copy(HOME_VIEW.pos);
    this.near = false;
  }

  /** place(k), k from 0 to 1. Her drive takes the camera over at any moment (letGo). Resolves to whether it got there. */
  async glide(place) {
    const mine = (this.gliding = {});
    await animate(900, (k) => { if (this.gliding === mine) place(k); }, ease.inOut);
    if (this.gliding !== mine) return false;
    this.gliding = null;
    return true;
  }

  /** Nothing holds the camera near the garden any more. */
  letGo() { this.stopNear?.(); this.stopNear = this.gliding = null; }

  /** Where the camera stands at home on this screen (engine.js frameCamera moves it back until minWidth fits). */
  homeEye() {
    const dir = HOME_VIEW.pos.clone().sub(HOME_VIEW.look), need = (portrait() ? 42 : 40) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
    return dir.setLength(Math.max(dir.length(), need)).add(HOME_VIEW.look);
  }

  tapPlace(kind) { return this.asleep ? this.wake(kind) : this.go(kind); }

  tapGirl() {
    if (this.night) return this.asleep && this.sleepy(T.goodnight());
    sfx.pop();
    this.cheerUntil = performance.now() / 1000 + 1.5;
    this.girl.userData.setHappy(1.5);
    hop(this.girl, 0.4);
    if (this.living.question) this.living.askAgain(); else say([pick(T.tapGirl()), ...this.invite]);
  }

  tapTruck() {
    if (this.night) return this.asleep && this.sleepy(T.asleep()); // (no honking at bedtime)
    if (this.busy) return;
    sfx.honk();
    hop(this.truck, 0.2, 360);
  }

  tapPup() {
    if (this.night) return this.asleep && this.sleepy(T.asleep());
    sfx.bark();
    this.pup.userData.setHappy(1.5);
    hop(this.pup, 0.5);
    if (this.living.question) this.living.askAgain(); else say([pick(T.tapPup()), ...this.invite]); // (his line cuts the invitation, so it comes again)
  }

  async go(kind) {
    if (this.arriving) await this.arriving;
    if (!this.alive || this.busy) return;
    this.busy = true;
    this.invite = [];
    this.living.question = null;
    this.living.clear();
    this.letGo();
    const p = LAYOUT[kind];
    hush();
    // the siren and the lights are for a rescue: the kitten, the balloons, or the alarm at the Lookout
    const event = eventById(this.session?.pendingEvent), rescue = !!event?.rescue && event.mission === kind;
    if (rescue) sfx.siren(3); else sfx.engine();
    this.truck.userData.setFlashing(rescue);
    this.cheerUntil = performance.now() / 1000 + 3;
    this.pup.userData.setHappy(3);
    this.girl.userData.lookAt(p.pos.clone().add(new THREE.Vector3(0, 1, 0)), 3);
    this.pup.userData.lookAt(p.pos.clone().add(new THREE.Vector3(0, 1, 0)), 3);
    say(T.go(kind));
    const again = PLACES[kind].leadsTo && !firstTrip(getSession(), PLACES[kind].leadsTo); // (she has seen this launch today)
    await this.drive(p, again ? { ms: 600 } : undefined);
    if (!again) await wait(200);
    if (this.alive) {
      if (PLACES[kind].leadsTo) this.game.map(PLACES[kind].leadsTo, { launch: true });
      else this.game.startMission(kind);
    }
  }

  /** The cruiser drives a place's road; the camera follows and leans in (lift: look that much higher at the end). */
  async drive(p, { ms = 2600, lean = 0.45, lift = 0 } = {}) {
    const tan = new THREE.Vector3();
    const look0 = this.view.look.clone(), pos0 = this.view.pos.clone();
    this.speed = 0.35;
    let puff = 0;
    await animate(ms, (t) => {
      p.curve.getPointAt(t, this.truck.position);
      p.curve.getTangentAt(Math.min(t, 0.999), tan);
      this.truck.rotation.y = Math.atan2(tan.x, tan.z);
      // camera follows the cruiser and leans in
      this.view.look.lerpVectors(look0, this.truck.position, Math.min(1, t * 1.4));
      this.view.look.y += lift * t;
      this.view.pos.copy(this.view.look).add(pos0.clone().sub(look0).multiplyScalar(1 - lean * t));
      if (++puff % 7 === 0 && t < 0.9) dust(this, this.truck.position.clone().sub(tan.clone().multiplyScalar(2)), { count: 2, size: 0.45 });
    }, ease.inOut);
    this.speed = 0;
  }

  // ---------- the end of a session ----------
  /**
   * Wound down early: the sun sets while the cruiser drives home to the Lookout; there Chase yawns, gives a
   * little mission for home and says goodnight; then the camera pulls back over the sleeping island.
   */
  async goodnight(first) {
    this.busy = true;
    const task = T.homeTask(homeTaskKind(this.session.completed, HOME_TASKS));
    const talk = say([...first, ...T.restTime()]);
    this.dusk(6000);
    animate(6000, (k) => (this.drowsy = k * 0.4), ease.inOut);
    await wait(1500);
    if (!this.alive) return;
    await this.drive(LAYOUT.lookout, { ms: 3600, lean: 0.4, lift: 3.5 });
    const r0 = this.truck.rotation.y;
    await animate(1400, (k) => { this.truck.rotation.y = r0 * (1 - k); }, ease.inOut); // turns round at the door: goodnight, everyone
    await talk;
    if (!this.alive) return;
    this.yawnAt = performance.now() / 1000;
    await wait(900);
    const visited = getVisited();
    this.showLighthouseBeam();
    await say(goodnightLines(visited, [...task, ...nightSkyLine(visited)]));
    if (!this.alive) return;
    const look0 = this.view.look.clone(), pos0 = this.view.pos.clone();
    animate(1800, (k) => (this.drowsy = 0.4 + k * 0.6), ease.inOut);
    await animate(2800, (k) => { this.view.look.lerpVectors(look0, HOME_VIEW.look, k); this.view.pos.lerpVectors(pos0, HOME_VIEW.pos, k); }, ease.inOut);
    this.sleep();
    this.busy = false;
  }

  /** Evening light: a dusky sky, a low warm sun, lit windows. Over ms (0 = at once). */
  dusk(ms) {
    const s = this.scene;
    const sky = s.children.find((o) => o.material?.uniforms?.top)?.material.uniforms;
    const hemi = s.children.find((o) => o.isHemisphereLight);
    const [sun, rim] = s.children.filter((o) => o.isDirectionalLight);
    const glass = this.glass;
    const from = { top: sky.top.value.clone(), horizon: sky.horizon.value.clone(), sun: sun.color.clone(), sunI: sun.intensity, hemiI: hemi.intensity, rimI: rim.intensity, env: s.environmentIntensity, glow: glass.emissive.clone(), glowI: glass.emissiveIntensity };
    const to = { top: new THREE.Color('#29306e'), horizon: new THREE.Color('#ffab7a'), sun: new THREE.Color('#ff9d5c'), glow: new THREE.Color('#ffc65c') };
    const set = (k) => {
      sky.top.value.lerpColors(from.top, to.top, k);
      sky.horizon.value.lerpColors(from.horizon, to.horizon, k);
      s.background.copy(sky.horizon.value);
      s.fog?.color.copy(sky.horizon.value);
      sun.color.lerpColors(from.sun, to.sun, k);
      sun.intensity = from.sunI * (1 - 0.55 * k);
      hemi.intensity = from.hemiI * (1 - 0.55 * k);
      rim.intensity = from.rimI * (1 - 0.5 * k);
      s.environmentIntensity = from.env * (1 - 0.5 * k);
      glass.emissive.lerpColors(from.glow, to.glow, k);
      glass.emissiveIntensity = from.glowI + (1.4 - from.glowI) * k;
      this.starMat.color.setScalar(1 - 0.7 * k);
    };
    // the sea and the grass fill the picture, not the sky, so an evening tint over the canvas is what says "night" (style.css)
    const picture = document.getElementById('game');
    picture.classList.toggle('now', !ms);
    picture.classList.add('night');
    this.night = { restore: () => { glass.emissive.copy(from.glow); glass.emissiveIntensity = from.glowI; picture.classList.remove('night', 'now'); this.removeNightSky(); this.removeLighthouseBeam(); } };
    if (!ms) return set(1);
    return animate(ms, set, ease.inOut);
  }

  /** Heads droop and eyes close as they get sleepy; a yawn tips the head back. (After their idle pose, every frame.) */
  nod(t) {
    const yawn = Math.max(0, Math.sin(Math.min(1, (t - this.yawnAt) / 2) * Math.PI));
    for (const who of [this.pup, this.girl]) {
      who.userData.parts.head.rotation.x += this.drowsy * 0.35 - yawn * 0.6;
      for (const e of this.eyes.get(who)) e.scale.y = Math.min(e.scale.y, 1 - this.drowsy * 0.9 + yawn * 0.4);
    }
  }

  /** The keepsakes: a small model of every space place she has visited, in one ring round the pad. */
  addKeepsakes() {
    const [x, z] = LAYOUT.rocket.at;
    this.keepsakes = addKeepsakes(this.scene, [x, z], getVisited());
    return this.keepsakes;
  }

  /** The shells: one on the sand beside the harbour for every sea stop she has visited. */
  addShells() {
    const [x, z] = LAYOUT.harbour.at;
    this.shells = addShells(this.scene, [x, z], getVisited());
    return this.shells;
  }

  /** The Moon and the Wielki Wóz fade in over the sleeping island; they live only for this night. */
  showNightSky({ instant = false } = {}) {
    if (this.nightSkyGroup) return this.nightSkyGroup;
    const group = (this.nightSkyGroup = makeNightSky(camera, innerWidth || 1180, innerHeight || 820));
    this.scene.add(group);
    if (instant) return group;
    const materials = group.userData.materials;
    for (const m of materials) { m.userData.fadeTo = m.opacity; m.transparent = true; m.opacity = 0; }
    animate(1600, (k) => { for (const m of materials) m.opacity = m.userData.fadeTo * k; }, ease.inOut);
    return group;
  }

  removeNightSky() {
    this.nightSkyGroup?.userData.remove();
    this.nightSkyGroup = null;
  }

  /** The island lighthouse lights up and sweeps the sea twice, then keeps a gentle glow while it sleeps. */
  showLighthouseBeam({ instant = false } = {}) {
    if (this.lighthouseBeamGroup) return this.lighthouseBeamGroup;
    const lh = this.lighthouse;
    const group = (this.lighthouseBeamGroup = makeLighthouseBeam(getVisited(), {
      at: lh ? [lh.position.x, lh.position.y, lh.position.z] : undefined,
      instant,
    }));
    if (!group) return null;
    this.scene.add(group);
    this.onUpdate((dt) => group.userData.tick(dt));
    return group;
  }

  removeLighthouseBeam() {
    this.lighthouseBeamGroup?.userData.remove();
    this.lighthouseBeamGroup = null;
  }

  /** The island sleeps: stars rest and little z's float over Chase until she taps a place. */
  sleep({ now = false } = {}) {
    if (now) { // back on an island that is already asleep
      this.dusk(0);
      this.drowsy = 1;
      LAYOUT.lookout.curve.getPointAt(1, this.truck.position);
      this.truck.rotation.y = 0;
    }
    this.asleep = true;
    this.showLighthouseBeam({ instant: now });
    this.showNightSky({ instant: now });
    clearInterval(this.idleTimer);
    const head = new THREE.Vector3();
    let next = 0;
    this.onUpdate((dt, t) => {
      if (t < next || !this.asleep) return;
      next = t + 1.5;
      this.pup.userData.parts.head.getWorldPosition(head);
      const z = new THREE.Sprite(new THREE.SpriteMaterial({ map: zTexture(), transparent: true, depthTest: false }));
      z.renderOrder = 6;
      const x0 = head.x + 0.4, y0 = head.y + 0.9, z0 = head.z;
      const place = (k) => {
        z.position.set(x0 + Math.sin(k * 6) * 0.3 + k * 0.8, y0 + k * 2.6, z0);
        z.scale.setScalar(0.8 + k * 0.9);
        z.material.opacity = Math.min(1, k * 5) * (1 - k);
      };
      place(0); // (in place before its first frame, not at the middle of the island)
      this.scene.add(z);
      animate(2600, place, ease.out).then(() => z.removeFromParent());
    });
  }

  /** A tap on Chase, the girl or the cruiser while the island sleeps: a sleepy answer, at most once every few seconds. */
  sleepy(line) {
    if (getSession() !== this.session) return this.game.hub({ greet: true }); // a long break: it's a new day
    const now = performance.now();
    if (now - (this.shushedAt || 0) < 3000) return;
    this.shushedAt = now;
    say(line);
  }

  /** The goodnight never locks: a tap on a place wakes Chase with a yawn, and a new session opens that place. */
  async wake(kind) {
    if (this.busy) return;
    this.busy = true;
    this.asleep = false;
    startSession();
    hush();
    sfx.engine();
    this.yawnAt = performance.now() / 1000;
    animate(1500, (k) => (this.drowsy = 1 - k), ease.inOut);
    await say(T.go(kind));
    if (!this.alive) return;
    if (PLACES[kind].leadsTo) this.game.map(PLACES[kind].leadsTo, { launch: true });
    else this.game.startMission(kind);
  }
}

/** The same island every visit: a small seeded random (mulberry32). */
function seeded(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let pawTex = null;
/** Chase's paw print, blue with a white edge so it shows on the sea and on the grass (drawn once). */
function pawTexture() {
  if (pawTex) return pawTex;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.scale(2.56, 2.56);
  const trace = ([cx, cy, rx, ry, tilt]) => { g.beginPath(); g.ellipse(cx, cy, rx, ry, (tilt * Math.PI) / 180, 0, Math.PI * 2); };
  g.lineWidth = 9; g.strokeStyle = '#ffffff'; g.fillStyle = '#1e4fbf';
  for (const part of PAW_PARTS) { trace(part); g.stroke(); } // (every edge first, so the toes and the pad share one white rim)
  for (const part of PAW_PARTS) { trace(part); g.fill(); }
  pawTex = keep(new THREE.CanvasTexture(c));
  pawTex.colorSpace = THREE.SRGBColorSpace;
  return pawTex;
}

let zTex = null;
/** A soft white "z" with a blue edge (drawn once). */
function zTexture() {
  if (zTex) return zTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.font = '700 110px Fredoka, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 14; g.strokeStyle = '#1e3a8a'; g.strokeText('z', 64, 60);
  g.fillStyle = '#ffffff'; g.fillText('z', 64, 60);
  zTex = keep(new THREE.CanvasTexture(c));
  zTex.colorSpace = THREE.SRGBColorSpace;
  return zTex;
}

const markerStar = makeMarkerStar();

function makeMarkerStar() {
  const g = new THREE.ExtrudeGeometry(starShape(), {
    depth: 0.28, bevelThickness: 0.04, bevelSegments: 1, bevelSize: 0.09, bevelOffset: -0.07,
  });
  g.center();
  const { position } = g.attributes;
  const face = new THREE.Color('#ffbb18'), tip = new THREE.Color('#fff59b'), rim = new THREE.Color('#ac510e');
  const colors = new Float32Array(position.count * 3);
  const color = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    if (i < g.groups[0].count) color.lerpColors(face, tip, (position.getY(i) + 1) / 2);
    else color.copy(rim);
    color.toArray(colors, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.userData.shared = true;
  return g;
}

function makeRoad(curve, width = 2.2) {
  const extensionPastParking = 1.8;
  const segments = curve.points.length === 2 ? 1 : 32;
  const pts = curve.getSpacedPoints(segments);
  const tan = curve.getTangentAt(1);
  const end = pts[segments].addScaledVector(tan, extensionPastParking);
  const pos = [], idx = [];
  pts.forEach((p, i) => {
    curve.getTangentAt(i / segments, tan);
    const nx = tan.z, nz = -tan.x;
    pos.push(p.x + nx * width / 2, 0.08, p.z + nz * width / 2, p.x - nx * width / 2, 0.08, p.z - nz * width / 2);
    if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  });
  const last = segments * 2;
  let prev = last;
  for (let i = 1; i < 12; i++) {
    const angle = Math.PI * i / 12;
    const side = Math.cos(angle) * width / 2, forward = Math.sin(angle) * width / 2;
    const next = pos.length / 3;
    pos.push(end.x + tan.z * side + tan.x * forward, 0.08, end.z - tan.x * side + tan.z * forward);
    idx.push(last + 1, next, prev);
    prev = next;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat('#e8d5a3', { side: THREE.DoubleSide, roughness: 1 }));
  m.receiveShadow = true;
  return m;
}

// ---------- place landmarks ----------
/** Strip animation data so a decorative model can be merged into the static scenery. */
function plain(root) { root.traverse((o) => { o.userData = {}; }); }
function glyphBlock(text, bg, size = 1.3) {
  const m = new THREE.MeshStandardMaterial({ map: keep(glyphTexture(text, { solid: true, bg })), roughness: 0.45 });
  const b = new THREE.Mesh(rbox(size, size, size, 0.12), m);
  b.castShadow = b.receiveShadow = true;
  return b;
}
const pad = (r, color) => mesh(new THREE.CylinderGeometry(r, r, 0.12, 48), mat(color, { roughness: 0.9 }), { y: 0.06 });

function makeHarbour() {
  const g = new THREE.Group();
  const wood = mat('#b45309', { roughness: 0.9 });
  g.add(mesh(new THREE.CylinderGeometry(3.3, 3.6, 0.2, 32), mat('#d6c39a', { roughness: 1 }), { y: 0.06, shadow: false }));
  // The pier runs out from the back shore, away from the island.
  for (let i = 0; i < 6; i++) g.add(mesh(rbox(2.7, 0.16, 0.72, 0.05), wood, { y: 0.42, z: -0.4 - i * 0.72, shadow: false }));
  for (const x of [-1.25, 1.25]) for (const z of [-0.5, -1.9, -3.3, -4.4]) g.add(mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.5, 8), wood, { x, y: 0.02, z, shadow: false }));
  const boat = makeBoat('#ef4444');
  boat.name = 'harbour-boat';
  boat.scale.setScalar(1.5);
  boat.position.set(3.35, 0.05, -1.3);
  boat.rotation.y = -0.4;
  g.add(boat);
  return g;
}

function makeLetterPark(season) {
  const g = new THREE.Group();
  g.add(pad(3.2, LAWN[season].place ?? '#9be7a8'));
  const a = glyphBlock('A', '#ef4444'); a.position.set(-0.75, 0.65, 0);
  const b = glyphBlock('B', '#2563eb'); b.position.set(0.75, 0.65, 0);
  const c = glyphBlock('C', '#16a34a'); c.position.set(0, 1.95, 0); c.rotation.y = 0.2;
  g.add(a, b, c);
  const k = makeKitten();
  k.position.set(0, 2.6, 0);
  k.scale.setScalar(0.9);
  k.userData.tick = (dt, t) => k.userData.idle(t);
  g.add(k);
  const f = makeFence(5.5);
  f.position.set(0, 0, -2.4);
  f.scale.setScalar(0.7);
  g.add(f);
  return g;
}

function makeBalloonHill(season) {
  const g = new THREE.Group();
  g.add(pad(3.2, LAWN[season].place ?? '#a7f3d0'));
  g.add(mesh(new THREE.CylinderGeometry(0.1, 0.12, 1.2, 10), mat('#92400e'), { y: 0.6 }));
  const cols = ['#ef4444', '#f59e0b', '#3b82f6', '#a855f7', '#ec4899'];
  ['A', 'B', 'C', 'D', 'E'].forEach((l, i) => {
    const bl = makeBalloon(cols[i], keep(labelTexture(l)));
    const a = (i - 2) * 0.45;
    bl.position.set(Math.sin(a) * 1.3, 3.2 + Math.cos(a) * 0.6 - Math.abs(i - 2) * 0.2, (i % 2) * 0.3);
    bl.rotation.z = -a * 0.5;
    bl.scale.setScalar(0.75);
    plain(bl);
    g.add(bl);
  });
  const w = makeWindmill();
  w.position.set(-2.4, 0, -1.8);
  w.scale.setScalar(0.55);
  g.add(w);
  g.windmill = w; // (a toy: tapping it whirls the sails; not userData, so the hill stays plain scenery)
  return g;
}

function makeNameTrain() {
  const g = new THREE.Group();
  const letters = (CONFIG.childName || 'ABC').toUpperCase().slice(0, 3);
  const t = makeTrain(letters.length);
  t.scale.setScalar(0.8);
  t.rotation.y = Math.PI; // engine on the left so the name reads left-to-right
  t.position.x = -1.8;
  g.add(t);
  [...letters].forEach((l, i) => {
    const b = glyphBlock(l, ['#9333ea', '#db2777', '#0891b2'][i], 0.95);
    const slot = t.userData.slots[i];
    b.position.set(-1.8 - slot.x * 0.8, slot.y * 0.8 + 0.05, 0);
    g.add(b);
  });
  plain(t); // a parked train is just scenery here
  return g;
}

function makePostOffice(season) {
  const g = new THREE.Group();
  g.add(pad(3.2, '#fde68a'));
  const h = makeHouse('#fef3c7', '#dc2626', { chimney: false, snow: season === 'winter' });
  h.position.set(0, 0, -0.9);
  g.add(h);
  // a red mailbox and a couple of parcels
  g.add(mesh(new THREE.CylinderGeometry(0.07, 0.07, 1, 8), mat('#6b7280'), { x: 1.7, y: 0.5, z: 0.6 }));
  g.add(mesh(rbox(0.8, 0.7, 0.6, 0.1), mat('#dc2626'), { x: 1.7, y: 1.25, z: 0.6 }));
  for (const [x, z, s] of [[-1.5, 0.9, 0.7], [-0.8, 1.4, 0.55]]) g.add(mesh(rbox(s, s * 0.8, s * 0.8, 0.05), mat('#c08a4a', { roughness: 0.85 }), { x, y: s * 0.4, z }));
  return g;
}

function makePicnic(season) {
  const g = new THREE.Group();
  g.add(pad(3.2, LAWN[season].place ?? '#bbf7d0'));
  // a checked blanket, a basket, a few bones
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x2 = c.getContext('2d');
  x2.fillStyle = '#fff'; x2.fillRect(0, 0, 64, 64);
  x2.fillStyle = '#ef4444';
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if ((x + y) % 2 === 0) x2.fillRect(x * 16, y * 16, 16, 16);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  g.add(mesh(new THREE.PlaneGeometry(3.2, 2.4), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }), { y: 0.13, rx: -Math.PI / 2, shadow: false }));
  g.add(mesh(rbox(1.1, 0.65, 0.75, 0.1), mat('#b45309', { roughness: 0.8 }), { x: 0.9, y: 0.45, z: -0.4 }));
  g.add(mesh(new THREE.TorusGeometry(0.38, 0.05, 6, 16, Math.PI), mat('#92400e'), { x: 0.9, y: 0.78, z: -0.4 }));
  for (const [x, z] of [[-0.8, 0.3], [-0.2, 0.6], [-0.6, -0.4]]) { const b = makeBone(1.2); b.position.set(x, 0.2, z); b.rotation.y = x * 2; g.add(b); }
  return g;
}

function makeTreatHouse(season) {
  const g = new THREE.Group();
  const h = makePupHouse({ snow: season === 'winter' });
  h.scale.setScalar(0.85);
  g.add(h);
  const bone = makeBone(2.6);
  bone.position.set(0, 3.9, 0.3);
  bone.userData.tick = (dt, t) => { bone.rotation.z = Math.sin(t * 1.5) * 0.15; bone.position.y = 3.9 + Math.sin(t * 2) * 0.12; };
  g.add(bone);
  g.add(mesh(new THREE.CylinderGeometry(0.6, 0.45, 0.35, 24), mat('#ef4444'), { x: 1.9, y: 0.18, z: 1.6 }));
  for (let i = 0; i < 3; i++) { const b = makeBone(0.8); b.position.set(1.7 + i * 0.2, 0.42, 1.6); b.rotation.y = i; g.add(b); }
  return g;
}

function makeConeRoad() {
  const g = new THREE.Group();
  ['1', '2', '3'].forEach((n, i) => {
    const c = makeCone();
    c.position.set((i - 1) * 1.6, 0, 0);
    g.add(c);
    const sign = glyphBlock(n, ['#ef4444', '#16a34a', '#9333ea'][i], 0.9);
    sign.scale.z = 0.15;
    sign.position.set((i - 1) * 1.6, 2.0, 0);
    g.add(sign);
  });
  return g;
}

function makeRiver() {
  const g = new THREE.Group();
  const water = makeWater({ repeat: 2, flow: [0.05, 0.01], scale: 0.6, stops: [[0, '#4cc9ef'], [1, '#1d8fd6']] });
  const pond = mesh(new THREE.CylinderGeometry(3.1, 3.1, 0.12, 48), water.material, { y: 0.07 });
  pond.userData.tick = water.update;
  g.add(pond);
  [[-1.4, 0.6], [0, -0.3], [1.4, 0.5]].forEach(([x, z], i) => {
    const s = makeStone(keep(discTexture(String(i + 1), ['#ef4444', '#16a34a', '#2563eb'][i])));
    s.position.set(x, 0.22, z);
    s.rotation.y = Math.PI / 2;
    s.scale.setScalar(0.8);
    g.add(s);
  });
  return g;
}
