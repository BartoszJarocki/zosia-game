# World plan

The world is what she sees and touches between games: the island, the bay map and the Kosmos map.
The bar: every part of it teaches something true, makes her curious, and never rewards tapping for its own sake.

Reviewed on 2026-12-25 at `a006c8e`, by reading the code and playing the three layers in headless Chrome at 1180 by 820
(`high`). Nothing ran on her iPad.

## What I found

| Layer | Things to tap | True things she can learn | Shown as a picture | Asked about later |
|---|---|---|---|---|
| Kosmos map | 14 stops | 42 facts and 14 names (`SPACE_FACTS`, `pl.js:207`) | 13 (`FACT_SHOWS`) | yes, the Telescope |
| Bay map | 8 stops | 10 sentences; each of the 4 look-only stops has one (`SEA_FACTS`, `pl.js:322`) | 0 | no |
| Island | 12 places, about 14 toys | 0 | 0 | no |

1. **Space is the model, and the other two layers are far behind it.** A space stop has a name, three facts, a fact
   card with replay and next, a moving picture, and a question later. A sea stop has one sentence ("Foka odpoczywa na
   kamieniu."), no card, and a second tap repeats it (`area-map.js` `fact()`). Nothing ever asks about the sea.
2. **The island teaches nothing between games.** A tap on a boat, the lighthouse, the windmill, a house, Chase or the
   cruiser gives a sound and a hop (`hub-toys.js`). None of them is named or explained.
3. **Three things reward tapping for its own sake.**
   - After every game the island glows and sparkles every 0.8 s for 9 s and invites a honk, a siren or bubbles to pop
     (`hub-micro.js:75`, `micro.js:15`).
   - A tap that misses everything still pops and throws 12 sparkles (`hub-toys.js:154`).
   - Every drive plays three wails of the siren with flashing lights (`hub.js:431`), and every game, 30 to 45 s long,
     ends in a fanfare, a siren, 6 to 9 fireworks and confetti (`mission.js:139`). The noise is the same whether she
     learned or not.
4. **The world stops changing.** The island's rewards cap after 37 finished games, 6 at most in one place
   (`world.js:10`). The 15 games in space and at sea leave nothing for playing, only one keepsake or shell for the
   first visit.
5. **Rewards count plays, not knowledge.** Six identical kittens say she played Kitty Park six times.
6. **Only two places have a story**, and both are a rescue (`events.js:10`). The other eight get "Może do…?".
7. **The bay's models are weak.** From the map the seal is a grey ball on a grey rock, the gulls sit on a brown drum,
   and home has a palm that the island itself does not have (`bay.js:102`, `172`, `228`).

**Good, and it stays.** No timers, ads, streaks or locks. A session ends by itself, with a goodnight and a task for
home. The help ladder is calm. The space facts are correct and carefully shown. The layout never moves.

## Rules for the world

1. A tap on a thing says one true sentence about it and shows it happening.
2. No effect without a cause she can see. A miss gets something quiet from the world, not sparkles.
3. The island grows with what she knows, not with how often she played.
4. Places never move, and nothing here delays a game: one sentence, and a tap on a place cuts it.
5. Nothing pulls her back: no streaks, no daily gifts, no countdowns.

## The plan

Each unit is one PR, in this order. Clip counts are estimates. Every fact is checked against two sources before it is
recorded, and every unit is measured at `low` and `sharp` with `frame-cost.mjs`, because her iPad is slow.

| # | Unit | What changes | New clips |
|---|---|---|---|
| 1 | **Sea stops as good as space stops** | Each of the 8 stops gets a name and three facts on the space fact card (`spaceVisit`, `ui.js:234`). As in space, a game stop opens on its card, with the red play button. A picture for each fact that can be shown: the seal dives and comes up to breathe, a chain holds the buoy to the bottom, the lamp's light reaches a far boat. New seal and gull models, and the island's own trees on home. | about 22 |
| 2 | **Ask about the sea** | A pair of binoculars on the bay map: the Telescope scene with a sea pool. Match, then name, then feature ("Kto chodzi bokiem?", "Co pokazuje łódkom drogę?"), and a last question about a stop she has just visited. | about 20 |
| 3 | **Living things instead of noise toys** | Eight things already on the island answer a tap as a space stop does, two facts each, each one shown: wind turns the windmill, a butterfly drinks from a flower, a bird flies to its nest, a cloud rains and the flowers open, the lighthouse (its two clips exist). A miss on the grass opens a flower, and a miss on the sea leaves a ripple: no pop, no sparkles. | about 14 |
| 4 | **After a game, the island shows her something** | The honk, siren and bubble rewards go. Instead one thing from unit 3 that she has not heard yet stirs near the cruiser, once, with no glow ring. Petting a rescued kitten stays. | 0 |
| 5 | **Quieter rewards** | The siren is for the three island stories and the finale only; a drive has an engine and "Jedziemy…". Fireworks and confetti come only when she wins a star or a badge. Any other run ends on the place's own ending. | 0 |
| 6 | **A reason to go, for every place** | A small story for the other eight island places and for the two trips, drawn from the world and not always a kitten: ducklings wait at the river, the postman has dropped his parcels, a boat is late at dusk. A suggestion, never a lock. | about 10 |
| 7 | **A garden of what she knows** | One flower for every letter she knows (mastery from `skills`, the threshold the `needs` gates use), on the lawn by Kitty Park. A tap says its word ("Be jak banan!", clips exist). It grows until all 22 letters stand, and it replaces counted trinkets as the thing that changes. | 0 to 2 |
| 8 | **Seasons** | The island wears the season of the iPad's date: snow now, blossom in spring. Trees and ground change colour and Chase says one line on arrival ("Jest zima. Pada śnieg."). Nothing moves. | about 8 |

**Checks, for every unit.** `npm test`, `npm run check`, `npm run build`, the play check, and a sheet of the changed
layer in both iPad shapes. Units 1 to 3 add a test like `tests/space-facts.test.js`: every fact has its clip, and no
fact is said without its picture. Units 4 and 5 add a count of sparkle and siren calls per session to the session walker,
before and after.

## What I would not do

- Free driving, steering or an open map. A tap chooses where to go.
- Coins, a shop, dress-up or anything to collect for its own sake.
- Scores or games on the island itself. The island stays a place to look, listen and choose.
- More planets. Space is ahead of everything else.
- Why seasons or day and night happen. That was put off to age 4 to 5 and stays there.

## Unresolved questions

1. Does she love the honk, the siren and the bubbles? Units 4 and 5 remove most of them.
2. Seasons reverse an earlier "no weather" decision (`SEA-PLAN.md`, section 8). Yes or no?
3. Unit 2 as a 26th game with its own badge, or as sea questions inside the existing Telescope?
4. Is the voice key back? Nine clips still wait from 23 December, and this plan adds about 75.
5. Which tier does her iPad report on the grown-ups' page? It decides how much may move on the island in unit 3.
