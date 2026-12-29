# Rivals and 50 levels: plan

Spec: docs/2026-12-25-racing-game-design.md (races against 5 AI cars; unlocking by level).
Owner asked (25 Dec 2026): "add NPC cars for racing and add 50 levels". Money, garage, more cars and maps are not in this step.

## Decisions
- 50 levels in 5 chapters of 10: Rookie, Street, Pro, Elite, Legend. All on the coast map.
- Types: race (top 3 passes), knockout (last over the line is out each lap, top 3 passes), duel (every 10th level, one boss, must win).
- Stars: race and knockout 1st=3, 2nd=2, 3rd=1; duel by winning margin (3 s or more = 3, 1 s or more = 2, else 1).
- A level opens when the one before it is passed. Saved in the browser (localStorage).
- Up to 5 rivals, all the one licensed car model in different colours; interior left out and far ones simplified.
- Rivals drive with the same physics as the player. Mild catch-up (6% at most) keeps races close.
- The player starts from the back of the grid.
- Each chapter tints the light so the same road feels different.
- "Free drive" keeps the old Drive button's behaviour.

## Tasks (each test first)
1. `src/levels.js`: `LEVELS` (50 of `{id, chapter, type, laps, rivals, skill, need}`), `starsFor(level, place, margin)`.
   Tests: 50 in order; types at the right places; skill 0..1, rising by chapter; laps 1..3; rivals 1..5.
2. `src/career.js`: `createCareer(storage)` -> `{unlocked, stars(id), best(id), record(id, {stars, time}), total}`.
   Tests: starts at 1; pass unlocks next; fail does not; keeps best stars and time; survives a broken or missing store.
3. `src/physics.js`: `collideCars(cars)` pushes overlapping cars apart and trades speed.
   Tests: overlap removed; rear-ender speeds up the car in front; apart cars untouched.
4. `src/ai.js`: `createDriver(skill, seed)` -> `{spec, lane, drive(car, track, others, gap)}` -> input.
   Tests: laps the coast without touching the barrier at skill 0, 0.5, 1; faster with skill; steers round a slower car ahead.
5. `src/race.js`: `createRace(level, track, lineS)` -> grid, countdown, progress, places, knockout, result.
   Tests: grid behind the line with the player last; countdown holds; lap and finish counting; places; knockout removes the last; result and stars.
6. `src/rivals.js` (rival car models), level screen, race HUD, results, main loop wiring.
   Checked by screenshots and scripted races.

## Review focus
- Restart, quit or pause in the middle of a countdown or a race must leave no rival or message behind.
- A player who drives the wrong way or crosses the line backwards must not gain a lap.
- A rival wedged against the barrier or another car must get going again.
- Phone screens: level list scrolls and every button is reachable.
- A saved game from a broken or older store must not stop the game starting.
