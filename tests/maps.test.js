import test from 'node:test';
import assert from 'node:assert/strict';
import { MAPS, mapById } from '../src/maps.js';
import { createTrack } from '../src/track.js';
import { createDriver } from '../src/ai.js';
import { createCar, stepCar, placeOnTrack } from '../src/physics.js';

test('there are three maps: the coast, one in snow and one in rain', () => {
  assert.deepEqual(MAPS.map((m) => m.id), ['coast', 'snow', 'rain']);
  assert.equal(mapById('coast').hold, 1);
  assert.ok(mapById('snow').hold < mapById('rain').hold && mapById('rain').hold < 1, 'snow is the most slippery');
  assert.equal(new Set(MAPS.map((m) => m.name)).size, 3);
});

for (const map of MAPS) {
  const track = createTrack(map.points);

  test(`${map.id}: the road is a sound loop with a straight start`, () => {
    assert.ok(track.length > 3500 && track.length < 4500, `length ${track.length}`);
    assert.ok(Math.max(...track.samples.map((p) => Math.abs(p.curv))) < 1 / 35, 'no bend tighter than 35 m');
    for (let s = -40; s < 120; s += 4) assert.ok(Math.abs(track.pointAt(s).curv) < 1 / 150, `start bends at ${s}`);
    for (const p of track.samples) {
      assert.ok(p.y > 2, 'above the water');
      assert.ok(Math.abs(p.x) < 560 && Math.abs(p.z) < 560, 'inside the ring of mountains');
    }
    // Two stretches of road never run so close that their land and rails would collide.
    for (let i = 0; i < track.samples.length; i += 3) {
      for (let j = i + 3; j < track.samples.length; j += 3) {
        const a = track.samples[i], b = track.samples[j], along = Math.min(b.s - a.s, track.length - (b.s - a.s));
        if (along > 160) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 100, `road at ${a.s | 0} meets ${b.s | 0}`);
      }
    }
  });

  test(`${map.id}: rivals of every skill get round without hitting the barrier`, () => {
    const surface = (x, z) => Object.assign(track.nearest(x, z), { hold: map.hold });
    for (const skill of [0.4, 0.7, 1]) {
      const driver = createDriver(skill, 3, map.hold), car = createCar(driver.spec);
      placeOnTrack(car, track, 0);
      let travel = 0, last = 0, t = 0, hits = 0, was = false;
      for (; travel < track.length && t < 120; t += 1 / 60) {
        stepCar(car, driver.drive(car, track, [], 0, 1 / 60), 1 / 60, surface);
        const s = track.nearest(car.x, car.z).s, d = s - last;
        travel += d - Math.round(d / track.length) * track.length;
        last = s;
        const hit = car.hit > 0.1;
        if (hit && !was) hits++;
        was = hit;
      }
      assert.equal(hits, 0, `skill ${skill} hit the barrier ${hits} times`);
      assert.ok(t < 100, `skill ${skill} took ${t.toFixed(1)} s`);
    }
  });
}
