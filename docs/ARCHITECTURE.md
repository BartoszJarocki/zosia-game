# Architecture (audit before the learning-system roadmap)

Snapshot of how the game works today, written before Phase 1 of `docs/ROADMAP.md`.
Plain JavaScript (ES modules) + three.js r186, built with Vite 8, deployed to Vercel as a PWA.
Tests: `npm test` (Node's built-in runner, `tests/`).

## Map of the code

| Area | Files |
|---|---|
| Boot, routing, PWA registration | `src/main.js` |
| Renderer, frame loop, tweens, taps, `Stage` base | `src/engine.js` |
| Post-processing (bloom, tilt-shift, grade, quality tiers) | `src/fx/post.js` |
| Draw-call merging | `src/fx/optimize.js` |
| Particles, paw-wipe transition | `src/fx/particles.js`, `src/fx/transition.js` |
| Missions | `src/scenes/mission.js` (base) + `letters.js` (Kitty Park), `balloons.js`, `name.js` (Name Train), `cones.js`, `stones.js` (River), `counting.js` (Treat House), `lookout.js` |
| Hub (Adventure Bay) | `src/scenes/hub.js` |
| Characters / models / world | `src/characters.js`, `src/models.js`, `src/world/*.js`, `src/textures.js`, `src/scenery.js` |
| Levels (data from `GAME.md`) | `src/levels/parse.js` (pure parser + schema), `src/levels/data.js` (loads GAME.md), `src/levels.js` (assist, distractors, number choices) |
| Progress / adaptivity | `src/progress.js` |
| UI overlay (HTML) | `src/ui.js`, `src/style.css` |
| Audio + speech | `src/audio.js`, `src/voice-key.js`, `src/lang/pl.js` (every spoken line) |
| Settings | `src/config.js` |
| Tooling | `scripts/check-levels.mjs` (`npm run check`, runs before build), `scripts/voices.mjs` (`npm run voices`) |

## Scene lifecycle

- `engine.setStage(stage)`: marks the old stage `alive = false`, calls `exit()`, disposes its geometry, textures
  and lights, clears all tweens, then `enter()` → `collect()` (finds `userData.tick` objects) → `optimizeScene()` → post-processing setup.
- **What stays on the GPU:** a texture marked with `keep()` (textures.js) survives scene changes; use it for what is made once and the island draws (its faces, fur, ground, water ripples). A dropped scene frees every other texture on its materials, and `releaseTextures()` forgets the cached faces nobody kept. The stars behind the space games are painted once (`starField()` in world/space-art.js, 8 MB of canvas); nine games put them on the GPU with `spaceSky(scene)`, the Telescope with its own clone of `starField()`, and each takes them off when she leaves, because the upload is cheap and the memory is not. The one sky mesh of `spaceSky()` also comes out of the scene then (`Mission.exit`), or it would hold the whole left game in memory.
- **What she sees with a space fact:** `FACT_SHOWS` in world/space-facts.js names a builder for each fact that has a picture. Add a row there and `Space.showFact()` builds it on first use, keeps it for the trip, moves it and takes it away with the fact. Its planets are copies of the map's own (`copy(kind)`), so they add no texture.
- **The Kosmos map in two shapes:** `LAYOUTS` in scenes/space.js has one table per shape of screen, and `layoutFor(width, height)` picks it (wider than tall is landscape, square is portrait, as the CSS does). Both hold the same stops at the same sizes, so a turn only moves them: `Space.lay()` puts the planets on the other road and builds that road again, freeing the old one's geometry. It is idempotent, so the several resize events of one turn build one road. While a close-up is on screen, `lay` waits for `showMap()`, and the camera moves with the planet.
- `main.js` wraps every switch in `pawWipe()` (`game.hub()`, `game.startMission(kind)`); the wipe ignores requests while running.
- **Stage** (engine.js): `scene`, `view {pos, look, minWidth}` (camera framing, read every frame), `post` (tilt-shift settings and an optional `bloom()` predicate evaluated each frame),
  `tappable(obj, fn)` / `untap`, `onUpdate(fn)` (returns an unsubscribe), `update(dt, t)`.
- Async flows check `this.alive` after every `await`; tweens of a dead stage never resolve, which ends those flows.
- That disposal reads only the materials of objects still in the scene. A stage frees what it holds elsewhere: `scene.background`, shader uniforms, render targets, and per-instance textures whose mesh left during play.

## Mission interface (`src/scenes/mission.js`)

```
constructor(game, kind)   level = levelFor(kind); L = settingsFor(kind); rounds = L.rounds (GAME.md "rounds" column)
enter()                   build() → missionHud() → character idle updater → run()
run()                     for r in rounds: missed=false; roundItem=null; await round(r);
                          firstTry += !missed; recordItem(roundItem, !missed); paw fills
                          → await outro() → finish()
finish()                  badge + recordMission(kind, firstTry, rounds) → level up? → celebrate
```

Subclasses implement `build()`, `round(r) → Promise` (resolves when solved) and optionally `outro()`.
Every round follows the same pattern today:

1. pick a target with `pickTarget(pool, prefix, this.last)` and call `this.item(prefix + target)`
2. show the bubble (`ui.bubble`) and `this.ask(T.…)`
3. on a tap: `this.poke()` (reset idle timer), `this.lookAt(obj)`
4. right → `stopIdle()`, animation, `this.success(pos)`, `say(...)`, `resolve()`
5. wrong → `wrong++`, `this.miss()`, `sfx.oops()`, wiggle, `say(thatsX + whereY)`, and after 2 wrong `this.hint(obj)` (pulse)
   (River "next" mode and Lookout "relative" mode also *reveal* the number after the first slip)

Helpers on the base: `ask/poke/stopIdle` (prompt + idle repeat every `idleRepeatSeconds` = 12 s, **verbatim, forever**; replaced in Phase 4),
`success` (sparkles, happy faces, camera push), `hint` (pulse), `dropIn`, `shrinkAway`, `jumpTo`, `shadowUnder`,
`lookAt`, `cheer`, `praise`, `meadow` (shared world), `addHeroes`.

Item prefixes in use: `L:` letters (Kitty Park, Balloon Hill, Name Train), `N:` numerals (Cone Road, Lookout),
`Q:` give-N (Treat House), `H:` how-many (Treat House). The River records no items.

## Persistence model (localStorage, per device)

| Key | Shape | Owner |
|---|---|---|
| `pup-patrol-progress` | `{ v: 3, missions: { [kind]: { level, good, lastAcc } }, items: { [prefix+item]: { n, ok } }, skills, sessions }` (see `progress/migrations.js`) | `progress.js` |
| `pup-patrol-badges` | `{ [kind]: count }` | `ui.js` (`badges`) |
| `pup-patrol-quality-v2` | `'low' / 'sharp' / 'medium' / 'high' / 'medium-locked' / 'sharp-locked' / 'sharp-final' / 'low-final' / 'low-locked'` | `fx/post.js` and `fx/quality.js`. The table in `quality.js` says where each value goes. Within a day no value comes back, and a device that has been at `low` climbs back to `sharp` at most, once. `low-locked` is only read, from versions without `sharp`. |
| `pup-patrol-quality-day` | local date, `Date#toDateString()` | `fx/post.js`. Written with the tier and at every start in `auto`. The first start on another date moves the tier by the table's `newDay`: `low-final` to `low`, `sharp-locked` and `sharp-final` to `sharp`. A missing or unreadable day moves nothing. |

- Migration exists once: a missing/old `progress` is rebuilt from badge counts (`level = 1 + badges / 2`), so stars are never lost.
- Writes are synchronous on every change, wrapped in try/catch (private mode etc.).
- `#reset` clears progress and badges.

## Progression and adaptivity (today)

- **Mission level** (`progress.js`, `progress/levelup.js`): a run is "good" at ≥ 65% first-try questions; `goodRunsPerLevel` (1)
  good run → next level, a perfect run of 5+ questions → two levels (up to the number of rows in GAME.md, and each level's
  `needs` gate must be open). Never goes down.
- **Assist** (`levels.js` ASSIST): if the last run was < 45% first-try, the next run uses gentler settings
  (fewer choices, answer shown…). Per mission, coarse.
- **Item selection** (`progress.pickTarget`): weighted random over the pool; weight 1.6 for new (seen < 2),
  0.6–3 by miss rate otherwise; never the same item twice in a row.
- **Level data**: `GAME.md` tables → `parse.js` (schema, limits, cross-checks) → `LEVELS`. `npm run check` validates
  and lists unrecorded voice lines; the build fails on errors.

## Audio

- `sfx.*`: synthesised Web Audio effects (no files): pop, good, oops, bark, meow, ding, siren, fanfare…
- `say(segments)`: plays pre-recorded ElevenLabs clips (`public/voice/<key>.mp3`, key = hash of text + voice + model + settings)
  through Web Audio, with `CONFIG.voicePause` between segments; falls back to the device's Polish TTS for anything unrecorded,
  and for a clip that has not loaded after 4 s.
  The last 40 decoded clips stay in memory; an older one is decoded again from its file.
  A newer `say()` interrupts the current one. `hush()` stops everything.
- Every line lives in `src/lang/pl.js` (`T.*`); `allSegments(levels, letters)` lists everything the level data can make the
  game say, which `npm run voices` records.

## Input

- 3D taps: one `pointerdown` listener on the canvas. Raycast against `stage.tappables`; if nothing is hit, the nearest
  tappable within 14% of the screen (projected position + `userData.tapHeight`) is chosen. **Taps that hit nothing are
  currently ignored** (no signal).
- HTML: overlay in `#ui` (`:where(#ui > *)` catches taps by default; the top bar and passthrough bubbles let them through).
  Elevator panel buttons (`ui.liftPanel`), home/again buttons (the celebration's ignore the first 1.5 s), the bubble
  (tap = repeat the question; only a bounce while a line is being said or the question still waits its turn,
  `Mission.replay`; see-through, only the speaker's 88 px square).
- Drag and drop since Phase 13 (`stage.draggable`). One drag at a time: while a finger holds one, a pointerdown on
  another draggable runs its `onTap`, unless the first finger has moved past `TAP_PX` (then the second is a palm).
  A still finger held for more than `REST_MS` gets no `onTap` when it lifts if another tapped meanwhile, however
  short the overlap (`tappedBeside`).

## Reusable helpers worth keeping

`animate(ms, fn, ease)`, `wait`, `hop` (squash & stretch; it ends where the thing has been moved to meanwhile), `wiggle`, `Mission.success/hint/jumpTo/dropIn`,
`sparkle/fireworks/dust`, `ui.bubble` modes (big, dots, word+at, seq, passthrough), `pickTarget`, `distractors`
(lookalike-aware), `numberChoices` (±1 neighbours), `parseGame` (pure, testable).

## Debug routes

`#letters #balloons #name #cones #stones #counting #lookout` (jump straight into a mission), `#avatar` (character close-up),
`#reset`, `#parent` (read-only progress page for grown-ups: `src/parent/`), `?q=low|sharp|medium|high` (force graphics tier), `?perf` (draw calls/frame stats in `window.__perf`),
`window.__pup` (`game`, `getStage()`, `camera`, `allSegments()`).

## Learning events (Phase 1)

```
scene ── question(skill, item) / correct(chosen) / wrong(chosen) / helped(level) ──▶ Mission base
engine tap that hits nothing ── onMissTap() ──────────────────────────────────────▶ Mission base
Mission.ask() → prompt finished │ idle repeat → timeout │ bubble tap, when quiet → replay (help 1) │ hint() → help 3
                                       ▼
                        QuestionTracker (src/learning/question.js)
                        first try · attempt · latency · help level · overTap detection
                                       ▼
                        LearningBus `learning` (src/learning/events.js) ──▶ subscribers (Phase 2+)
```

- **One open question at a time** per mission. Re-asking the same skill + item keeps its timer.
- **Latency** is measured from the end of the first spoken prompt (or from opening, if she answers earlier).
- **firstTry** = solved with no wrong choice before it. Miss taps and timeouts are recorded but don't cost the first try.
- **Help levels:** 1 question repeated (short prompt, retry line or bubble tap) · 2 clue (hint / simplify)
  · 3 answer revealed (pulse). See *Unified help* below.
- **A "no" is not restarted:** `aid.no` is the "no" she is hearing. A wrong answer that would say the same within
  1.5 s runs the help step but only says what the step itself adds (`runAssist(action, [], { repeat: false })`).
  "The same" compares the scene's own words (`said`); two general ones always match. A "no" that has ended or was
  cut off, or other words, never hold one back. The step's words wait for the "no" (`holdWords`):
  `Mission.say` starts them when that line ends, unless a newer line, a right answer or leaving has dropped them.
  Her next tap (`poke()`) ends the wait. A scene says what she counts through `this.say`, so her count drops a
  waiting clue instead of being talked over by it.
- **A question that waits:** `askAfter(talk, question)` opens it for her taps and says it when `talk` is over
  (`aid.queued` until then). A wrong answer before that says the "no" and this question in one line, and it then
  counts as asked. The Treat House's "Za mało!" (`help: false`) says only itself, and the question follows later.
  So call `askAfter` in the same step as `question()`, with any delay inside `talk`
  (`Promise.all([wait(500), this.talk])`): before `askAfter` a "no" can only end with the short prompt.
- **Openings:** `this.opening(full, short, variant)` gives `full` until she has heard it to its end this sitting,
  then `short`; `this.greet(full, ready)` says one on its own and, on a repeat, waits for neither the line nor
  `ready` (a rocket landing). What she has heard is on the session (`heardOpening` / `noteOpening`), noted by
  `Mission.noteHeard` with the segments `say()` says it played to their end: a story cut by a newer line, by leaving
  or by the app being put away does not count, a question cut after it does not matter. So `full` holds the story
  only, not the question said in the same line. Use `variant` where the same place asks a new kind of question
  (`cones:dots`).
- **A line kept whole:** `this.keepWhole(talk)` makes every later line wait for `talk`. A waiting line is dropped if a
  newer one is asked for or a question opens, so a praise must not be left waiting when the next round asks: Comet
  Catch awaits `this.keep` before it brings the next comets. A recording that hangs while loading never ends, so
  `say(words, { endMs })` stops waiting for the line that long after it began, counted in frames (Comet Catch's
  praise). Comet Catch also takes catches 10 s after its comets came when the letter has not been heard, and marks
  that question `learn.unscored()`.
- **What follows a line:** `this.say` resolves to true only if nothing newer was asked for. A clue in several lines
  checks that, so it does not talk over a newer "no". A question after a clue that first shows something (the hops,
  the flashes) is asked only if nothing newer was asked for since (`stillNewest()`): `this.speaking` alone misses a
  line that came and ended meanwhile. Mercury's clue does not check yet: it speaks once the dust is off the craters.
- **overTap:** 3+ taps within 1.2 s (the burst's wrong taps still count as attempts).
- Events live in memory only (last 200), on `window.__pup.learning`; `?learnlog` prints them to the console.
  The legacy `items` stats and mission levels are unchanged and still drive the game.

| Mission | Skill | Item |
|---|---|---|
| Kitty Park (`letters`) | `letterVisual`; `letterAudio` when only the picture is shown | letter |
| Balloon Hill | `letterVisual`, one question per balloon to find | letter |
| Name Train | `letterVisual` (`whose`: finding a whole name) | letter (`whose`: the word, e.g. `ZOSIA`) |
| Cone Road | `numeral`; `quantity` when the bubble shows only dots | number |
| River (`stones`) | `numeral`; `sequence` for "what comes next" steps | number |
| Treat House (`counting`) | `counting` (give N); `quantity` (how many?) | number |
| Lookout | `numeral`; `sequence` for "one floor up/down" and for counting on from the die | floor |

## Unified help (Phase 4)

One pure state machine (`src/learning/assist.js`) drives help in every mission; the `Mission` base runs it
(`tickAssist` every frame, `wrong()` on a wrong pick) and scenes only say *how* help looks via hooks:

```js
this.question(skill, item, {
  short,       // segments (or a function) for the short prompt: "Gdzie jest Be?"
  hint(),      // a clue; may return segments to say ("Be jak banan!") or a promise if it speaks itself
  simplify(),  // make it easier (e.g. this.removeOption(wrongBlock))
  reveal(),    // show the answer (this.hint(obj) pulses it); she still taps it herself
});
this.wrong(chosen, T.thatsLetter(chosen));   // the base says it, then the next help step
```

| Quiet (since the prompt ended or her last tap) | Action | Level |
|---|---|---|
| ~5 s | short prompt | 1 |
| ~11 s | hint (also logged as a `timeout`) | 2 |
| ~18 s | reveal + short prompt | 3 |
| ~30 s | one last short prompt, then silence | – |

| Wrong pick | Action | Level |
|---|---|---|
| 1st | "Nie, to nie ten." (or the scene's own "no") + short prompt, nothing else | 1 |
| 2nd | simplify + short prompt (with two or fewer options: the hint instead) | 2 |
| 3rd+ | reveal + "Tutaj!" | 3 |

- Only reveal shows the answer. A scene's wrong-tap branch says no and stops; the hooks below do the rest.
- Steps already covered by wrong taps are skipped (help never steps back down); no help fires while the game is speaking.
- `Mission.pointAlong(things, light)` is the shared "count along" clue: the dots, craters, floors or stars light one by one, a pop each, no number said.
- Timings: `CONFIG.assistSeconds`. Wrong taps play a soft "hm?" (`sfx.oops`) and a wobble; nothing red.

| Mission | hint | simplify | reveal |
|---|---|---|---|
| Kitty Park | letter shown in the bubble + "Be jak banan!" | the block she picked leaves | block pulses |
| Balloon Hill | balloons slow down + "Be jak banan!" | a wrong balloon floats away | target balloons pulse |
| Name Train | ghost letter on the wagon + "Zet jak Zosia!" (`whose`: the name in the bubble) | an extra block leaves (or the hint; `whose`: a wrong train drives off) | block pulses (`whose`: "To pociąg Zosi!") |
| Cone Road | bubble shows numeral + dots, "Trzy kropki!" | a wrong cone leaves | sign pulses |
| River | the stones so far are counted, "Jeden! Dwa!" (in "what's next?" and missing modes) or "Trzy kropki!" | a wrong stone sinks (or the hint) | stone pulses |
| Treat House | give: the N spots light up · how many: count together · flash/hidden: the bowl lifts for a moment | how many: a wrong block leaves + count together | box pulses / block pulses / the bowl lifts |
| Lookout | number + dots in the bubble, "Trzy kropki!" (find: the sign beside the kitten lights up; relative: the floors up to the car light one by one; dice: as many floors as the die says, "Policz piętra!") | as the hint (pickup: the number with its dots) | button pulses |

Tests: `tests/learning/assist.test.js` (state machine). `window.__sayLog = []` collects every spoken line, for browser tests.

## Sessions (Phase 5)

```
start button ─▶ startSession()            src/session/session.js (live state) + director.js (pure rules)
learning events ─▶ noteEvent()             recent latency / help / errors (for Phase 6 fatigue checks)
Mission.finish() ─▶ missionDone(kind) ─▶ progress.recordSession(summary)   (saved: sessions.count, recent ≤ 30)
Hub.enter() ─▶ nextStep() / suggestNext()  'mission' → suggest a place · 'finale' → the Lookout · 'free' → nothing
             └▶ suggestTrip()              the second suggestion: the rocket or the harbour
AreaMap.enter() (launch) ─▶ progress.recordTrip(session)   (where she went last: saved.lastTrip)
```

- A session = `CONFIG.session.missions` (2) regular missions → the Lookout as finale → free play. A break of
  `newAfterMinutes` (15) starts a new one. The Lookout played early is an ordinary mission.
- Suggestions alternate letter and number games and prefer places not played yet this session. The suggested
  place's star grows and sparkles; nothing is ever locked. Hub nudges when she is quiet: at most 2 per visit, none in free play.
- After the first mission the suggestion is a trip (`suggestTrip`): the rocket, or the harbour when her last session
  went to space. That is `lastTrip` (`{ id, areas }`, saved as she sets off, so a session with no finished mission is
  remembered without being listed), or, when a later session is in `sessions.recent`, a space game among its
  `missions`. A save without `lastTrip` is judged
  by that last saved session alone. No trip once she has been on one in this session (`launched`), or while
  `attention` is not `ok`.
- Mission lengths come from GAME.md (`rounds`), following the brief: Kitty Park 4, Balloon Hill 2–3, Name Train 1 word,
  Cone Road 3, River 1–2 crossings, Treat House 3, Lookout 1–2 trips. A "good run" is now ≥ 65% first try (2 of 3).

## Tiredness (Phase 6)

`src/session/attention.js` (pure) scores the last 5 answers against how the session started, from 0 to 1:
answers slower than her first 4 in the same mission (median, so one long pause doesn't count; a Treat House answer is
many taps, a Kitty Park answer one) · random-tap bursts · silences (timeouts) · replays · more help than in the
session's first 4 answers (the help ladder is the same in every mission).
Weighted sum → `ok` (≥ 0.6) · `tired` · `finish` (< 0.35); thresholds in `CONFIG.attention`.
Nothing is judged before 5 answers. A bubble tap counts as a replay only when it says the question again, not
when it only bounces.

Checked by `Mission.checkAttention()` between rounds (always right after a success):
- **tired** → no new items (`TIRED_MIX`), and the session's finale comes after this mission (`shorten`).
- **finish** → "Jeszcze tylko jedno, Zosiu!", the next round is the last and uses an item she knows (`EASY_MIX`),
  celebration, then the hub says goodnight ("czas na odpoczynek") and the island sleeps (`windDown`; saved as `early`).
  The Name Train finishes its word instead of being cut short. `finish` comes once a session: after it,
  `checkAttention()` answers `tired`, so "again" on the celebration plays a whole, familiar mission.
- After the goodnight nothing is locked: a tap on a place wakes Chase with a yawn, starts a new session and opens it.
`?learnlog` also prints the attention state when it isn't ok.

## Adventure Bay remembers (Phase 7)

```
Mission.finish() ─▶ onMissionComplete(kind, { completions, finale })      src/adventure/rewards.js (the only writer)
                      └─ milestoneRewards() → ids ─▶ applyReward(world, id)  src/adventure/world.js (pure: rules, dedupe, caps)
                      └─ world.unseen += id ─▶ progress save (v4: world)
Hub.enter() ─▶ addWorld(hub, world, takeUnseen())                          src/scenes/hub-world.js (drawing + reveal)
```

| Milestone | Reward id | On the island |
|---|---|---|
| Kitty Park finished (each time, up to 6) | `kitten-N` | a rescued kitten wanders near the park, meows when tapped |
| Balloon Hill finished (each time, up to 5) | `balloon-N` | a balloon tied to the Lookout |
| The River (first time) | `bridge` | an arched bridge over the pond |
| Name Train (first time) | `train` | rails round the beach, a little train with her name |
| the session finale (first time) | `lookout-lights` | chasing party lights on the Lookout |

- Each id counts once, ever (replays never duplicate). Existing players get rewards for their badges on upgrade (shown, not announced).
- New things pop in with sparkles and one line ("Zobacz! Nad rzeką stoi nowy most!"); `world.unseen` survives a reload.
- Cost: everything unlocked adds ~45 draw calls (kittens are instanced; train and balloons flattened).
- Taps: invisible place zones (`userData.zone`) give way to a real tappable object behind them.
- Engine: tweens now start when requested (they used to start at the last frame's time, skipping up to 33 ms when idle).

## Island events (Phase 8)

`src/adventure/events.js` (pure): at most one event per hub visit, chosen from the session director's step and suggestion.

| Event | When | On the island | Tap → |
|---|---|---|---|
| `lookout-alarm` | the finale is due | flashing red beacon + bands on the Lookout, siren, "Alarm w Bazie!" | the Lookout |
| `lost-kitten` | Kitty Park is suggested | a kitten up a tree with a "!" bubble, meowing | Kitty Park |
| `balloons-escaping` | Balloon Hill is suggested | lettered balloons rising from the hill | Balloon Hill |

- Events are stories for the suggestion, never locks: every place stays tappable; ignoring one is fine.
- The session remembers the shown event (`pendingEvent`); finishing its mission records it in `world.completedEvents`.
- Hub nudges repeat the story (with a meow / pop / siren), at most twice. `window.__pup.dev.suggest = 'letters'` forces a suggestion (tests, Phase 17 dev tools).

## The Lookout as the session finale (Phase 9)

`LookoutMission` has two modes, chosen when it starts: the normal mission, or the **finale** when the session
director says it is due (the hub's alarm called her there; playing the Lookout earlier is the normal mission).

Both Lookout modes end the same way, and `playAlong()` makes that ending answer taps (floor signs, spots along the
slide) with sounds and movement only, so no line is cut. The Name Train's ending does the same for its train.

Finale: alarm on (red beacon on the tower, the car's light flashes red, siren, Chase barks) → "Alarm w Bazie! Szybko,
wsiadamy do windy!" → **her rides at her Lookout level** (the usual mode and rounds, or the gentler run after a rough one)
→ floors counted along → the kittens hop in → the very top (siren, all signs light up, the beacon flashes faster) → the slide
→ big celebration ("Hura! Psi Patrol uratował dzień!"). It counts towards the Lookout's level like any visit.

## Micro-play rewards (Phase 10)

After each finished mission (not after the finale, not at the session's start) the hub opens with ~9 s of pure play:
`adventure/micro.js` (pure) picks one she can have and not one of the last two; `scenes/hub-micro.js` runs it.

| Type | What sparkles | Tap → |
|---|---|---|
| HONK | the cruiser (ring + pulse) | horn, bounce |
| SIREN | the cruiser | siren + flashing lights |
| BUBBLES | bubbles float up around the heroes | pop (blip + sparkle) |
| CHASE_DANCE | Chase (pulse) | spin, bounce, a little tune, a bark |
| PET_KITTEN (needs a rescued kitten) | the nearest kitten trots over to the cruiser | meow, hop, Chase is happy |
| TRAIN_WHISTLE (needs the train) | the island train | whistle, puff |

No speech, nothing to get wrong, nothing blocked: the hub's usual line and every place work meanwhile, and the
invitation fades by itself. The cruiser always honks when tapped. `window.__pup.dev.micro = 'BUBBLES'` forces one.

## Kitty Park V2 (Phase 11)

Six levels, each meeting a letter a different way (GAME.md `ask`), not just more blocks:

| Level | ask | The bubble | She hears | Skill |
|---|---|---|---|---|
| 1 | match | the letter | "Znajdź taką samą!" (no name) | letterVisual |
| 2 | name | the letter | "Kotek się schował! Znajdź Be!" | letterVisual |
| 3 | audio | 🐱 | "Kotek się schował! Znajdź Be!" | letterAudio |
| 4 | name + similar | the letter | lookalikes (B/P/R, E/F, O/C, M/W) among the blocks | letterVisual |
| 5 | word | its picture | "Be jak banan! Znajdź Be!" | letterAudio |
| 6 | sound | 👂 | "Która literka robi: mmmm?" (SOUNDS: letters you can hold) | letterSound |

- **Level gates** (`src/levels/gate.js`, GAME.md `needs`): level 6 opens only when the average letterAudio mastery over
  its letters is ≥ 0.6 — good runs alone are not enough. Any mission's level can have a gate.
- Older tables with `show` still parse (`letter` → name, `picture` → word). A gentler run after a rough one asks
  an easier way (audio/word → name, sound → word).

## Name Train V2 (Phase 12, polish pass)

Nothing is spelled from memory: the word is always there to look at. GAME.md `mode`:
`ghost` (faint letters on the wagons: match) · `highlight` (the word with the next letter lit) · `word` (the word
in the bubble, the next wagon glowing: which letter goes here?) · `missing` (the train arrives with gaps and the
whole word in the bubble: which letters are missing? any missing one is right) · `whose` (three trains with name
boards, "Który pociąg jest Zosi?": `WhoseTrain`; a miss makes the right train toot, never a "no").
`src/scenes/name.js` exports `NameMission` as a factory: the level's mode picks `LetterTrain` or `WhoseTrain`.
The choices that don't need three.js (which word: never twice in a row, her name about one run in three; which
gaps; extras that look like no letter of the word; whose names to ask, in what order) live in
`src/levels/train.js`. GAME.md's "Name Train words" table gives each word's syllables and whose form ("Kasi");
`parse.js` attaches them to each level row as `row.syllables[word]` and `row.whose[word]` and checks every word
has a row. At the end the train whistles once per syllable while the syllable's blocks hop ("Zo! Sia!"), then the
word, its picture (a heart and "Buziaczek dla Kasi!" for people), and the train drives off.
Long words get two rows of blocks; on a portrait screen the camera frames the train and the rows sit nearer, so
blocks stay over 70 px (`tools/playtest/name-layout.mjs` measures it; `name-finale.mjs` films the syllables).

## Drag and drop + Treat House V2 (Phase 13)

- `stage.draggable(obj, { height, onDrop(obj, point) → accepted?, onTap, onPick })` (`src/input/drag.js`): the engine
  starts a drag when a pointerdown lands on a draggable; it follows the finger across the plane y = height, is
  dropped on release (not accepted → floats back). A press that barely moves is a tap → `onTap`: the fallback for
  anyone who can't drag yet. Frames stay at full rate while dragging.
- Treat House "give": a pile of treats in front of the box (a few more than needed); she moves them to Chase one by
  one (drag, or tap one: it hops over), each onto its own spot of a ten-frame, counted aloud. GAME.md `slots`:
  ghost spots ○○○ early, none later (the clue shows them); `auto no`: she decides when to stop and taps Chase
  (too many → the extras go back to the pile, one by one).

## Number play V2 (Phase 14)

- **Cone Road**: dot patterns `line` (rows of five) or `dice` (1–6, recognised at a glance: `DICE` in textures.js, also
  in the bubble). New question `bubble: name`: "Który pachołek ma cztery kropki?" with dots-only signs (`sign: dots`),
  skill quantity. `count: no`: on success just "Cztery!" — the dots are counted aloud only at the early levels.
- **River** `bubble: missing`: the stones lie in order with one gap ("1 ? 3 4"); two stones wait on the bank (the
  missing number and one that isn't on the path). She drags the right one in (or taps it), then Zosia hops across by
  herself, counting — the crossing is the reward. Skill sequence.

## New missions (Phases 15–16)

Two new places behind the Lookout (where two houses stood); their roads curve straight out of the back of the
roundabout (`PLACES[kind].via`).

- **Pup Delivery** (`delivery`, the post office, letters side): first sounds, skill letterSound.
  `pictureSound`: parcels with pictures, "Co zaczyna się na Ka?" → tap the cat. `soundLetter`: letter mailboxes and
  one parcel with a picture, "Do której skrzynki pójdzie kot?" → drag the parcel into K (or tap the mailbox).
  Picture words are the game's `WORDS`. Sound-alikes (P/B, T/D, K/G, S/Z, W/F, M/N) are kept apart unless `similar`.
- **Pup Picnic** (`picnic`, numbers side): more / less / the same by looking, skill comparison (item = the mode, `#`
  with numerals). Two blankets of treats (`same`: compared with Chase's plate); later the blankets show numerals and
  the treats appear afterwards. No < > signs. The clue lines both groups up in rows side by side (one-to-one: the
  longer row has more). Chase trots over and eats the right ones.

## The Garage (polish pass)

A place in front of the roundabout, between the Name Train and Cone Road (`PLACES.garage`, the landmark is
`makeGarageLandmark` in `world/garage-props.js`). Shapes, repeating patterns and sorting: the first non-letter,
non-number place, so the session director gives it its own `DOMAIN` (`shapes`) and it may follow either kind.

- **Data first.** `src/levels/garage.js` is pure and decides each round: `shapePieces` (three pieces; at `turned`
  the square stands on a corner and the triangle is one of `ODD_TRIANGLES`), `patternRound` (the row, the gap, the
  answer, three choices: the row's two colours and one other), `sortRound` (two baskets and four blocks, each block
  carrying the rule it is sorted by, so the switch level is just blocks whose rule changes halfway; `basketFor`
  answers where a block goes). `easier` steps every mode down a rung for a gentler run. Tests: `tests/levels/garage.test.js`.
- **Jobs take turns** (`modes`): `shapes` (the cruiser's door, skill `shape`, item = the shape), `pattern` (the
  flag line, skill `pattern`, item AB / gap / ABB / AAB), `sort` (skill `sorting`, item = the colour or size, one
  question per block). Each answer is a drag with a tap fallback: tap a piece or a flag to try it, tap a basket to
  put the block in it.
- **Help.** The door's clue shows the shape in the bubble and lights its hole; with a hole for every shape a wrong
  piece can't be taken away (it is needed later), so the second wrong gives the clue instead. The flags' clue says
  the row aloud, flag by flag (the rhythm is the scaffold), with a beat of silence at the gap. The blocks' clue is
  the rule ("Czerwony do czerwonego!"). Wrong answers name what she picked ("Nie, to koło.", "Nie, ten koszyk jest
  mały.").
- **Shape outlines** live once in `OUTLINES` (`garage-props.js`): the 3D pieces, the holes (1.12× bigger) and the
  bubble's SVG pictures all draw from it. The bubble shape is slate grey, so the shape is the clue, not its colour.
- A finished flag line moves up over the garage door and stays for the visit; the mended door flies onto the cruiser.
- `tools/playtest/walk.mjs` finds the Garage's options by `userData.choice`; `tools/playtest/garage-probe.mjs`
  plays it by dragging and measures option sizes and what the bubble covers.

## Grown-ups' page (Phase 17)

`#parent`, or press and hold the badge shelf for 3 seconds (opens over the game; a child's tap does nothing).
- What she knows: per letter / number and skill — mastery, answers, first try, help, answer time, mix-ups.
- Sessions: how many, average length, recent ones (with "finale ✓" / "wound down early"), and **what changed lately**:
  each session saves its biggest mastery changes (`summary.changes`: from → to, worked out from the events).
- Developer tools (collapsed): mission levels − / +, "all missions to the top level", set a mastery value, "next trip"
  (lost kitten / balloons / Lookout alarm → finale, via `parent/next.js`), clear mastery, clear the island, reset
  everything. Anything that erases needs a 1.5 s press-and-hold (`holdToConfirm`).
- Wording avoids conclusions: "estimates from play, not a test", little-data rows are faded.

## Findings relevant to the roadmap

1. **Learning logic is spread across scenes.** Each of the 7 missions re-implements wrong counting, the 2-strike pulse hint and
   its feedback lines. Good candidate for the unified assist system (Phase 4).
2. **One stat per item mixes skills.** `L:B` is fed by Kitty Park level 1 (visual match), Kitty Park level 3 (audio only),
   Balloon Hill (visual scanning) and Name Train (sequencing). Phase 2 needs per-skill stats.
3. **No timing data.** No latency is measured anywhere.
4. **Motor errors are invisible or counted as knowledge errors.** A tap beside a balloon is ignored; a wrong balloon counts the
   same as not knowing the letter.
5. ~~The idle prompt repeats verbatim every 12 s, forever.~~ Replaced by the help ladder (Phase 4).
6. ~~Red "wrong" UI exists in one place~~ (elevator button flash): removed in Phase 4.
7. ~~Mission length is fixed at 5 rounds~~: per-mission `rounds` in GAME.md (Phase 5).
8. **River records no items**, so its numbers never influence selection.
9. **No tests.** Pure logic (parser, progress, item picking) has no automated coverage.

## Proposed extension points

- **`Mission` base** is the natural place to collect learning events: every scene already calls `item()`, `miss()`, `poke()`,
  `hint()` and resolves its round there. Adding `question / correct / wrong` there keeps scenes small.
- **`engine` tap handler** can report "tap hit nothing" to the current stage (`stage.onMissTap?.()`), the only place that knows.
- **`progress.js`** stays the persistence owner; later phases add optional fields next to `missions` and `items`
  (`skills`, `world`, `sessions`) behind a versioned migration.
- **`GAME.md` schema** (`parse.js` `SCHEMA`) is where new per-level options are added (modes, rounds, dot layouts…).

## Migration strategy

- Never rename or drop existing localStorage fields; add optional fields and fill defaults on load.
- Introduce an explicit `migrate(state)` with a schema version when the first new persisted field lands (Phase 2),
  covering: no state, v1 state, and badge-only state. Each step is a pure function with a test.
- Keep the legacy `items` stats running alongside mastery until the scheduler (Phase 3) replaces `pickTarget`,
  so selection behaviour never regresses during the transition.
