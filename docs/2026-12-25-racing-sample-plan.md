# Apex Rush phase 1 (graphics sample): implementation plan

**Goal:** one supercar on a sunset coast loop, drivable, good enough for the owner to judge the look.
**Spec:** docs/2026-12-25-racing-game-design.md
**Architecture:** pure logic (track, physics, input) is separate from three.js code (car, world, effects) and is
unit tested with `node --test`. `build.mjs` bundles everything into one `dist/index.html`.
**Stack:** three (npm), esbuild, node:test, headless Playwright (already on this PC) for screenshots.
**Execution:** done by the session that wrote it. No git commits unless the owner asks.

## Global constraints
- No real car brands, names or copied designs.
- Output is one self-contained `dist/index.html`; no network requests at run time.
- Headless testing only; never open a visible browser window.
- Test machine GPU: GTX 1050 Ti. Keyboard: WASD/arrows, Space drift, Shift nitro; touch buttons on phones.

## Review focus
1. Tab switched away or a long frame: the car must not jump (Task 2, `long frame`).
2. Window loses focus with keys held: the car must stop accelerating (Task 2, `blur`).
3. Phone in landscape or portrait: buttons reachable, HUD not overlapping (Task 5 screenshots).
4. WebGL not available: a readable message, not a blank page (Task 6 check).
5. Stuck on a barrier or facing backwards: R puts the car back on the road facing forward (Task 2, `reset`).

## Task 1: scaffold, build, track
Files: `package.json`, `build.mjs`, `src/index.html`, `src/style.css`, `src/main.js`, `src/track.js`, `tests/track.test.js`.
Produces: `createTrack(points) -> {length, samples, pointAt(s) -> {x,y,z,tx,tz}, nearest(x,z) -> {s,lateral,y,rx,rz}}`
(lateral positive to the driver's right), `COAST_POINTS`, `ROAD_HALF = 7`, `LIMIT = 10`.
Tests: loop wraps (`pointAt(length+5)` = `pointAt(5)`, `pointAt(-5)` = `pointAt(length-5)`); a point 3 m right of the
centre gives lateral +3, 3 m left gives -3; turn radius never under 35 m; samples more than 150 m apart along the
road are more than 60 m apart in space; length between 2500 and 4500 m.
Done when: `npm test` passes and `npm run build` writes `dist/index.html`.

## Task 2: physics and input
Files: `src/physics.js`, `src/input.js`, `tests/physics.test.js`, `tests/input.test.js`.
Produces: `SUPERCAR = {topSpeed: 83, accel: 11, grip: 9, nitroSeconds: 4}`; `createCar(spec)`;
`stepCar(car, input, dt, surface)` where `input = {throttle, brake, steer, handbrake, nitro}` (steer +1 = right) and
`surface(x,z) -> {y, lateral, rx, rz}`; car fields `x, z, heading, vx, vz, speed, slip, drifting, nitro, boosting`;
forward is `(sin heading, cos heading)`; `gearAndRpm(speed) -> {gear: 1..6, rpm: 0.15..1}`;
`placeOnTrack(car, track, s)`; `createInput(target) -> {read(), press(name, down), reset()}`.
Tests: 0 to 27.8 m/s takes 2.2-3.5 s; 40 s of throttle ends within 2% of 83 and never above; nitro at top speed
passes 91.3 m/s, a full tank lasts 4 ± 0.2 s, an empty one gives nothing; steer right from heading 0 moves to -x;
no turning at standstill; handbrake at 30 m/s gives `|slip| > 0.2` within 1 s and nitro rises; full brake from
50 m/s stops within 4 s, then reverses no faster than 8 m/s; `long frame`: `dt = 3` moves no further than 0.1 s of
travel; `barrier`: `|lateral|` never above 10; `reset`: heading matches the road tangent, speed 0; `blur`: all
controls read 0 after a blur event; gears never decrease as speed rises.

## Task 3: supercar model
Files: `src/car-model.js`.
Produces: `createCarModel({paint}) -> {group, setPaint(hex), update({steer, spin, roll, pitch, brake, boost}), exhausts}`.
Lofted body with wheel arches, glass cabin, clearcoat paint, lights, splitter, skirts, diffuser, mirrors, wing,
five-spoke wheels with tyres, discs and calipers. About 4.6 m long, 2.0 m wide, 1.18 m high, wheelbase 2.7 m.
Done when: screenshots from front-quarter, side, rear-quarter and top read as a real sports car.

## Task 4: coast world
Files: `src/textures.js`, `src/world.js`.
Produces: `createWorld(scene, renderer, track, quality) -> {sun, update(carPosition, time)}`; sets the sky,
environment map and fog; `textures.js` returns generated canvas textures (asphalt, ground, foliage, water).
Road with markings and kerbs, guard rails, terrain with hills inland and sea outside, palms, pines, bushes,
rocks, lamps, start gantry, lighthouse, distant mountains.
Done when: screenshots at three points of the loop show no holes, no terrain through the road, no floating props.

## Task 5: driving
Files: `src/main.js`, `src/camera.js`, `src/effects.js`, `src/hud.js`, `src/audio.js`.
Chase camera with speed field of view; bloom, speed blur, vignette; tyre smoke, skid marks, nitro flames; speedometer,
gear, nitro bar, minimap; touch buttons; synthesised engine, skid and nitro sound; C camera, M mute, R reset, Esc menu.
Done when: a scripted headless drive runs a full lap with no page errors; screenshots at 1280x720, 844x390, 390x844.

## Task 6: menu, performance, handover
Start screen orbits the parked car with paint swatches and a Drive button. Quality drops by itself when frames are
slow. WebGL failure shows a message.
Done when: frame time measured on the GPU is recorded, the no-WebGL run shows the message, `npm test` passes, and
pictures and a short video are ready for the owner.
