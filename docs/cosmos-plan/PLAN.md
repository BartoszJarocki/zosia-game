# Cosmos plan

The game gets smoother, its space games look like its space map, taps and waits stop getting in her way, and she learns more about the cosmos.
The rule for every PR is that she can see, touch or hear the difference, or that a measured cost goes down.
Eleven PRs, in this order. `gate`, `aa`, `mem`, `sky`, `taps`, `pace`, `orbit`, `portrait`, `ask`, `trip`, `rows`.
They need nine new voice clips, about 310 characters. Nothing here deploys. The parent deploys.
The review behind this plan is in the appendices. Its probes are in `docs/cosmos-plan/probes/`.

## How to read this

One box is one unit of work. Every box names the evidence that checks it. A nested box is a sub-step of the box above it. Check a box only when its evidence exists, a file, a log line, a screenshot, a test run, or a SHA. The body is a how-to. The appendices explain and record.

The program runs `playbooks/autopilot-stack.md` from the installed `poteto-mode` skill. The operator lands every PR. `sky`, `taps`, `pace`, `orbit`, `portrait`, `ask`, `trip`, `rows` also wait for the operator's review.

Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

## Program checklist

### Arm the program

- [ ] State the protocol and this plan to the operator, then stop. Start only on the operator's explicit go.
- [ ] Read these at program start and at every tick.
  - [ ] `git show origin/main:GAME.md` and `git show origin/main:docs/ARCHITECTURE.md`.
  - [ ] `~/.claude/skills/poteto-mode/playbooks/autopilot-stack.md`, `autopilot-full.md` and `opening-a-pr.md`. pstack is installed for the user, not in this repo.
  - [ ] `~/.claude/skills/swarm/SKILL.md`.
- [ ] On the go, arm the audit tick as `/loop 1h` with this prompt. "Re-read the playbook and docs/cosmos-plan/PLAN.md. Fix any drift. Replace a stuck lane now. Post a short status message only for a change no earlier one reported, such as a PR opened, a verdict, a blocker, or a decision only the operator can make. Log this tick in the decision trail either way."
- [ ] The operator approved the nine clips on 2026-12-21. Any other clip needs a new yes, because `npm run voices` spends ElevenLabs credits.
- [ ] On a hold, tell every owner to stop writing at once.

### Spawn owners

- [ ] Spawn one owner per PR, each in its own git worktree. Use `sonnet` for code and `opus` for `sky` and `orbit`, which need judgment on looks.
- [ ] Follow this order.
  - [ ] `gate` first.
  - [ ] `aa` and `mem` after `gate`, side by side.
  - [ ] `sky` after both. Then one line of `taps`, `pace`, `orbit`, `portrait`, `ask`, `trip` and `rows`, because they share scene files.
- [ ] Hold the file boundaries. After `gate`, only `aa` touches `src/fx/post.js`. Only `orbit`, `ask`, `trip` and `rows` touch `src/lang/pl.js` and `public/voice/`, one at a time.
- [ ] Hold the review gate for `sky`, `taps`, `pace`, `orbit`, `portrait`, `ask`, `trip`, `rows`.

### PR mechanics, for every PR

- [ ] Open the PR ready with `gh pr create --base <parent branch>`, per `opening-a-pr.md`.
- [ ] Before the push, run `npm test`, `npm run check` and `npm run build` at the same time. The repo has no CI, no lint and no typecheck, so these are the gate.
- [ ] Reread the diff for slop before each commit. Run `/no-comments` before review.
- [ ] Update `GAME.md` in the same PR when what she sees or hears changes.

### Verdict and merge, for every PR

- [ ] Run one full swarm at the code-ready head, with three workers. One runs the gates and the perf lane. Two share the ten live lanes and each audits the diff without trusting the PR body. A later small fix gets one verifier.
- [ ] Block on any finding the playbook calls blocking. Record a failure that trunk also has against trunk.
- [ ] Append the verified PR to the stack. The operator lands it. A restack that leaves the patch-id unchanged keeps its verdict.

### Boot recipe, for every live lane

Lanes run on this Mac, because a cloud machine has no comparable GPU. Run at most two browsers at once. Run perf lanes alone.

Her iPad is a first 12.9 inch iPad Pro, with an A9X chip and iPadOS 16.7 at most. Use 1366 by 1024 at pixel ratio 2, and 1024 by 1366 for portrait. Look at `medium` first, because the game starts there, then at `low`, because a slow iPad drops to it.

- [ ] `git fetch origin <head-branch> && git checkout <head SHA>` in the lane's own worktree, then `npm ci`.
- [ ] `npm run build && npx vite preview --port <4200 + lane> --strictPort`. Wait until the page answers. A probe that imports `/src/` needs `npx vite` in place of the preview.
- [ ] Play by touch through `tools/playtest/browser.mjs`. `window.__pup` and `?perf` are for reading state, not for answering.
- [ ] Save each screenshot under `swarm-<pr-id>/worker-<n>/` in the session scratchpad and return its full path.

## Make the play check run on this Mac (`gate`)

**Depends on.** None.

**Files.**

- [ ] Create `tools/playtest/browser.mjs`.
- [ ] Create `tools/playtest/frame-cost.mjs` from `docs/cosmos-plan/probes/timing.mjs`.
- [ ] Create `tools/playtest/textures.mjs` from `docs/cosmos-plan/probes/texsrc.mjs`.
- [ ] Edit the 36 files in `tools/playtest/` that name `/usr/bin/chromium`.
- [ ] Edit `tools/playtest/playcheck-rules.mjs` and `tests/playcheck-rules.test.js`.
- [ ] Edit `tools/playtest/sheet.sh`.
- [ ] Edit `src/fx/post.js` and the grown-ups' page.

**Build.**

- [ ] Export `launch()` from `browser.mjs`. It takes the browser from `CHROME`, else the platform default, and picks the matching `--use-angle` flag.
- [ ] Move all 36 callers to `launch()` with a codemod in `tools/codemods/`.
- [ ] Draw contact sheets without `montage`, which this Mac does not have.
- [ ] Add two reported rules to `playcheck-rules.mjs`, time until she can answer the first question on a repeat visit and time watched at the ending. They report only, until `pace` turns them into failures.
- [ ] Fix the Garage false positive in the existing rules.
- [ ] Show the quality tier, the frame rate of the last busy 3 s and the screen size on the grown-ups' page, so the parent can read them on the real iPad.
- [ ] Record a fresh `playcheck-baseline.tsv`.

**You see.**

- [ ] `npm run playcheck -- --missions mercury --levels 3` prints a verdict table on this Mac.
- [ ] The grown-ups' page names the quality tier and the frame rate.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] `tests/playcheck-rules.test.js` gains a case for each new rule and for the Garage false positive. Run `node --test tests/playcheck-rules.test.js`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `sonnet` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Run the Mercury level 3 play check at trunk and head. Trunk cannot start a browser here, so record that and gate the head. Save `mercury.png`. Pass when the head prints a table and exits 0.
- [ ] Lane 2. Play letters level 4. Save `letters.png`. Pass when it celebrates with 0 page errors.
- [ ] Lane 3. Play counting level 4. Save `counting.png`. Pass when it celebrates with 0 page errors.
- [ ] Lane 4. Play the Lookout level 3. Save `lookout.png`. Pass when the ending time is in the table.
- [ ] Lane 5. Play the Name Train level 4. Save `name.png`. Pass when the ending time is in the table.
- [ ] Lane 6. Play the Garage level 2. Save `garage.png`. Pass when no rule fails.
- [ ] Lane 7. Run `probes.mjs lamp`. Save `lamp.png`. Pass when the game counts every tap.
- [ ] Lane 8. Run `tour.mjs`. Save `tour.png`. Pass when it visits every space stop.
- [ ] Lane 9. Run `map-bloom.mjs`. Save `bloom.png`. Pass when every assertion holds.
- [ ] Lane 10. Run one mission with `CHROME` set to a wrong path. Save `wrong-path.png`. Pass when the error names the path and `CHROME`.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Median and range printed by `frame-cost.mjs` for one unchanged build.
- [ ] Probe. `node tools/playtest/frame-cost.mjs cones jupiter`, trunk build against the same build, interleaved, 7 runs per side.
- [ ] Baseline. Record the trunk Cone Road number first. This review measured 8.24 ms.
- [ ] Rule. The two sides are the same code, so a median gap over 5% fails the probe.

**Review gate.** None. `gate` is not review-gated.

**Merge.**

- [ ] Root's clean verdict at the exact head SHA.
- [ ] Every review comment answered or fixed.
- [ ] Rebased onto its parent after the verdict, patch-id unchanged.
- [ ] The root appends it to the stack. The operator lands it bottom-up.

## Draw sharper for less on her iPad (`aa`)

**Depends on.** `gate`.

**Files.**

- [ ] Edit `src/fx/post.js` and `src/fx/quality.js`.
- [ ] Edit `tests/fx/post.test.js` and the quality tests.
- [ ] Edit `GAME.md` where it names the tiers.

**Build.**

- [ ] In `Post.build`, set `samples: 0` on the composer target and give the scene pass its own 4-sample target.
- [ ] Resolve that target into the composer once, before bloom.
- [ ] Dispose it wherever `build` and `resize` replace the composer.
- [ ] Leave `antialias: true` in `src/engine.js`. The tiers without effects draw straight to the canvas and need it.
- [ ] Add a tier `sharp` between `medium` and `low` in `QUALITY`. It has no effect passes and a pixel ratio of up to 2. A device too slow for `medium` then loses the glow and the blur before it loses the sharp picture. Today `low` draws a quarter of the iPad's pixels.
- [ ] A device already stored as `low` or `low-locked` climbs to `sharp` through the normal rule for fast frames.
- [ ] Within one day no stored value comes back, so the changes end after six at most. On a new day a device may try one step up again, because Low Power Mode or a hot iPad looks like a slow one.

**You see.**

- [ ] Block and planet edges look the same as today at `medium` and `high`. `frame-cost.mjs` prints a lower number.
- [ ] At `sharp`, letters and planet edges are as crisp as at `high`, with no glow.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] `tests/fx/post.test.js` gains two cases. Only the scene target has samples, and a rebuild frees it. Run `node --test tests/fx/post.test.js`.
- [ ] The quality tests cover slow frames from `medium` to `sharp` to `low`, fast frames back up, a locked device, and an old stored `low`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `sonnet` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Draw one frozen Cone Road frame at trunk and head. Save `cones-diff.png`. Pass when under 0.05% of pixels differ by more than 16 levels.
- [ ] Lane 2. Draw one frozen island frame at both. Save `island-diff.png`. Pass when the same limit holds.
- [ ] Lane 3. Draw one frozen Kosmos map frame at both. Save `space-diff.png`. Pass when the same limit holds.
- [ ] Lane 4. Open Jupiter at `?q=high`. Save `jupiter.png`. Pass when planet edges show no stair steps.
- [ ] Lane 5. Open Kitty Park at `?q=medium`. Save `letters-medium.png`. Pass when letter edges show no stair steps.
- [ ] Lane 6. Open Kitty Park at `?q=sharp` and `?q=low`. Save `sharp-low.png`. Pass when both draw with no composer, and `sharp` is visibly crisper.
- [ ] Lane 7. Rotate from landscape to portrait and back. Save `rotate.png`. Pass when the picture fills the screen both times.
- [ ] Lane 8. Force the tier high, medium, sharp, low, medium. Save `tiers.png`. Pass when it draws at each tier with 0 page errors, and the grown-ups' page names each one.
- [ ] Lane 9. Run `map-bloom.mjs`. Save `bloom.png`. Pass when every assertion holds.
- [ ] Lane 10. Finish a mission and watch the fireworks. Save `fireworks.png`. Pass when stars and sparkles still glow.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Median frame time in ms at `high`, Cone Road and Jupiter, drawn at the head and on trunk.
- [ ] Probe. `node tools/playtest/frame-cost.mjs cones jupiter`, trunk and head interleaved, 7 runs per side, with no other browser open.
- [ ] Baseline. Record trunk first. This review measured 9.31 ms today and 5.36 ms for the prototype on Cone Road.
- [ ] Rule. Head above 70% of trunk on Cone Road at `high` or `medium` fails. `sharp` above 60% of the head's own `medium` in GPU time, by timer query, on Cone Road, the island or Jupiter also fails. Total frame time hides the step, because the processor and the GPU work side by side.

**Review gate.** None. `aa` is not review-gated.

**Merge.**

- [ ] Root's clean verdict at the exact head SHA.
- [ ] Every review comment answered or fixed.
- [ ] Rebased onto its parent after the verdict, patch-id unchanged.
- [ ] The root appends it to the stack. The operator lands it bottom-up.

## Free textures and voice clips when she leaves a place (`mem`)

**Depends on.** `gate`.

**Files.**

- [ ] Edit `src/fx/optimize.js`, `src/engine.js`, `src/textures.js` and `src/audio.js`.
- [ ] Edit `tests/scene-disposal.test.js` and `tests/glyph-texture.test.js`.

**Build.**

- [ ] In `disposeScene`, dispose every texture the scene's materials hold, except render target textures and those marked with `keep()`. `keep()` is for what is made once and the island draws again, so a return uploads no more than trunk does.
- [ ] In `disposeScene`, dispose every light too. That frees its shadow map, which is 2 of the textures each scene leaves behind today.
- [ ] When `setStage` drops a stage, empty the `glyphTexture` cache of every face that nobody kept. It keeps one 512 px canvas per glyph and colour today.
- [ ] Cap `buffers` in `audio.js` at the 40 most recently used clips. Never drop the clip that is playing.

**You see.**

- [ ] `textures.mjs` prints the same texture count after the 2nd and the 8th visit.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] `tests/scene-disposal.test.js` covers a water texture, a shared cached texture used again, a render target, and a light's shadow map. Run `node --test tests/scene-disposal.test.js tests/glyph-texture.test.js`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `sonnet` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Visit Kitty Park 8 times from the island at trunk and head. Save `letters-loop.png`. Pass when trunk grows and the head grows by 2 or fewer.
- [ ] Lane 2. Visit the Name Train 8 times. Save `name-loop.png`. Pass when growth is 2 or fewer.
- [ ] Lane 3. Visit the Lookout 8 times. Save `lookout-loop.png`. Pass when growth is 2 or fewer.
- [ ] Lane 4. Fly to the Kosmos map and home 8 times. Save `space-loop.png`. Pass when growth is 2 or fewer and every planet still has its skin.
- [ ] Lane 5. Sail to the sea map and home 8 times. Save `sea-loop.png`. Pass when growth is 2 or fewer.
- [ ] Lane 6. Return to the island 3 times. Save `island-again.png`. Pass when the water, picnic cloth and paw are drawn.
- [ ] Lane 7. Play Jupiter, Pluto and Saturn in a row. Save `portraits.png`. Pass when Chase shows in his round window each time.
- [ ] Lane 8. Hear 60 different lines, then the first again. Save `voices.png`. Pass when it plays from its recording.
- [ ] Lane 9. Tap the speaker 10 times fast. Save `speaker.png`. Pass when the line plays to its end.
- [ ] Lane 10. Hide and show the page mid-line. Save `hidden.png`. Pass when speech returns with 0 page errors.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Live texture count after 2 and after 8 visits.
- [ ] Probe. `node tools/playtest/textures.mjs space letters name lookout` at trunk and at the head.
- [ ] Baseline. Record trunk first. This review measured growth of 30, 57, 69 and 42 over 6 visits.
- [ ] Rule. Growth above 2 in any place fails. A return to the island that is 100 ms slower than trunk also fails. So do more than 2 extra returns in 24 with a frame over 40 ms, and a voice line that starts over 20 ms later than on trunk once the service worker serves the page.

**Review gate.** None. `mem` is not review-gated.

**Merge.**

- [ ] Root's clean verdict at the exact head SHA.
- [ ] Every review comment answered or fixed.
- [ ] Rebased onto its parent after the verdict, patch-id unchanged.
- [ ] The root appends it to the stack. The operator lands it bottom-up.

## Give the space games the look of the Kosmos map (`sky`)

**Depends on.** `aa` and `mem`.

**Files.**

- [ ] Edit `src/world/space-art.js`.
- [ ] Edit `mercury.js`, `venus.js`, `moon.js`, `mars.js`, `jupiter.js`, `saturn.js`, `pluto.js`, `blackhole.js`, `comet.js`, `stars.js` and `telescope.js` in `src/scenes/`.
- [ ] Create `tests/space-look.test.js`.

**Build.**

- [ ] Export `spaceSky(scene)` from `space-art.js`. It sets the `starField()` picture as the background, painted once and shared.
- [ ] Replace the flat purple background in the ten missions that are in open space or on an airless ground.
- [ ] Give Mars a dusty tan daytime sky. Check the colour on a NASA page and cite it in the PR.
- [ ] Use `surface(kind)` for Jupiter, Venus, Saturn, Pluto and the Earth seen from the Moon.
- [ ] Paint Mercury's ground with round craters in place of the stretched grey marks.
- [ ] Put a Sun glow at the left edge of Comet Catch, so every tail points away from the Sun.
- [ ] Keep answers, tiles and the speech bubble as they are.

**You see.**

- [ ] A planet looks the same on the map and inside its game.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] `tests/space-look.test.js` checks that no space mission sets a flat purple background and that each planet uses its `surface`. Run `node --test tests/space-look.test.js`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `sonnet` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Play Jupiter level 2 at trunk and head. Save `jupiter.png`. Pass when the red spot shows and both sides celebrate.
- [ ] Lane 2. Play Mercury level 3. Save `mercury.png`. Pass when the asked craters stand out from the painted ones.
- [ ] Lane 3. Play Venus level 3. Save `venus.png`. Pass when the shape reads against its window.
- [ ] Lane 4. Play Moon Jumps level 3. Save `moon.png`. Pass when footprints show, and Earth has continents.
- [ ] Lane 5. Play the Mars Rover level 3. Save `mars.png`. Pass when rock numerals read against the ground.
- [ ] Lane 6. Play Saturn level 2. Save `saturn.png`. Pass when both ring gaps show against the dark sky.
- [ ] Lane 7. Play Pluto level 2. Save `pluto.png`. Pass when every shape reads against the ground.
- [ ] Lane 8. Play the Black Hole level 3. Save `blackhole.png`. Pass when pebbles and tiles read, and nothing looks scary.
- [ ] Lane 9. Play Comet Catch level 2. Save `comet.png`. Pass when letters read, and tails point away from the Sun.
- [ ] Lane 10. Play Star Pictures level 3 and the Telescope level 2. Save `stars-telescope.png`. Pass when unlit stars and both choices show.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Median frame time in ms at `high`, Cone Road and Jupiter, drawn at the head and on trunk. Also the number of draw calls.
- [ ] Probe. `node tools/playtest/frame-cost.mjs cones jupiter`, trunk and head interleaved, 7 runs per side, with no other browser open.
- [ ] Baseline. Record trunk first. This review counted 47 draw calls on Jupiter today and 48 in the prototype.
- [ ] Rule. A head frame over 105% of trunk, or more than 5 extra draw calls in any space game, fails.

**Review gate.** The operator reviews before merge.

- [ ] Copy the jupiter, mercury, blackhole and comet screenshots into `docs/cosmos-plan/review/`, named `sky-review-<slug>.png`.
- [ ] Record a 30 to 60 second video with sound. Save it as `sky-review.mp4` outside git.
- [ ] Post both in chat. Stop at merge-ready and wait for the operator.

**Merge.**

- [ ] Root's clean verdict at the exact head SHA.
- [ ] Every review comment answered or fixed.
- [ ] Rebased onto its parent after the verdict, patch-id unchanged.
- [ ] The root appends it to the stack. The operator lands it bottom-up.

## Make every tap do what she meant (`taps`)

**Depends on.** None. `sky` was listed because both edit space scenes, but no file below is one of them.

**Files.**

- [ ] Edit `src/style.css`, `src/ui.js`, `src/input/drag.js`, `src/scenes/mission.js` and `src/scenes/cones.js`.
- [ ] Edit `tests/input/drag.test.js` and `tests/endings.test.js`.
  The early tap is tested in `tests/ui-celebration.test.js` instead, because `endings.test.js` replaces `ui.js`.

**Build.**

- [ ] Give the speaker in a see-through speech bubble a touch area of at least 88 px. It is 40 px today.
- [ ] In `ui.celebrate`, ignore the two buttons for the first 1.5 s, so a leftover tap does not skip her reward.
- [ ] In `startDrag`, when another finger already holds something, run the second thing's tap action.
- [ ] In `Mission.wrong`, do not start the spoken "no" again within 1.5 s while she hears the same one. The sound and the head shake still answer each tap.
- [ ] Reproduce the Cone Road tap that hits the bubble while cones drop in. Fix it, or record that it did not reproduce.
  Did not reproduce at 1366 by 1024 or 1024 by 1366, so `cones.js` is unchanged. The landing sign's centre is behind the bubble for about 0.27 s at 1366 by 1024 and for about 0.07 s at 1024 by 1366, where she cannot see it. All 12 taps on the landing sign were answered.

**You see.**

- [ ] A resting thumb no longer blocks the other hand.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] `tests/input/drag.test.js` covers a second finger. `tests/endings.test.js` covers an early tap. Run `node --test tests/input/drag.test.js tests/endings.test.js`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `sonnet` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Hold one treat and tap another in the Treat House, at trunk and head. Save `two-fingers.png`. Pass when trunk ignores the tap and the head serves the treat.
- [ ] Lane 2. Tap 40 px from the speaker's centre on Mercury. Save `speaker.png`. Pass when the question repeats.
- [ ] Lane 3. Tap choices next to the speaker on Moon, Stars, Reef and Port. Save `neighbours.png`. Pass when each tap reaches the choice.
- [ ] Lane 4. Tap where a celebration button appears, at once. Save `early-tap.png`. Pass when the celebration stays.
- [ ] Lane 5. Tap the same button after 2 s. Save `late-tap.png`. Pass when it works.
- [ ] Lane 6. Mash the Lookout with the `mash` plan at trunk and head. Save `mash.png`. Pass when no line is cut by a bubble tap, no "no" is cut by a clue, and the share of cut clips is lower than on trunk.
  The rule is not a fixed share, because a "no" must be able to interrupt whatever is being said.
- [ ] Lane 7. Give two wrong answers 3 s apart. Save `two-wrongs.png`. Pass when both hear the spoken "no".
- [ ] Lane 8. Tap the middle cone as it lands. Save `cone.png`. Pass when the cone answers.
- [ ] Lane 9. Drag a Garage block with a palm resting on the grass. Save `palm.png`. Pass when the block drops in its hole.
- [ ] Lane 10. Repeat the speaker and drag cases in portrait. Save `portrait.png`. Pass when both work.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Time from a tap to its first sound or movement, in ms.
- [ ] Probe. `node tools/playtest/early-tap.mjs` at trunk and head, interleaved, 5 runs per side.
- [ ] Baseline. Record the trunk median first.
- [ ] Rule. A head median more than 16 ms over trunk fails.

**Review gate.** The operator reviews before merge.

- [ ] Copy the two-fingers, speaker and early-tap screenshots into `docs/cosmos-plan/review/`, named `taps-review-<slug>.png`.
- [ ] Record a 30 to 60 second video with sound. Save it as `taps-review.mp4` outside git.
- [ ] Post both in chat. Stop at merge-ready and wait for the operator.

**Merge.**

- [ ] Root's clean verdict at the exact head SHA.
- [ ] Every review comment answered or fixed.
- [ ] Rebased onto its parent after the verdict, patch-id unchanged.
- [ ] The root appends it to the stack. The operator lands it bottom-up.

## Let her play sooner and tap through the long parts (`pace`)

**Depends on.** `taps`.

**Files.**

- [ ] Edit `src/scenes/mission.js` and `src/session/session.js`.
- [ ] Edit the scenes with an opening in `r === 0`, starting with `mercury.js`, `moon.js`, `saturn.js`, `jupiter.js`, `pluto.js` and `lighthouse.js`.
- [ ] Edit `lookout.js`, `name.js`, `saturn.js` and `comet.js` in `src/scenes/`.
- [ ] Create `tests/openings.test.js`.

**Build.**

- [ ] Add `opening(full, short)` to `Mission`. The full opening plays once per mission per session. A repeat goes to the question.
- [ ] Move each `r === 0` opening onto it. Reuse recorded lines only.
- [ ] In Saturn and Comet, bring the next thing while the praise plays, through `this.talk`.
- [ ] Keep the length of the Lookout finale, as the parent decided in November. Let her tap the floors and the slide while it runs.
- [ ] Let her tap the wagons while the Name Train leaves.
- [ ] Turn the two rules from `gate` into failures.

**You see.**

- [ ] On the second visit to Mercury she can tap an answer within 6 s. Today it takes 12 s.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] `tests/openings.test.js` covers a first visit, a repeat and a new session. Run `node --test tests/openings.test.js`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `sonnet` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Visit Mercury twice at trunk and head. Save `mercury.png`. Pass when at the head she can answer within 6 s on the second visit.
- [ ] Lane 2. Visit Moon and Jupiter twice. Save `moon-jupiter.png`. Pass when on each repeat she can answer within 6 s.
- [ ] Lane 3. Visit Pluto twice. Save `pluto.png`. Pass when on the repeat she can answer within 6 s.
- [ ] Lane 4. Visit the Lighthouse twice. Save `lighthouse.png`. Pass when on the repeat she can answer within 6 s.
- [ ] Lane 5. Place two Saturn pieces fast. Save `saturn.png`. Pass when the next piece comes within 1.5 s and the praise is heard.
- [ ] Lane 6. Catch every comet of one letter. Save `comet.png`. Pass when the next letter comes within 1.5 s.
- [ ] Lane 7. Tap floors and the slide in the Lookout finale. Save `finale.png`. Pass when every tap sounds and moves something.
- [ ] Lane 8. Tap the wagons as the train leaves. Save `train.png`. Pass when every tap sounds, and the word is still said whole.
- [ ] Lane 9. Leave the finale with the home button. Save `leave.png`. Pass when nothing more is said on the island.
- [ ] Lane 10. Start a new session after 15 minutes away. Save `new-session.png`. Pass when the full opening plays again.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Seconds from a repeat visit to an answerable question.
- [ ] Probe. `npm run playcheck` rule 4 for Mercury, Moon, Saturn, Jupiter, Pluto and the Lighthouse, at trunk and head.
- [ ] Baseline. Record trunk first. The baseline from `gate` reads 12.0 s on Mercury, 7.9 on the Moon, 6.3 on Saturn, 6.7 on Jupiter, 9.1 on Pluto and 10.7 at the Lighthouse.
- [ ] Rule. Any of the six over 6 s, or over 60% of trunk, fails. Take the median of 3 runs, because some games draw a random question. Opening the question earlier while she still cannot answer does not count.

**Review gate.** The operator reviews before merge.

- [ ] Copy the mercury, finale and train screenshots into `docs/cosmos-plan/review/`, named `pace-review-<slug>.png`.
- [ ] Record a 30 to 60 second video with sound. Save it as `pace-review.mp4` outside git.
- [ ] Post both in chat. Stop at merge-ready and wait for the operator.

**Merge.**

- [ ] Root's clean verdict at the exact head SHA.
- [ ] Every review comment answered or fixed.
- [ ] Rebased onto its parent after the verdict, patch-id unchanged.
- [ ] The root appends it to the stack. The operator lands it bottom-up.

## Show every space fact while Chase says it (`orbit`)

**Depends on.** `sky`, which put the colours and craters of Mercury and the Moon in one place in `src/world/space-art.js`: the new crater is painted by that code. The planets themselves are the map's own. It shares no scene with `pace`.

**Files.**

- [ ] Edit `src/scenes/space.js`, `src/scenes/area-map.js`, `src/ui.js` and `src/lang/pl.js`.
- [ ] Create `src/world/space-facts.js` and `tests/space-facts.test.js`.
- [ ] Add one clip to `public/voice/`.

**Build.**

- [ ] Name the data first. `FACT_SHOWS[kind][factIndex]` is a builder that returns a group with `move(t)`, or is empty.
- [ ] Move today's Mars, Earth, Saturn and Neptune details into it. Replace the `factIndex === 2` test in `react` with a lookup.
- [ ] Call it for the arrival fact too, from `visit` in `area-map.js`.
- [ ] Show eight small planets circling the Sun, the inner ones faster.
- [ ] Turn the Earth all the way round, slowly. It only rocks today.
- [ ] Show a rock making a crater on Mercury, sunlight on one side of the Moon, the Moon in a day sky, Earth beside Jupiter at 1 to 11, a house beside Saturn's ice, and a comet whose tail grows near the Sun.
- [ ] When she taps the Sun in the row of planets, light the dots in order with "Merkury, Wenus, Ziemia, Mars, Jowisz, Saturn, Uran, Neptun!"

**You see.**

- [ ] On the Sun's fact about eight planets, eight planets circle it.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] `tests/space-facts.test.js` checks the table against `SPACE_FACTS`, counts eight planets, and checks that inner ones move faster and that the Jupiter to Earth ratio is 11. Run `node --test tests/space-facts.test.js`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `sonnet` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Hear all three Sun facts at trunk and head. Save `sun.png`. Pass when planets circle only at the head and only on their fact.
- [ ] Lane 2. Watch Earth for one full turn. Save `earth.png`. Pass when the same coast comes back.
- [ ] Lane 3. Hear every Moon fact. Save `moon.png`. Pass when the day sky shows only on its fact.
- [ ] Lane 4. Hear every Jupiter fact. Save `jupiter.png`. Pass when Earth beside it is one eleventh as wide.
- [ ] Lane 5. Hear every Saturn fact. Save `saturn.png`. Pass when the house and the ice are about the same size.
- [ ] Lane 6. Hear every comet fact. Save `comet.png`. Pass when the tail grows and points away from the Sun.
- [ ] Lane 7. Hear every Mercury fact. Save `mercury.png`. Pass when one rock leaves one crater.
- [ ] Lane 8. Tap the Sun in the row of planets. Save `chant.png`. Pass when eight dots light in order with the voice.
- [ ] Lane 9. Go from the Sun to Neptune with the arrow, tapping fast. Save `fast.png`. Pass when no picture is left over from an earlier fact.
- [ ] Lane 10. Repeat Sun and Jupiter in portrait. Save `portrait.png`. Pass when nothing leaves the screen.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Median frame time in ms on the Sun's second fact, and draw calls on the map.
- [ ] Probe. `node tools/playtest/frame-cost.mjs space` at trunk and head, interleaved, 7 runs per side.
- [ ] Baseline. Record trunk first. This review measured 2.77 ms and 64 draw calls on the map.
- [ ] Rule. More than 100 draw calls on any stop, or a map frame over 105% of trunk, fails.

**Review gate.** The operator reviews before merge.

- [ ] Copy the sun, earth, jupiter and chant screenshots into `docs/cosmos-plan/review/`, named `orbit-review-<slug>.png`.
- [ ] Record a 30 to 60 second video with sound. Save it as `orbit-review.mp4` outside git.
- [ ] Post both in chat. Stop at merge-ready and wait for the operator.

**Merge.**

- [ ] Root's clean verdict at the exact head SHA.
- [ ] Every review comment answered or fixed.
- [ ] Rebased onto its parent after the verdict, patch-id unchanged.
- [ ] The root appends it to the stack. The operator lands it bottom-up.

## Fill the screen with the Kosmos map in portrait (`portrait`)

**Depends on.** `orbit`, because both edit `space.js`.

**Files.**

- [ ] Edit `src/scenes/space.js`.
- [ ] Edit the tests that call `mapView` and `checkLayout`.

**Build.**

- [ ] Name the data first. `LAYOUT` becomes one table per shape of screen, and `layoutFor(width, height)` picks it.
- [ ] Lay the 14 stops out in portrait as a tall winding road, in the same order.
- [ ] Rebuild the map when she turns the iPad, and keep the rocket at the stop where it was.
- [ ] Leave the landscape table unchanged.

**You see.**

- [ ] In portrait the road winds from the bottom of the screen to the top.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] The layout tests run on both tables. No stop overlaps another, every stop is on screen, and each is at least 70 px at 1024 by 1366. Run `npm test`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `sonnet` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Open the map in portrait at trunk and head. Save `map.png`. Pass when stops fill at least 75% of the height at the head.
- [ ] Lane 2. Open the map in landscape at both. Save `landscape.png`. Pass when the picture matches trunk.
- [ ] Lane 3. Tap every stop in portrait. Save `every-stop.png`. Pass when each tap opens its own stop.
- [ ] Lane 4. Fly from the Sun to Neptune with the arrow. Save `arrow.png`. Pass when the rocket never leaves the screen.
- [ ] Lane 5. Turn the iPad on the map. Save `turn.png`. Pass when the map redraws and the rocket stays at its stop.
- [ ] Lane 6. Turn the iPad during a flight. Save `turn-flight.png`. Pass when the flight ends at the right stop.
- [ ] Lane 7. Turn the iPad while Chase says a fact. Save `turn-fact.png`. Pass when the fact is said to its end.
- [ ] Lane 8. Open a game from the portrait map and come back. Save `back.png`. Pass when the map returns in portrait.
- [ ] Lane 9. Follow the invite home in portrait. Save `home.png`. Pass when the rocket lands on the island.
- [ ] Lane 10. Open the map at 820 by 1180. Save `small.png`. Pass when every stop is at least 70 px.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Median frame time in ms at `high`, the map in portrait, drawn at the head and on trunk.
- [ ] Probe. `node tools/playtest/frame-cost.mjs space` at 1024 by 1366, trunk and head interleaved, 7 runs per side.
- [ ] Baseline. Record trunk first.
- [ ] Rule. A head frame over 105% of trunk, or more than 100 draw calls, fails.

**Review gate.** The operator reviews before merge.

- [ ] Copy the map, turn and every-stop screenshots into `docs/cosmos-plan/review/`, named `portrait-review-<slug>.png`.
- [ ] Record a 30 to 60 second video with sound. Save it as `portrait-review.mp4` outside git.
- [ ] Post both in chat. Stop at merge-ready and wait for the operator.

**Merge.**

- [ ] Root's clean verdict at the exact head SHA.
- [ ] Every review comment answered or fixed.
- [ ] Rebased onto its parent after the verdict, patch-id unchanged.
- [ ] The root appends it to the stack. The operator lands it bottom-up.

## Ask her about the places she has just seen (`ask`)

**Depends on.** `portrait`.

**Files.**

- [ ] Edit `src/levels/telescope.js`, `src/scenes/telescope.js`, `src/lang/pl.js` and `GAME.md`.
- [ ] Edit `tests/levels/telescope.test.js`.
- [ ] Add four clips to `public/voice/`.

**Build.**

- [ ] Add four questions to `TELESCOPE_FEATURES`. They are "Która planeta jest najgorętsza?", "Która planeta leży na boku?", "Która planeta jest najdalej od Słońca?" and "Co krąży wokół Ziemi?"
- [ ] From level 2, make the last round ask about a place she visited this session, from `session.visited`. With no visit, ask as today.
- [ ] Extend `EXCLUDE` so the Sun is never beside the hottest planet, Pluto never beside the farthest, and Saturn never beside the tilted one.
- [ ] After a right answer, say one recorded fact about that place. Use the comet's second fact, because its first needs the Sun in view.
- [ ] After a wrong tap, name what she tapped ("To jest Mars."), then ask again.
- [ ] Keep skill `space` and the place as the item, so the grown-ups' page needs no change.

**You see.**

- [ ] She visits Uranus, opens the telescope, and the last question is about the planet on its side.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] `tests/levels/telescope.test.js` covers a visited place, no visits, every exclusion and the spoken fact. Run `node --test tests/levels/telescope.test.js`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `sonnet` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Visit Uranus, then play the Telescope level 2 at trunk and head. Save `uranus.png`. Pass when only the head asks about Uranus.
- [ ] Lane 2. Play with no visits. Save `no-visits.png`. Pass when the rounds match trunk.
- [ ] Lane 3. Visit Venus, then play. Save `venus.png`. Pass when the Sun is not a choice.
- [ ] Lane 4. Visit Neptune, then play. Save `neptune.png`. Pass when Pluto is not a choice.
- [ ] Lane 5. Visit the Moon, then play. Save `moon.png`. Pass when the question is about what circles Earth.
- [ ] Lane 6. Tap a wrong place. Save `wrong.png`. Pass when its name is said and the answer is not shown.
- [ ] Lane 7. Answer right on the comet. Save `comet.png`. Pass when the second comet fact is said.
- [ ] Lane 8. Tap three wrong places. Save `ladder.png`. Pass when help comes in the usual order.
- [ ] Lane 9. Play levels 4 and 6. Save `feature-order.png`. Pass when both still work.
- [ ] Lane 10. Open the grown-ups' page after a run. Save `parent.png`. Pass when Uranus is listed under Space.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Seconds from a right answer to the next question, and frame time in ms on the Telescope.
- [ ] Probe. `node tools/playtest/kid.mjs telescope 2 fast` and `node tools/playtest/frame-cost.mjs telescope`, trunk and head interleaved, 5 runs per side.
- [ ] Baseline. Record both trunk medians first.
- [ ] Rule. She can tap the next answer no later than on trunk plus 0.5 s. A frame over 105% of trunk also fails.

**Review gate.** The operator reviews before merge.

- [ ] Copy the uranus and wrong screenshots into `docs/cosmos-plan/review/`, named `ask-review-<slug>.png`.
- [ ] Record a 30 to 60 second video with sound. Save it as `ask-review.mp4` outside git.
- [ ] Post both in chat. Stop at merge-ready and wait for the operator.

**Merge.**

- [ ] Root's clean verdict at the exact head SHA.
- [ ] Every review comment answered or fixed.
- [ ] Rebased onto its parent after the verdict, patch-id unchanged.
- [ ] The root appends it to the stack. The operator lands it bottom-up.

## Invite her to space from the island (`trip`)

**Depends on.** `ask`.

**Files.**

- [ ] Edit `src/session/director.js`, `src/scenes/hub.js`, `src/scenes/space.js` and `src/lang/pl.js`.
- [ ] Edit `tests/session/director.test.js` and `tests/island-space.test.js`.
- [ ] Add two clips to `public/voice/`.

**Build.**

- [ ] Make the second suggestion of a session a trip. It is the rocket, or the harbour when her last session went to space.
- [ ] Use the recorded "Może do rakiety?" and the same bouncing paw. Lock nothing.
- [ ] Let her tap each helmet on, and tap each countdown numeral to hear it. If she waits, both happen on their own as today.
- [ ] After the helmets, say "W kosmosie nie ma powietrza, dlatego mamy kaski!"
- [ ] When Earth appears, say "Ziemia jest okrągła jak piłka."

**You see.**

- [ ] After one island mission the paw bounces by the rocket.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] `tests/session/director.test.js` covers the second slot, the switch to the harbour, a tired child and the finale. Run `node --test tests/session/director.test.js tests/island-space.test.js`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `sonnet` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Finish one island mission at trunk and head. Save `invite.png`. Pass when only the head points at the rocket.
- [ ] Lane 2. Ignore the rocket and tap Cone Road. Save `ignore.png`. Pass when Cone Road starts.
- [ ] Lane 3. Play a session after a space session. Save `harbour.png`. Pass when the paw is by the harbour.
- [ ] Lane 4. Take the first trip and tap both helmets. Save `helmets.png`. Pass when each goes on under her tap.
- [ ] Lane 5. Take the first trip and tap nothing. Save `hands-off.png`. Pass when START appears no later than on trunk plus 3 s.
- [ ] Lane 6. Tap every countdown numeral. Save `countdown.png`. Pass when each number is said once.
- [ ] Lane 7. Take a second trip in the session. Save `second-trip.png`. Pass when it is as short as on trunk.
- [ ] Lane 8. Finish a space game, then follow the invite home. Save `finale.png`. Pass when the Lookout finale starts.
- [ ] Lane 9. Force a tired session. Save `tired.png`. Pass when no trip is suggested.
- [ ] Lane 10. Open a save from before this PR. Save `old-save.png`. Pass when the island is intact with 0 page errors.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Seconds from the rocket tap to START on a first trip, and island frame time in ms.
- [ ] Probe. `node docs/cosmos-plan/probes/trips.mjs` and `node tools/playtest/frame-cost.mjs island`, trunk and head interleaved, 5 runs per side.
- [ ] Baseline. Record trunk first. This review measured 14 s to START and 6.22 ms on the island.
- [ ] Rule. START later than trunk plus 3 s with no taps, or an island frame over 105% of trunk, fails.

**Review gate.** The operator reviews before merge.

- [ ] Copy the invite, helmets and countdown screenshots into `docs/cosmos-plan/review/`, named `trip-review-<slug>.png`.
- [ ] Record a 30 to 60 second video with sound. Save it as `trip-review.mp4` outside git.
- [ ] Post both in chat. Stop at merge-ready and wait for the operator.

**Merge.**

- [ ] Root's clean verdict at the exact head SHA.
- [ ] Every review comment answered or fixed.
- [ ] Rebased onto its parent after the verdict, patch-id unchanged.
- [ ] The root appends it to the stack. The operator lands it bottom-up.

## Give the space games somewhere to go next (`rows`)

**Depends on.** `trip`.

**Files.**

- [ ] Edit `GAME.md`, `src/progress/levelup.js` and `src/lang/pl.js`.
- [ ] Edit `tests/progress/levelup.test.js`.
- [ ] Add two clips to `public/voice/`.

**Build.**

- [ ] Add these rows to `GAME.md`. All six passed the real parser in this review.
- [ ] Mercury `| 6 | 4–6 | flash | numeral | 4 | 4 |`.
- [ ] Moon `| 5 | jump, howMany | 4–9 | 4–8 | no | no | 4 |`.
- [ ] Mars `| 6 | 9 | 4 | dots | numeral | 4 |`.
- [ ] Black Hole `| 5 | drop, away | 4–9 | 5–7 | 2–4 | no | no | 4 |`. It needs the clip "Cztery wpadły."
- [ ] Star Pictures `| 7 | 4–5 | twos | numeral | 2 |`.
- [ ] Comet Catch `| 5 | ALL | name | 4 | 8 | 0.3–0.5 | yes | 2 |`.
- [ ] Raise `LEAP_RUN` from 3 to 5. A perfect run of 3 or 4 questions then moves her up one level, not two.
- [ ] After her Moon footprints, say "Na Księżycu nie ma wiatru. Ślady zostają!"

**You see.**

- [ ] After one perfect run, Mercury still has a level left.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] `tests/progress/levelup.test.js` covers perfect runs of 3, 4 and 5 questions. Run `npm run check` and `node --test tests/progress/levelup.test.js tests/levels/*.test.js`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `sonnet` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Play one perfect Mercury run from level 3 at trunk and head. Save `climb.png`. Pass when trunk reaches its top and the head does not.
- [ ] Lane 2. Play Mercury level 6. Save `mercury.png`. Pass when it celebrates and passes every rule.
- [ ] Lane 3. Play Moon level 5. Save `moon.png`. Pass when nine footprints fit on screen.
- [ ] Lane 4. Play Mars level 6. Save `mars.png`. Pass when it celebrates and passes every rule.
- [ ] Lane 5. Play the Black Hole level 5. Save `blackhole.png`. Pass when every pebble fits on the shelf.
- [ ] Lane 6. Play Star Pictures level 7. Save `stars.png`. Pass when every numeral reads.
- [ ] Lane 7. Play Comet Catch level 5. Save `comet.png`. Pass when eight comets never overlap.
- [ ] Lane 8. Play each new row with the `wrong-first` plan. Save `wrong-first.png`. Pass when one wrong tap never shows the answer.
- [ ] Lane 9. Have a rough run at each new top level. Save `gentler.png`. Pass when the next run is easier.
- [ ] Lane 10. Open a save at the old top levels. Save `old-save.png`. Pass when the levels and stars are unchanged.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Median frame time in ms on Comet Catch level 5 and Moon level 5, the two busiest new rows.
- [ ] Probe. `node tools/playtest/frame-cost.mjs comet moon` at each side's top level, interleaved, 7 runs per side.
- [ ] Baseline. Trunk lacks these rows, so record its top levels first as context.
- [ ] Rule. More than 100 draw calls, or a frame over 6 ms at `high` on this M1 Max, fails.

**Review gate.** The operator reviews before merge.

- [ ] Copy the climb, moon and comet screenshots into `docs/cosmos-plan/review/`, named `rows-review-<slug>.png`.
- [ ] Record a 30 to 60 second video with sound. Save it as `rows-review.mp4` outside git.
- [ ] Post both in chat. Stop at merge-ready and wait for the operator.

**Merge.**

- [ ] Root's clean verdict at the exact head SHA.
- [ ] Every review comment answered or fixed.
- [ ] Rebased onto its parent after the verdict, patch-id unchanged.
- [ ] The root appends it to the stack. The operator lands it bottom-up.

## Close the program

- [ ] Every box above is checked with its evidence.
- [ ] The parent has played one session on the iPad and sent its quality tier and any stutter.
- [ ] Reply to the operator with each PR and its verdict.

## Appendix A. Prototype evidence

Everything ran on 2026-12-21 at `5f79727`, in headless Chrome on an M1 Max, at 1180 by 820 and pixel ratio 2. Nothing ran on an iPad. Prototypes changed the running page only, so there is no branch.

| Question | Result | Probe |
|---|---|---|
| What limits a frame? | Smoothing every pass. Cone Road takes 8.24 ms with it and 2.83 ms without. The processor side is under 1 ms. Median of 5 runs. | `timing.mjs` |
| Can only the scene be smoothed? | Yes. 5.36 ms (4.24 to 6.09) against 9.31 ms (8.30 to 10.53), 7 runs per side. 0.003% of pixels differ by more than 16 levels. | `msaa.mjs`, `diff.mjs` |
| Can a slow iPad keep a sharp picture? | Likely. Without effects at pixel ratio 2, Cone Road takes 3.4 ms (1.8 to 4.0) against 8.4 ms at `medium`, the island 2.2 against 5.0, and Jupiter 0.1 against 3.6. 7 runs per side, on a busy Mac. | `sharp.mjs` |
| Does memory grow? | Yes. 6 visits add 30 textures through space, 57 through Kitty Park, 69 through the Name Train and 42 through the Lookout. | `texsrc.mjs` |
| Do voice clips pile up? | Yes. `audio.js` never drops one. 11 clips held 6.3 MB. All 1,278 lines would hold about 730 MB, by calculation. | `leak.mjs` |
| Can the space games use the map's sky? | Yes, for 1 more draw call. Choices stay readable. | `proto-sky.mjs` |
| Do harder rows need new code? | No. Six rows parse, and need one new clip. | `rows.mjs` |
| Is the first trip's freeze worth fixing? | No. See Appendix B. | `entry.mjs`, `warm.mjs` |

![Space games today on the left, with the map's sky on the right](sky-prototype.jpg)

Still unproven. How any of this runs on her iPad, which quality tier it picks, and whether she remembers the facts a week later.

## Appendix B. Alternatives rejected

- **Compile shaders ahead of the first trip.** Entering space blocks twice for 91 to 208 ms. Compiling early removes one block and leaves about 125 ms of scene building. `pawWipe` already covers both, so she would not notice.
- **Turn smoothing off, or halve it.** Both leave rough letter edges. Smoothing the scene alone costs less than halving it everywhere and looks the same.
- **Merge more island meshes.** The island draws 490 calls, yet its processor time is 1.8 ms of a 6.2 ms frame.
- **Add new planets or places.** 25 games exist, and the island never suggests the 15 in space and at sea. `trip` fixes that first.
- **True sizes on the map.** Mercury would be a dot. `orbit` compares two sizes at a time.
- **Moon phases, and why day and night happen.** The parent deferred them to age 4 to 5.
- **Shorten the Lookout finale.** The parent chose to keep it and let her tap along.
- **More drag games.** 7 of 25 missions drag today. Pluto and the Reef would suit it, and it waits until this plan lands.
- **Shorter Polish wording for five facts, and home tasks about planets.** Ten more clips. They wait for the operator.

## Appendix C. Risks

- **No iPad in the loop.** Every number is from a Mac, and her A9X iPad is much slower. `gate` puts the tier and the frame rate on the grown-ups' page, so one look at the real iPad covers the gap. Applies to all PRs.
- **The iPad probably runs at `low`.** An inference from the chip, not a measurement. Cone Road at `medium` takes 6.8 ms on an M1 Max, and an A9X is many times slower. `low` draws a quarter of the pixels, so `aa` adds the `sharp` tier in between.
- **A dark sky could feel scary.** The map is already this dark. `sky` waits for the parent's eye.
- **Freeing a texture that is still used.** Watch for a black or missing picture on a second visit in `mem`.
- **Slower climbing could bore her.** The parent sped levels up in November because she was bored. In `rows`, one good run still moves her up a level.
- **A picture can teach something wrong.** Orbits are flat and not to scale in `orbit`. Saturn's game sorts ice and rock into two rings, while the real rings mix them.
- **Guessing.** With three choices and three questions, random taps pass 26% of runs, by calculation. The new Mercury and Mars rows have four choices and four rounds, which lowers that.
- **No control skill.** `control-ui` is not installed. Lanes drive the game with Playwright through `browser.mjs`.

## Appendix D. Links and reading list

- `GAME.md`, `docs/ARCHITECTURE.md`, `docs/SPACE-PLAN.md` sections 2 and 8, and `docs/IMPROVEMENT-PLAN.md` on parent decisions.
- Read the `how` skill before `mem`, `orbit` and `trip`. Run the `interrogate` skill on `mem` and `trip`.
- Keep the decision trail in `.audit/cosmos.tsv`, per the `show-me-your-work` skill.
- The review checked the space facts against NASA. Start with [Sun](https://science.nasa.gov/sun/facts/), [Jupiter](https://science.nasa.gov/jupiter/jupiter-facts/), [Saturn](https://science.nasa.gov/saturn/facts/), [Uranus](https://science.nasa.gov/uranus/facts/), [comets](https://science.nasa.gov/solar-system/comets/facts/) and [black holes](https://science.nasa.gov/universe/black-holes/).
