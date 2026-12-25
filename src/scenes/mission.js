import * as THREE from 'three';
import { Stage, addSkyAndLights, wait, hop, animate, ease, post, shakeNo } from '../engine.js';
import { mat, mesh } from '../models.js';
import { makeGirl, makePup } from '../characters.js';
import { groundMat } from '../scenery.js';
import { makeTree, makeCloud, makeHills, makeMeadowDetail, makeButterfly, makeBird, contactShadow } from '../world/nature.js';
import { sparkle, fireworks } from '../fx/particles.js';
import { CONFIG } from '../config.js';
import { T, PRAISE } from '../lang/pl.js';
import { say, sfx, hush } from '../audio.js';
import { settingsFor, isLookalike } from '../levels.js';
import { learning } from '../learning/events.js';
import { QuestionTracker } from '../learning/question.js';
import { createAssist, onIdle, onWrong, onActivity, TIMING } from '../learning/assist.js';
import { levelFor, recordMission, pickItem } from '../progress.js';
import { scoreRun } from '../progress/levelup.js';
import { missionDone, replayed, checkAttention, heardOpening, noteOpening } from '../session/session.js';
import { onMissionComplete } from '../adventure/rewards.js';

/** She taps faster than a "no" is said: while she hears one, the same is not started again this soon. */
const NO_AGAIN_MS = 1500;

/** Item mixes (see learning/scheduler.js): tired → nothing new; winding down → something she knows. */
const TIRED_MIX = { learning: 0.6, familiar: 0.4 };
export const EASY_MIX = { familiar: 1, learning: 0.15 };
import { maxLevel } from '../levels/data.js';
import * as ui from '../ui.js';
import { pick } from '../util.js';
import { PLACES } from '../places.js';

/** How much grass the device can take. */
export const detail = () => ({ low: 0.3, sharp: 0.3, medium: 0.6, high: 1 }[post.tier]);

/**
 * Shared flow: N rounds → progress paws → optional outro → celebration + badge (+ level up).
 * Each question a round asks (this.question → this.correct / this.wrong) is scored for levelling
 * (progress/levelup.js), and its learning events update the per-letter/number mastery.
 */
export class Mission extends Stage {
  constructor(game, kind) {
    super();
    this.post = { tilt: 0.35, focus: 0.45, band: 0.3 };
    this.game = game;
    this.kind = kind;
    this.area = PLACES[kind].area;
    this.level = levelFor(kind);
    this.L = settingsFor(kind);
    this.rounds = this.L.rounds ?? 3; // GAME.md "rounds" column (Name Train: the word's letters)
    this.cheerUntil = 0;
    this.walking = false;
    this.prompt = '';
    this.answers = []; // learning events of the questions she solved: the run is scored on these
    this.learn = new QuestionTracker(learning); // turns this mission's taps into learning events
    this.roundIndex = 0;
    this.bubbleAt = 'middle'; // 'left' keeps the top middle of the scene in view
  }

  enter() {
    this.build();
    ui.missionHud({ rounds: this.rounds, level: this.level, total: maxLevel(this.kind), bubbleAt: this.bubbleAt, onHome: () => this.leaveTo(() => this.game.home()) });
    this.onUpdate(() => this.tickAssist());
    this.onUpdate((dt, t) => {
      if (this.pup) this.pup.userData.idle(t);
      if (this.girl) {
        if (t < this.cheerUntil) this.girl.userData.cheer(t);
        else if (this.walking) this.girl.userData.walk(t);
        else this.girl.userData.idle(t);
      }
    });
    this.run();
  }

  exit() {
    this.aid = null;
    this.learn.cancel();
    this.scene.getObjectByName('sky')?.removeFromParent(); // (spaceSky() keeps that mesh for the next game: still in this scene, it would keep all of it in memory)
  }

  async run() {
    await wait(500);
    for (let r = 0; r < this.rounds; r++) {
      if (!this.alive) return;
      this.roundIndex = r;
      await this.round(r);
      this.learn.cancel(); // anything left open in this round is dropped
      if (!this.alive) return;
      this.stopIdle();
      ui.setProgress(r + 1);
      sfx.pop();
      await wait(450);
      if (this.alive) await this.checkAttention(r);
    }
    if (!this.alive) return;
    await this.talk; // (the praise for her last answer is heard before the ending)
    if (!this.alive) return;
    await this.outro();
    if (this.alive) this.finish();
  }

  async outro() {}

  /**
   * Between rounds (always right after a success): if she seems tired, ask nothing new; if it's time
   * to stop, the next round is the last one — an easy one, announced with "Jeszcze tylko jedno!".
   */
  async checkAttention(r) {
    const state = checkAttention();
    if (state === 'ok' || this.windingDown) return;
    if (state === 'tired') { this.easyMix ||= TIRED_MIX; return; }
    this.easyMix = EASY_MIX;
    if (r >= this.rounds - 1 || !this.canWindDown) return; // the mission ends now anyway (or can't be cut short)
    this.windingDown = true;
    this.rounds = r + 2;
    ui.setRounds(this.rounds);
    await this.talk; // (not over the praise for her last answer)
    if (!this.alive) return;
    await this.say(T.oneMore());
  }
  /** Can this mission be cut short? (Name Train: the word has to be finished.) */
  get canWindDown() { return true; }

  /** What the ending says, in order: the place's own line, then the one reward (the stars she won, with the badge when it is new). Each segment stands alone. */
  ending({ gained, badgeNew }) { return [...(this.doneLine?.() || T.done()), ...T.reward(gained, badgeNew)]; }

  /** She goes (home, again, another place): what the ending still meant to say, ask or play stays unsaid. */
  leaveTo(go) {
    this.leaving = true;
    hush();
    go();
  }

  async finish() {
    if (this.leaving) return;
    ui.hideBubble();
    const got = ui.badges.add(this.kind);
    const { level, gained } = recordMission(this.kind, scoreRun(this.answers));
    const { finale } = missionDone(this.kind); // the session director counts it (the hub suggests what's next)
    onMissionComplete(this.kind, { completions: got[this.kind], finale }); // Adventure Bay changes (shown in the hub)
    // fanfare, fireworks and confetti mean that she won something: a star, a new badge, the session's finale. Any other
    // run ends on the place's own ending. The siren belongs to the finale.
    const badgeNew = got[this.kind] === 1, won = gained > 0 || badgeNew || !!this.bigFinish;
    if (won) {
      sfx.fanfare();
      fireworks(this, this.view.look, { bursts: this.bigFinish ? 9 : 6 });
    }
    if (this.bigFinish) setTimeout(() => { if (this.alive && !this.leaving) sfx.siren(2); }, 900);
    this.cheer(won ? 6 : 2);
    this.pup?.userData.setHappy(won ? 8 : 3);
    // a line cut by her leaving never ends, so the celebration does not ask its question after she has gone; a line cut by another one still does
    const talk = say(this.ending({ gained, badgeNew })).then(() => (this.leaving ? new Promise(() => {}) : undefined));
    ui.celebrate({
      kind: this.kind,
      level,
      total: maxLevel(this.kind),
      gained,
      won,
      talk, // "Jeszcze raz czy na wyspę?" comes right after the reward line
      onHome: () => this.leaveTo(() => this.game.home()),
      onAgain: () => this.leaveTo(() => this.game.startMission(this.kind)),
    });
    await talk;
    while (this.alive && won) {
      if (this.pup) await hop(this.pup, 0.6, 500);
      if (!this.alive) return;
      await wait(200);
    }
  }

  // ----- helpers for subclasses -----
  /** The open question doesn't count as right first time (this.wrong() does this already). */
  miss() { this.missed = true; }
  /** Names what the round was about ('L:B'). Nothing reads it any more (learning events carry skill + item). */
  item() {}

  // ----- learning events (see src/learning/) -----
  /** Choose what to ask next for a skill (adaptive). Numbers in, numbers out. */
  pick(skill, pool, opts) {
    const item = pickItem(skill, pool, { mix: this.easyMix, ...opts });
    return typeof pool[0] === 'number' ? Number(item) : item;
  }
  /**
   * What this round (or step) is asking. skill: one of SKILLS; item: e.g. 'B' or 4.
   * hooks (all optional) say how this mission helps (src/learning/assist.js):
   *   short     segments for the short prompt ("Gdzie jest Be?"), or a function returning them
   *   hint()    show a clue that is not the answer; may return segments to say ("Be jak banan!")
   *   simplify() make it easier without showing the answer (e.g. one wrong option leaves). With two or fewer to
   *             pick from, one leaving would leave the answer, so the clue (hint) comes instead
   *   reveal()  show the answer (e.g. this.hint(obj) pulses it); she still taps it herself
   *   Only reveal shows the answer: a wrong tap gets "no" and the question again (this.wrong), nothing more.
   * opts:
   *   scored: false  it can't really be got wrong (an automatic give): it doesn't count for levelling or mastery
   *   options: n     how many things she can pick from, so mastery can tell knowing from guessing
   *                  (default: the level's "choices" column, when it has one; mastery assumes 3 otherwise)
   */
  question(skill, item, hooks = {}, { scored = true, options = this.L.choices } = {}) {
    const q = this.learn.current;
    if (q && q.skill === skill && q.item === String(item)) { Object.assign(this.aid?.hooks || {}, hooks); return; } // same question: keep timers
    this.missed = false;
    this.learn.open({ mission: this.kind, skill, item, level: this.level, round: this.roundIndex, scored, options });
    this.aid = { hooks: { ...hooks }, state: createAssist(), quietFrom: performance.now() };
  }
  /** She got it. */
  correct(chosen) {
    const ev = this.learn.correct({ chosen });
    if (ev) this.answers.push(this.missed ? { ...ev, firstTry: false } : ev);
    this.aid = null;
  }
  /**
   * She picked something else. A clear, kind "no" (a falling tone, the thing she tapped shakes its head and so
   * does Chase, "Nie, to nie ten."), then the question again or the next step of help.
   * said: the scene's own "no" instead ("Nie, to Em.", "Za mało!"); it never names the answer.
   * help:false when those words are the whole answer: no question again, no step of help.
   * Resolves when the "no" has been said.
   */
  wrong(chosen, { obj = null, said = null, help = true, quiet = false } = {}) {
    this.miss();
    this.learn.wrong({ chosen });
    if (!quiet) { // quiet: it still counts, but the scene answers in its own gentle way (no tone, no head shakes)
      sfx.no();
      if (obj) shakeNo(obj);
      if (this.pup) shakeNo(this.pup, { amp: 0.6 });
    }
    const aid = this.aid;
    if (!aid) return;
    const action = onWrong(aid.state);
    onActivity(aid.state);
    const now = performance.now(), says = said ? said.join(' ') : ''; // (every general "no" says the same)
    aid.quietFrom = now;
    if (aid.no?.says === says && now - aid.no.at < NO_AGAIN_MS) { // she is hearing it: the help shows now, its words wait
      this.holdWords();
      if (help) this.runAssist(action, [], { repeat: false });
      return aid.no.line;
    }
    aid.after = null; // (a "no" interrupts)
    const no = aid.no = { says, at: now };
    no.line = (help ? this.runAssist(action, said || T.no()) : this.say(said)).then(() => { if (aid.no === no) aid.no = null; });
    return no.line;
  }
  /** Lines about this question wait for the one being said to end. */
  holdWords() {
    const aid = this.aid, heard = this.lastLine;
    if (!this.speaking || aid.after) return;
    aid.after = heard;
    heard.then(() => { if (aid.after === heard) aid.after = null; });
  }
  /** At levels that mix lookalikes on purpose, a lookalike mix-up gets named: "Nie, to Pe." */
  lookalikeNo(target, chosen) {
    return this.L.similar && isLookalike(target, chosen) ? T.noLookalike(chosen) : null;
  }
  /** A step done right: a bright chime, and "Tak!" to say before what it was ("Tak! Dwa!"). */
  yes() { sfx.yes(); return T.yesStep(); }

  /**
   * Taps that count ("make it flash three times") play in turn: each step waits for the one before, so a quick tap
   * is counted, never dropped. A tap that has to wait is answered at once by the engine (input/answer.js). The tap
   * that ends the count (the boat, the flag) goes in the same line, so it is judged after every step has played.
   * step() may return a promise; inTurn resolves when the step has played.
   */
  inTurn(step) {
    const go = () => (this.alive ? step() : undefined);
    const turn = Promise.resolve(this.turn ? this.turn.then(go) : go()).finally(() => { if (this.turn === turn) this.turn = null; });
    this.turn = turn;
    return turn;
  }

  // ----- help driver -----
  assistTiming() {
    const s = CONFIG.assistSeconds;
    return s ? { nudgeMs: s.nudge * 1000, shortPromptMs: s.shortPrompt * 1000, hintMs: s.hint * 1000, revealMs: s.reveal * 1000 } : TIMING;
  }
  /** Runs every frame: gives the next bit of help when she has been quiet long enough. */
  tickAssist() {
    if (!this.aid || !this.alive || this.speaking) return;
    const action = onIdle(this.aid.state, performance.now() - this.aid.quietFrom, this.assistTiming());
    if (!action) return;
    if (action === 'hint') this.learn.timeout(); // a long hesitation (for fatigue / mastery)
    this.runAssist(action);
  }
  /** Back from a locked iPad / another app: the help clock and her answer time skip the time away. */
  resumed(ms) {
    if (this.aid) this.aid.quietFrom = Math.min(this.aid.quietFrom + ms, performance.now());
    this.learn.paused(ms);
  }
  /**
   * Do one help action: visuals via the scene's hooks, plus a short spoken line (said first).
   * A hook may return segments to say instead of the short prompt, or a promise when it speaks itself.
   * repeat false: what she is hearing plays on, unless the help has words of its own. Returns the line it says.
   * A question that still waits to be said (askAfter) is said here in full instead: the short prompt means little before it.
   */
  runAssist(action, said = [], { repeat = true } = {}) {
    const aid = this.aid;
    if (!aid) return;
    if (action === 'nudge') { ui.nudgeBubble(); if (this.pup && !this.pupRides) hop(this.pup, 0.3); return; }
    const h = aid.hooks, first = aid.queued;
    const short = first ? this.prompt : (typeof h.short === 'function' ? h.short() : h.short) || this.prompt || [];
    if (action !== 'retry') this.helped(aid.state.level);
    const step = action === 'simplify' && (this.learn.current?.options ?? 3) <= 2 ? 'hint' : action;
    const out = { hint: h.hint, simplify: h.simplify, reveal: h.reveal }[step]?.(said);
    if (out && typeof out.then === 'function') return this.lastLine;
    const own = Array.isArray(out) ? out : action === 'reveal' && h.reveal ? T.here() : null; // the answer pulses: point, don't ask again
    if (!own && !repeat) return;
    const line = this.say([...said, ...(own || short)]);
    if (first && !own) this.questionIn(line);
    return line;
  }
  /**
   * Say something (no help fires while speaking). A newer line cuts this one short. A line that waits its turn
   * (holdWords) is dropped if a newer one is asked for, she solves the question or she leaves meanwhile.
   * opts.endMs: the line holds nothing back for longer than this once it is being said (endWithin).
   * Resolves when it is over: true if nothing newer was asked for, so what belongs after it can be said.
   */
  say(segments, opts) {
    const token = (this.sayToken = (this.sayToken || 0) + 1);
    const aid = this.aid;
    this.speaking = true;
    const speak = () => {
      const spoken = say(segments);
      spoken.then((heard) => this.noteHeard(heard));
      return opts?.endMs ? this.endWithin(spoken, opts.endMs) : spoken;
    };
    const first = this.keep || aid?.after;
    const line = first
      ? first.then(() => (token === this.sayToken && aid === this.aid && !this.leaving ? speak() : undefined))
      : speak();
    return (this.lastLine = line.then(() => {
      const newest = token === this.sayToken;
      if (newest) this.speaking = false;
      return newest;
    }));
  }
  /** line, or nothing after ms: a clip that hangs while loading never ends. Counted in frames, so time away is not. */
  endWithin(line, ms) {
    return new Promise((resolve) => {
      let left = ms / 1000;
      const end = (heard) => { off(); resolve(heard); };
      const off = this.onUpdate((dt) => { if ((left -= dt) <= 0) end(); });
      line.then(end);
    });
  }
  /** talk (the praise for her last answer) is heard to its end: whatever is to be said meanwhile waits, a "no" too. */
  keepWhole(talk) {
    if (!talk) return;
    this.keep = talk;
    talk.then(() => { if (this.keep === talk) this.keep = null; });
  }
  /**
   * Take this as a line is asked for, and call it after what comes between (the hops, the flashes): false once
   * anything newer has been asked for, so what was to follow stays unsaid.
   */
  stillNewest() {
    const mine = this.sayToken;
    return () => this.sayToken === mine;
  }
  /**
   * A place's opening: all of `full` until she has heard it to the end once this sitting, then `short` (often nothing),
   * so a repeat visit goes to the question. variant: a place that opens in more than one way (a new kind of question).
   */
  opening(full, short = [], variant = '') {
    const id = variant ? `${this.kind}:${variant}` : this.kind;
    if (heardOpening(id)) return short;
    this.unheard = { id, words: full };
    return full;
  }
  /** An opening said on its own before the first round, once `ready` (her rocket has landed). A repeat waits for neither. */
  async greet(full, ready) {
    const words = this.opening(full);
    if (!words.length) return;
    await ready;
    if (this.alive && !this.leaving) await this.say(words);
  }
  /**
   * These segments were said to their end (of a line said whole, or cut after them). An opening all of whose words
   * are among them counts as heard, also when the question said after it in the same line was cut.
   */
  noteHeard(heard = []) {
    const due = this.unheard;
    if (!due || !due.words.every((w) => heard.includes(w))) return;
    this.unheard = null;
    noteOpening(due.id);
  }
  /** Help was shown: 1 question repeated · 2 clue · 3 answer revealed. */
  helped(level) { this.learn.assist(level); }
  /**
   * She tapped the speech bubble to hear the question again. Between questions, and while this one still waits to be
   * said for the first time, there is nothing to repeat: the bubble only bounces.
   */
  replay() {
    if (!this.aid || this.aid.queued || !this.prompt.length) return ui.nudgeBubble();
    this.unlessSpeaking(() => { this.helped(1); replayed(); onActivity(this.aid.state); this.ask(this.prompt); });
  }
  /** A tap on the bubble starts nothing over a line she is hearing (and logs no help): the bubble bounces, so it is felt. */
  unlessSpeaking(again) {
    if (this.speaking) ui.nudgeBubble();
    else again();
  }
  /** A tap on the game that hit nothing (reported by the engine). Motor slip, not a wrong answer. */
  onMissTap() { this.learn.missTap(); }
  cheer(seconds = 1.5) { this.cheerUntil = performance.now() / 1000 + seconds; }
  praise() { return pick(PRAISE); }

  /** Everyone reacts to a right answer: sparkles, happy faces, a little camera push. */
  success(at, { big = false } = {}) {
    if (at) sparkle(this, at, { count: big ? 26 : 18 });
    this.cheer(big ? 2.2 : 1.5);
    this.girl?.userData.setHappy(2);
    this.pup?.userData.setHappy(2);
    if (this.pup && !this.pupRides) hop(this.pup, 0.55);
    this.push();
  }

  /** Heroes turn to look at something. */
  lookAt(obj) {
    const p = obj.isVector3 ? obj : obj.getWorldPosition(new THREE.Vector3());
    this.girl?.userData.lookAt(p);
    this.pup?.userData.lookAt(p);
  }

  /** Small camera push-in and back, for emphasis. */
  push(amount = 0.06, ms = 900) {
    if (this.pushing) return;
    this.pushing = true;
    const base = this.view.pos.clone(), look = this.view.look;
    animate(ms, (t) => {
      const k = Math.sin(t * Math.PI) * amount;
      this.view.pos.copy(base).lerp(look, k);
    }, ease.inOut).then(() => { this.view.pos.copy(base); this.pushing = false; });
  }

  /** Say the question now, and again whenever she goes quiet. (A scene that queues its lines drops it once she has moved on.) */
  ask(segments) {
    this.prompt = segments;
    const q = this.learn.current;
    this.questionIn(this.say(segments, () => this.learn.current === q));
  }
  /** The question is said in this line, alone or after a "no". */
  questionIn(line) {
    if (this.aid) this.aid.queued = false;
    const q = this.learn.current;
    line.then(() => {
      if (this.learn.current !== q) return;
      this.learn.promptEnded();                         // latency counts from here…
      if (this.aid) this.aid.quietFrom = performance.now(); // …and so does the quiet-time help
    });
  }
  /** The question is open now, so she can answer at once; it is said when talk (the line for her last answer) ends and nothing newer is being said. A "no" that comes first says it (runAssist). */
  askAfter(talk, segments) {
    if (!talk) return this.ask(segments);
    this.prompt = segments;
    if (this.aid) this.aid.queued = true;
    const q = this.learn.current, open = () => this.alive && this.learn.current === q;
    Promise.resolve(talk).then(async () => {
      while (open() && this.speaking) await this.lastLine; // (a "no" or her own count came over the talk: heard first)
      if (open() && this.aid?.queued !== false) this.ask(segments);
    });
  }
  /** She did something (a tap): the quiet-time help restarts from now, and what is said to her next does not wait. */
  poke() { if (this.aid) { this.aid.quietFrom = performance.now(); this.aid.after = null; } }
  /** The question is over (solved / moving on): no more help for it. */
  stopIdle() { this.aid = null; this.prompt = ''; }

  // ----- shared world -----
  /**
   * Sky, lights, grassy ground with waving grass + flowers, trees, distant hills, clouds, butterflies.
   * clear: [x, z, r] spots to keep free (where the action happens).
   */
  meadow({ groundColor = '#5dbb4f', trees = true, flowers = true, hills = true, clear = [[0, 0, 7]], treeRing = [11, 20], behindOnly = true, grassRadius = 22 } = {}) {
    addSkyAndLights(this.scene, { shadowSize: 13 });
    this.scene.add(mesh(new THREE.CircleGeometry(160, 48), groundMat(groundColor, 60), { rx: -Math.PI / 2 }));
    const k = detail();
    if (flowers) this.scene.add(makeMeadowDetail({ radius: grassRadius, blades: Math.round(5000 * k), flowers: Math.round(140 * k) + 40, keepOut: clear }));
    if (hills) this.scene.add(makeHills({ radius: 75, count: 12, trees: k > 0.5 }));
    if (trees) {
      const n = 16;
      for (let i = 0; i < n; i++) {
        const a = behindOnly ? Math.PI * (0.05 + 0.9 * (i / (n - 1))) : (i / n) * Math.PI * 2;
        const r = treeRing[0] + Math.random() * (treeRing[1] - treeRing[0]);
        const x = Math.cos(a) * r, z = -Math.sin(a) * r * 0.75 - 2;
        if (clear.some(([cx, cz, cr]) => Math.hypot(x - cx, z - cz) < cr + 1.5)) continue;
        const t = makeTree({ scale: 1 + Math.random() * 0.7 });
        t.position.set(x, 0, z);
        this.scene.add(t);
      }
    }
    for (let i = 0; i < 6; i++) {
      const c = makeCloud({ scale: 2 + Math.random() * 1.5 });
      c.position.set(-60 + i * 24, 22 + Math.random() * 8, -55 - Math.random() * 20);
      c.userData.tick = (dt) => { c.position.x += dt * 0.5; if (c.position.x > 80) c.position.x = -80; };
      c.userData.mergeOK = true;
      this.scene.add(c);
    }
    for (const side of [-1, 1]) {
      this.scene.add(makeButterfly({ center: [side * 8.6, -4.5], radius: 1.6, height: 2.5, color: side < 0 ? '#f472b6' : '#60a5fa' }));
    }
    for (let i = 0; i < 3; i++) this.scene.add(makeBird({ radius: 30 + i * 6, height: 18 + i * 2, seed: i * 2.1 }));
  }

  addHeroes(girlPos, girlRot, pupPos, pupRot) {
    this.girl = makeGirl();
    this.girl.position.copy(girlPos);
    this.girl.rotation.y = girlRot;
    this.pup = makePup();
    this.pup.position.copy(pupPos);
    this.pup.rotation.y = pupRot;
    this.scene.add(this.girl, this.pup);
    this.shadowUnder(this.girl, 0.7);
    this.shadowUnder(this.pup, 0.85);
    this.girl.userData.tapHeight = 1.7;
    this.pup.userData.tapHeight = 1.5;
    this.tappable(this.pup, () => { sfx.bark(); hop(this.pup, 0.5); this.pup.userData.setHappy(1.2); });
    this.tappable(this.girl, () => { sfx.pop(); this.cheer(); hop(this.girl, 0.35); });
  }

  /** Soft contact shadow that follows an object and fades as it jumps. */
  shadowUnder(obj, radius = 0.8, opacity = 0.38) {
    const s = contactShadow(radius, opacity);
    this.scene.add(s);
    const p = new THREE.Vector3();
    const base = obj.scale.x || 1;
    this.onUpdate(() => {
      if (!obj.parent) { s.visible = false; return; }
      obj.getWorldPosition(p);
      s.position.set(p.x, 0.03, p.z);
      const h = Math.max(0, p.y);
      s.scale.setScalar((1 + h * 0.15) * Math.max(obj.scale.x / base, 0.001));
      s.material.opacity = opacity * Math.max(0.15, 1 - h * 0.35) * (obj.visible ? 1 : 0);
    });
    return s;
  }

  /** Pop an object in from above with a bounce. */
  dropIn(obj, y, delay = 0, ms = 750) {
    const y0 = y + 8;
    obj.position.y = y0;
    return wait(delay).then(() => animate(ms, (t) => { obj.position.y = y0 + (y - y0) * t; }, ease.bounce));
  }

  /**
   * A clue that walks her eye along things one at a time, a pop each, without saying how many (the dots, the
   * craters, the floors, the stars so far). light(x) shows one; it may return a function that puts it back after
   * its turn. Stops when the question is answered.
   */
  async pointAlong(things, light, ms = 650) {
    const q = this.learn.current;
    for (const x of things) {
      if (!this.alive || this.learn.current !== q) return;
      const off = light(x);
      sfx.pop();
      await wait(ms);
      off?.();
    }
  }

  /** Help: take one wrong option away (it can't be tapped any more). */
  removeOption(obj) {
    if (!obj?.parent || obj.userData.gone) return;
    obj.userData.gone = true;
    this.untap(obj);
    sfx.whoosh();
    this.shrinkAway(obj, 450);
  }

  shrinkAway(obj, ms = 350) {
    const s0 = obj.scale.x;
    return animate(ms, (t) => obj.scale.setScalar(Math.max(0.001, s0 * (1 - t))), ease.in).then(() => obj.removeFromParent());
  }

  /** Arc-jump an object to a point. */
  jumpTo(obj, to, { height = 1.2, ms = 450 } = {}) {
    const from = obj.position.clone();
    return animate(ms, (t) => {
      obj.position.lerpVectors(from, to, t);
      obj.position.y += Math.sin(t * Math.PI) * height;
    }, ease.linear);
  }

  /** The answer pulses (the last step of help). */
  hint(obj, isDone, target = obj) {
    this.helped(3);
    this.pulseUntil(obj, isDone, target);
  }

  /** Pulse an object's scale until isDone(): the answer (this.hint), or the thing to tap (the lamp, the horn). */
  pulseUntil(obj, isDone, target = obj) {
    if (obj.userData.hinting) return;
    obj.userData.hinting = true;
    const base = target.scale.clone();
    const off = this.onUpdate((dt, t) => {
      if (isDone() || !obj.parent) { off(); obj.userData.hinting = false; if (obj.parent) target.scale.copy(base); return; }
      target.scale.copy(base).multiplyScalar(1 + Math.max(0, Math.sin(t * 7)) * 0.13);
    });
  }
}
