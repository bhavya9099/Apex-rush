# SDD ledger — plan: docs/2026-12-25-racing-sample-plan.md
Ruling: no git repo, no worktree, no commits — the owner has not asked for commits and the folder is new — cost if wrong: no history to roll back to.
Ruling: visual code (car model, world, effects) is checked by screenshots, not unit tests — rendering cannot be asserted meaningfully — cost if wrong: a visual regression goes unnoticed until looked at.
Pre-flight: track(T1) -> physics(T2) surface(x,z) uses nearest(); T1 produces {s,lateral,y,rx,rz}, T2 consumes {y,lateral,rx,rz}: match. physics(T2) car fields -> car-model(T3)/driving(T5): names match.
Task 1: complete (tests: npm test → 7/7 pass; npm run build → dist/index.html written)
Task 2: complete (tests: npm test → 21/21 pass). Ruling: barrier speed loss scales with impact speed (first version lost speed every physics step and stuck the car).
Task 3: complete (screenshots front/side/rear checked; wheels, diffuser and arch trim corrected after first render)
Task 4: complete (screenshots at four points and an aerial view: road intact, no holes; lighting, haze, mountains, rocks, water and trees corrected after looking)
Task 4: Ruling: the sun is drawn as our own small disc and set at 16 degrees (not the sky shader's sun at 11) — the shader's disc washed the picture out and at 11 degrees shadows barely showed — cost if wrong: a less "low sunset" look.
Task 5: complete (npm test → 29/29; scripted lap on GPU: 49.5 s, 0 wall hits, 0 page errors; drift, nitro, reset, blur, pause, cameras, touch on 844x390 and 390x844 checked)
Task 5: Ruling: lap timer and quality steps are their own modules (laps.js, quality.js) with tests first — cost if wrong: none.
Task 5: Ruling: a ?debug address flag exposes the car and renderer to the drive test — cost if wrong: a player who adds ?debug can edit their own car's position.
Task 6: complete (GPU GTX 1050 Ti: 3.4 ms/frame at 1280x720, 6.4 ms at 1920x1080 with screen sync off; with sync on one 67 ms frame at the first Drive press (audio start); no-WebGL run shows the message; quality stepped to level 4 under 20x CPU throttle; video media/apex-rush-sample.mp4)
Final: Ruling: the final review ran on Opus, not the top tier model — keeps the cost down for a sample — cost if wrong: a finding a stronger reviewer would have caught.
Final: fixed gas does nothing while rolling backwards — 'gas after reversing...' and 'a head-on hit with the gas held...' RED→GREEN, suite 34/34
Final: fixed phone nitro/drift need a second thumb — 'the on-screen nitro and drift buttons also hold the gas' RED→GREEN, suite 34/34
Final: fixed phone has no reset/sound/camera — buttons in the pause menu and a tappable wrong-way banner, checked in the game
Final: fixed wrong-way warning stays after R — 'putting the car back on the road clears...' RED→GREEN, suite 34/34
Final: fixed black picture after a graphics reset — reload screen, checked by forcing context loss
Final: Ruling: the reviewer's "car passes through the rail" (Minor) is fixed too — the owner is judging realism — 'the whole car stays inside the guard rail' RED→GREEN, suite 34/34 — cost if wrong: the car turns a little sooner at the barrier.
Final: minor (deferred): automatic quality ignores machines slower than 250 ms per frame
Final: minor (deferred): quality never climbs back after a slow spell
Final: minor (deferred): paint cannot be picked with the keyboard and Space is dead on menu buttons
Final: minor (deferred): losing window focus without hiding the tab does not pause
Graphics pass (owner: "make it more real and premium"):
Ruling: art now comes from free-licensed files (Khronos Car Concept CC BY 4.0, Poly Haven CC0) instead of being drawn by code, which the spec said — code-drawn art is why it looked like a small local game — cost if wrong: game grows from 0.7 MB to about 12 MB, the car credit line must stay, and each of the 5 planned cars needs its own licensed model.
Ruling: hand-drawn palm trees are replaced by photographed coastal trees — a drawn palm beside them looks fake — cost if wrong: a less tropical coast.
Graphics pass: complete (npm test → 35/35; dist 11.2 MB; GTX 1050 Ti: 5.0 ms/frame at 1280x720, 8.8 ms at 1920x1080 with screen sync off; lap with sync on: only two 33–50 ms frames at the first Drive press; scripted lap 49.5 s, 0 wall hits; phones 844x390 and 390x844 no overlaps; no-WebGL message; context loss; video media/apex-rush-sample.mp4)
Graphics pass: Ruling: the download's front wheels were posed turned 30 degrees; tools/prepare-car.mjs sets them straight — a parked and driving car with crooked wheels looks broken — cost if wrong: none.
Graphics pass: Ruling: the third camera moved from inside the cabin to the bonnet — from inside, the model's dashboard always reads 0 — cost if wrong: no cockpit view.
Graphics pass: Ruling: the white houses are removed — boxes with cone roofs looked like toys beside photographed scenery — cost if wrong: an emptier hillside.
Graphics pass: Ruling: self-checked by screenshots; no second outside review of this pass — keeps cost down for a look the owner judges by eye — cost if wrong: a code fault a reviewer would have caught.
Realism pass (owner: car, mountains and trees still look fake):
Ruling: the car model is no longer simplified (213k triangles) — the simplifier had dented its panels — cost if wrong: a slower car draw on weak machines.
Ruling: trees are built from a trunk, limbs and photographed twig cards (src/trees.js, src/forest.js), far ones as camera-facing pictures of the same trees — the old crossed pictures of saplings read as flat — cost if wrong: a visible swap at 150 m.
Ruling: cone mountains are replaced by a generated, rain-eroded range (tools/bake-mountains.mjs, src/mountains.js) — cones look like cones — cost if wrong: dist grows about 0.4 MB.
Ruling: the car mirrors a live picture of its surroundings, one cube side per frame, off on touch screens and below the second quality step — cost if wrong: extra draw each frame.
Ruling: bushes are built from leaf cards like the trees, grass tufts are tinted to the ground, and the roadside hills got spurs and gullies — bushes and tufts read as black specks and the hills as smooth mounds — cost if wrong: none seen; speed unchanged.
Ruling: the nitro glow light moved from the car into the scene — hiding the car for its mirror changed the light count and rebuilt every material each frame.
Ruling: shaders are compiled side by side at load — load went from 8.5 s to 4.2 s.
Ruling: self-checked by screenshots and the scripted runs; no second outside review of this pass — cost if wrong: a code fault a reviewer would have caught.
Realism pass: complete (npm test → 49/49; dist 11.5 MB; GTX 1050 Ti, screen sync off: 7.1 ms/frame at 1280x720, 11.1 ms at 1920x1080; scripted lap with sync on: worst frame 16.8 ms, 0 wall hits; first Drive press still drops one to three frames of 33–67 ms; load about 4.2 s; phone sizes no overlaps; graphics reset and no-WebGL handled; video media/apex-rush-sample.mp4). Not tried: a real phone, hearing the sound.
Final: minor (deferred): grass is still flat crossed pictures
Final: minor (deferred): the car's mirror takes six frames to go all the way round

## NPC rivals and 50 levels (plan: docs/2026-12-25-racing-npc-levels-plan.md)

- Tasks 1-5 complete: levels, career, collisions, rival driver, race rules (each test seen failing first).
- Task 6 complete: session (one race being run), rival models, level list, race HUD, results, chapter moods.
- Checked headless: win, loss, knockout, quit in the countdown, restart, reload, damaged save, phones both ways,
  a knockout race driven to the flag in real time, a whole-career simulation without graphics.
  GTX 1050 Ti, vsync off, level 45: 8.1 ms at 1280x720, 12.5 ms at 1920x1080 (free drive 7.1 / 11.3).

Ruling: a rival is never faster than the player's car, catch-up included — a beaten player must be able to blame the driving — the top levels are a little easier if wrong.
Ruling: RACE is the main button and Enter on the start screen opens the level list; Free drive keeps the old behaviour — racing is what was asked for — one extra click to reach a free drive if wrong.
Ruling: rivals are the same licensed car in other colours, no interior, dark opaque glass — five full copies cost too much — up close they differ a little from the player's car.
Ruling: chapters differ by a colour grade, not new skies — no extra load time or files — the chapters look more alike than new skies would.
Ruling: after the finish or a knockout the player's car drives itself behind the results — a car stopping dead looks like a fault — none found.
Ruling: a knockout removes one car per lap, so a 2-lap knockout removes only one — follows "last car each lap is out" — knockouts may feel tame; raise laps or start knocking out sooner.
Review of this round (fresh reviewer): no Critical. Fixed: pause "Menu" button cut off on short landscape phones; position panel missing in the countdown after a restart; a self-driven car grinding backwards along the rail (test RED then GREEN); knockout goal line now also says the place needed.

## Harder levels, challenges, snow and rain maps (owner, 2026-12-25)

Ruling: every level carries the rule set in src/levels.js (traffic, time limit, crash limit, no nitro, knockout, boss); only the last two chapters demand a win — "harder, with challenges" — an ordinary player will stick somewhere in Street or Pro; loosen NEED, SPARE or HITS if so.
Ruling: the three maps take turns level by level (coast, rain, snow), each with its own road — variety from the first three races.
Ruling: the first knockout comes after a whole lap, then every half lap — out on the first bend felt like no race.
Ruling: rivals' skill stops at 0.92 and they are never faster than the player's car — the last races must stay winnable.
Ruling: the car that rams takes the blame for a crash, and racer-to-racer rubbing counts half as much as hitting traffic — a player should not lose for being hit.
Ruling: snow and rain grip less (0.76, 0.87) for everyone, the drivers included.
Ruling: the chapter colour grades apply to the coast only; on snow and rain only the last chapter is darkened.
Ruling: a map is built the first time it is wanted (about 1.5 s) and then kept — no extra start-up wait; more memory once all three are built.
Checked headless: npm test 121/121; all three maps and the level list by screenshot; wrecked, time up, a full snow knockout race, quit in a countdown, map switching; phones 740x360, 667x320, 390x844; GTX 1050 Ti vsync off with 15 other cars: about 8.6 ms at 1280x720, 13 ms at 1920x1080; load about 4.5 s, dist 14.0 MB; simulated expert passes all 50 levels (46 and 49 only with some seeds); a simulated average driver (skill 0.6) passed 24/50 before the last straighten() change.
Not tried: a real phone, hearing the new rain, wind and thunder, a human playing the late levels.
Final review of this round (fresh reviewer): no Critical. All findings fixed, logic ones test RED then GREEN (suite 127/127):
crashes a rival caused counted against the player; the knockout panel counted cars already out and gave no warning of the cut;
old saves and unbeatable best times carried onto the new levels; skies of unused maps held on phones; spray from cars that
were out; race laps setting free-drive bests; light rail brushes counting as crashes; keys working behind the loading
screen; no word on how stars are won on "win" levels.
Ruling: the new levels start a new save ('apex-rush-career-2'); the old one is left in the browser, neither counted nor deleted — the levels and roads changed under it — the owner loses their old unlocks if they wanted them (read the old key to restore).
Ruling: a car that has just been rammed is not blamed for anything it hits for 2 s — being hit must not cost a life — a crash of the player's own inside those 2 s is forgiven too.
Ruling: the rail counts as a crash from about 6 m/s into it, not 3 — a brush is not a crash — crash-limit levels a little kinder.

## Polish round (27 Dec 2026): "make it more attractive"
- Stunts (src/stunts.js): drift points, near miss, overtake, 300 club, combo up to x5; near miss and overtake refill a little nitro (not on no-nitro levels).
- Race: start lamps and beeps, camera swoop during the count, popups, speed streaks, red edge flash on a knock, slow motion at the finish.
- Results: figures on the left (bottom on upright phones), car circled by the camera, stars one by one, count-up figures, confetti on a pass.
- Menu and level list: map picture cards (assets/thumb-*.webp, taken from the game), stat bars, chapter star bars, padlocks.
- Fixed: nitro glow made a white patch on wet and snowy roads (light raised 0.16 m -> 0.7 m and dimmed; tests/flames.test.js follows).
- A crash flash done as a DOM layer cost a 50 ms frame; it is now part of the grade shader.
- Checked headless: 140 tests, all race flows, 740x360 / 667x320 / 390x844. Not checked: real phone, hearing any sound, human play.
- Source before this round: _backup-before-polish.tgz

## Cinematic graphics round (28 Dec 2026): PBR, soft shadows, HDRI, planar reflection, volumetric fog, particles, color grading
- New: mirror.js (planar reflection on wet and icy road and on water), air.js (mist, light shafts, lens glare), soften.js (8-sample soft shadows), particles.js (sparks, falling leaves and pollen). Upgraded: per-map grade and film grain, road roughness, car glass.
- Heavy effects follow quality.js: mirror 0.5 / 0.35 / off / off / off; mist off from level 3. Phones have no mirror, mist or soft shadows.
- Kept out of reflections (not visible there, but cost frames): boulders (about half the mirrored triangles), and on the coast the cars.
- Speed against the round before, GTX 1050 Ti, 1920x1080, vsync on, 15 s races, three rounds: coast and rain the same (1-4 late frames of ~900); snow 4, 5 and 27 late frames against 1-2. Quality stayed at level 0. Single runs vary a lot: compare builds in turns.
- Checked headless: 160 tests, race / crash / time up / results / pause flows, every quality level, phone sizes, the game inside a frame.
- Not checked: real phone, weaker graphics cards, itch.io with the new ZIP, human play.
- itch/: ZIP, cover and screenshots rebuilt. Source before this round: _backup-before-classic.tgz

## CrazyGames package (29 Dec 2026)

- ZIP and loose page in `crazygames/` (`apex-rush-crazygames.zip`, `index.html`); same bytes as `dist/`.
- For their rules: no text under 11 px (dial labels 22 units), pause hint says "P pause", level buttons 66 px on short screens. Test: `tests/portal.test.js`.
- Checked: 163 tests; menu, levels, race, pause and results layout at 800x450, 907x510, 1280x720 and touch 800x450, 667x320, 390x844; no outside requests or errors; Edge headless loads, races and pauses.
- Not checked: CrazyGames' own preview/QA page, real phone, weaker graphics cards. On phones the dial's small labels are still under 11 px.
- Not made: cover images (1920x1080, 800x1200, 800x800) and preview videos.
- CrazyGames takes no new games from 21 Dec 2026 to 10 Jan 2027 (banner on the user's submit page).
