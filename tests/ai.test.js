import test from 'node:test';
import assert from 'node:assert/strict';
import { createDriver } from '../src/ai.js';
import { createCar, stepCar, placeOnTrack, SUPERCAR } from '../src/physics.js';
import { createTrack, COAST_POINTS, ROAD_HALF } from '../src/track.js';

const track = createTrack(COAST_POINTS);
const surface = (x, z) => track.nearest(x, z);

// Drives one flying start lap and reports how long it took and how it went.
function lap(skill, seed = 1) {
  const driver = createDriver(skill, seed);
  const car = placeOnTrack(createCar(driver.spec), track, 0);
  let travelled = 0, last = 0, time = 0, widest = 0, hits = 0, touching = false;
  while (travelled < track.length && time < 200) {
    stepCar(car, driver.drive(car, track, [], 0), 1 / 60, surface);
    const here = surface(car.x, car.z);
    let d = here.s - last;
    if (d < -track.length / 2) d += track.length;
    if (d > track.length / 2) d -= track.length;
    travelled += d; last = here.s; time += 1 / 60;
    widest = Math.max(widest, Math.abs(here.lateral));
    if (car.hit > 0.05 && !touching) hits++;
    touching = car.hit > 0.05;
  }
  return { time, widest, hits };
}

test('a rival drives a whole lap on the road without touching the barrier, at every skill', () => {
  for (const skill of [0, 0.5, 1]) {
    for (const seed of [1, 2, 3]) {
      const run = lap(skill, seed);
      assert.equal(run.hits, 0, `skill ${skill} seed ${seed}: ${run.hits} hits`);
      assert.ok(run.widest < ROAD_HALF + 0.5, `skill ${skill} seed ${seed}: ${run.widest} m off centre`);
    }
  }
});

test('a better rival is quicker: beginners can be beaten, the best push a clean drive', () => {
  const slow = lap(0).time, middle = lap(0.5).time, fast = lap(1).time;
  assert.ok(slow > middle + 3 && middle > fast + 3, `${slow} ${middle} ${fast}`);
  assert.ok(slow > 60 && slow < 75, `beginner lap ${slow}`);
  assert.ok(fast > 44 && fast < 52, `best lap ${fast}`);
});

test('the same rival drives the same way every time', () => assert.equal(lap(0.4, 7).time, lap(0.4, 7).time));

test('a rival steers round a slower car ahead instead of ramming it', () => {
  const driver = createDriver(0.8, 2);
  const me = placeOnTrack(createCar(driver.spec), track, 60);
  const slow = placeOnTrack(createCar(SUPERCAR), track, 90);
  me.vx = Math.sin(me.heading) * 40; me.vz = Math.cos(me.heading) * 40; me.speed = me.forward = 40;
  let closest = Infinity;
  for (let i = 0; i < 180; i++) {
    stepCar(me, driver.drive(me, track, [slow], 0), 1 / 60, surface);
    const p = track.pointAt(surface(slow.x, slow.z).s + 8 / 60);
    slow.x = p.x; slow.z = p.z;                   // crawls along at 8 m/s
    closest = Math.min(closest, Math.hypot(me.x - slow.x, me.z - slow.z));
  }
  assert.ok(closest > 2.6, `came within ${closest} m`);
  const ahead = (surface(me.x, me.z).s - surface(slow.x, slow.z).s + track.length) % track.length;
  assert.ok(ahead < track.length / 2, 'got past');
});

test('a rival far ahead of the player eases off a little, one far behind tries harder', () => {
  const fullSpeed = (gap) => {
    const driver = createDriver(0.5, 1);
    const car = placeOnTrack(createCar(driver.spec), track, 0);
    for (let i = 0; i < 60 * 8; i++) stepCar(car, driver.drive(car, track, [], gap), 1 / 60, surface);
    return surface(car.x, car.z).s;
  };
  const ahead = fullSpeed(400), level = fullSpeed(0), behind = fullSpeed(-400);
  assert.ok(ahead < level && level < behind, `${ahead} ${level} ${behind}`);
  assert.ok(ahead > level * 0.85 && behind < level * 1.15, 'only a little');
});

test('a rival stuck against the barrier facing the wrong way gets going again', () => {
  const driver = createDriver(0.5, 1);
  const car = placeOnTrack(createCar(driver.spec), track, 200);
  car.heading += Math.PI / 2;                     // nose into the barrier
  const p = track.pointAt(200);
  car.x = p.x - p.tz * 8; car.z = p.z + p.tx * 8;
  const start = surface(car.x, car.z).s;
  for (let i = 0; i < 60 * 10; i++) stepCar(car, driver.drive(car, track, [], 0), 1 / 60, surface);
  assert.ok(surface(car.x, car.z).s - start > 100, `only reached ${surface(car.x, car.z).s - start} m`);
});

test('no rival ever gets a faster car than the player, however far behind it is', () => {
  for (const skill of [0.5, 0.9, 1]) {
    const driver = createDriver(skill, 1), car = createCar(driver.spec);
    placeOnTrack(car, track, 100);
    driver.drive(car, track, [], -5000);
    assert.ok(driver.spec.topSpeed <= SUPERCAR.topSpeed, `top speed ${driver.spec.topSpeed} at skill ${skill}`);
    assert.ok(driver.spec.accel <= SUPERCAR.accel, `accel ${driver.spec.accel} at skill ${skill}`);
  }
});

test('a rival flat out on nitro still gets round a slow car in its lane', () => {
  for (const lane of [-3.4, 0, 3.4]) {
    const driver = createDriver(1, 2), me = createCar(driver.spec), slow = createCar(driver.spec);
    const put = (c, s, lat) => { placeOnTrack(c, track, s); const p = track.pointAt(s); c.x = p.x - p.tz * lat; c.z = p.z + p.tx * lat; };
    put(me, 40, lane);
    put(slow, 190, lane);
    const speed = (c, v) => Object.assign(c, { speed: v, forward: v, vx: Math.sin(c.heading) * v, vz: Math.cos(c.heading) * v });
    speed(me, 95);
    speed(slow, 22);
    let closest = Infinity;
    for (let t = 0; t < 3; t += 1 / 60) {
      stepCar(me, driver.drive(me, track, [slow], 0, 1 / 60), 1 / 60, (x, z) => track.nearest(x, z));
      slow.x += slow.vx / 60;
      slow.z += slow.vz / 60;
      closest = Math.min(closest, Math.hypot(me.x - slow.x, me.z - slow.z));
    }
    assert.ok(closest > 2.6, `came within ${closest} m in lane ${lane}`);
  }
});
