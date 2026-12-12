# Zosia's first rescue

[Watch Kitty Park, 51 seconds](https://raw.githubusercontent.com/BartoszJarocki/zosia-game/play/review-recordings/.audit/first-rescue/rescue.mp4) · [Watch the train turn and finish, 36 seconds](https://raw.githubusercontent.com/BartoszJarocki/zosia-game/play/review-recordings/.audit/first-rescue/train.mp4)

Both silent clips show the combined production build [53a7003](https://github.com/BartoszJarocki/zosia-game/tree/53a70033e47f91f2a5064d3c4b07cd1a35f97ff8). Both use fresh saves and touch input in desktop Chrome. The rescue selects the lost kitten through the existing developer option. The train starts at level 4. Each clip includes a return to the island or a replay.

| Kitty Park before | Kitty Park after |
| --- | --- |
| ![Bright field and dark triangles in the block corners](old-park.webp) | ![Painted blocks, softer grass and a rescued kitten](seat.webp) |

## Finish her name after a turn

The tablet turns while the camera zooms in on Z. The same train keeps that letter. All the remaining blocks stay within reach. The next four taps spell OSIA. Replay opens a fresh train with JAGODA.

[Portrait before the turn](portrait.webp) · [All five letters aboard](loaded-A.webp) · [Syllable example after rotation](syllables.webp)

![Z in its wagon above the two rows of remaining blocks](turn.webp)

## Follow the kitten and play with it

The blue paw follows the kitten in the tree. Both the kitten and the park star lead to the rescue. After the first answer, the player taps the speaker and pets the orange kitten several times. The next answer still earns first-try credit. All four letters count once each.

| Where to go | A tap on the kitten |
| --- | --- |
| ![The paw over the tree kitten](island.webp) | ![The rescued kitten hops](pet.webp) |

[See the portrait touch check](face.webp) · [See the island at bedtime](night.webp)

## See the rescue through

A single star row shows the final total. The player can choose Replay or Home during the praise. The buttons sit below the dance, and below the characters at the Lookout. Home returns to the current area's map.

![The kittens dance while the two characters cheer](dance.webp)

[After praise](choice.webp) · [Lookout](lookout.webp) · [Opening screen](start.webp) · [Cone dots](cones.webp)

## What was checked

The combined tree passed all 926 tests, the level check and the production build. Each branch passed independently. The six patches applied in the order below reproduce the combined tree. The clips and main stills use that tree. The cone and syllable close-ups use the earlier integrated revision 7885c58. The old park comes from 2884bfb. The screenshots use shuffled letters.

| Change | Revision | Tests |
| --- | --- | ---: |
| Train rotation | b0bea72 | 916 |
| Petting | 34c1819 | 909 |
| Island invitation | c2472ea | 909 |
| Reward and controls | 8f301c7 | 910 |
| Painted toys and park, on the petting branch | 013b688 | 912 |
| Lighting, foliage and characters | 74311d2 | 907 |

The largest HUD tested had eight paws and twelve stars. In six viewports from 320 to 1180 pixels wide, Home stayed square and at least 44 pixels wide. The repeat-visit check tracked eight instanced batches in each park and saw them released on exit. Repeated faces reused their texture IDs.

## Response times

The [samples](measurements.json) compare main at 2884bfb with the combined build at high quality. We warmed each build once, then alternated the order of ten pairs on a shared Mac. Each visit started with the same seeded test setup. The first pair marked −1 was the warm-up.

| Measured interval in ms | Main median | Slowest | Combined median | Slowest |
| --- | ---: | ---: | ---: | ---: |
| Play to arrival with invitation | 3565.8 | 3599.4 | 3535.1 | 3968.4 |
| Resize to next animation callback | 13.8 | 69.8 | 13.6 | 139.2 |
| Resize to all loose blocks in view | No fit | No fit | 13.9 | 140.0 |
| Answer to first sound request | 0.9 | 1.3 | 1.0 | 7.8 |
| Pet to first sound request | Unavailable | Unavailable | 1.8 | 2.8 |
| Pet to kitten movement | Unavailable | Unavailable | 15.8 | 17.5 |
| Reward to two tappable centers | 1109.3 | 1113.6 | 8.3 | 11.6 |
| Park to settled blocks | 1457.9 | 1469.7 | 1454.8 | 1465.3 |

These are browser timings. The rotation check projects each loose block after Z lands. On main the blocks still did not fit at the 250 ms cutoff. The sound measurement ends at oscillator scheduling. The motion check ends when the kitten starts to rise. The reward probe calls the finish routine to isolate the delay until both button centers accept input. The video shows the full flow. The park clock runs from the first scene frame until the three blocks settle.

An earlier medium-quality probe took 210 ms once to report a hop through the browser driver. The final probe reads the kitten position in the page on an animation frame. Both runs took place under other machine load. Small timing differences are inconclusive. The numbers cover the combined build and do not isolate each branch's CPU cost.

## Still to try on the tablet

Check that the spoken Polish is easy to hear over the meow. Watch which object Zosia taps first, whether she returns to the letter after petting, and whether she can finish her name after turning the tablet. Browser recordings cannot settle these questions.
