import test from 'node:test';
import assert from 'node:assert/strict';
import { SUPERCAR, createCar, stepCar, gearAndRpm, placeOnTrack } from '../src/physics.js';
import { createTrack, COAST_POINTS, LIMIT, RAIL } from '../src/track.js';

const open = () => ({ y: 0, lateral: 0, rx: -1, rz: 0 });
const straight = (x) => ({ y: 0, lateral: -x, rx: -1, rz: 0 });   // road along +z, barrier at |x| = LIMIT
const idle = { throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false };
const gas = { ...idle, throttle: 1 };
const run = (car, input, seconds, surface = open, each) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) { stepCar(car, input, 1 / 60, surface); each?.(i / 60); }
  return car;
};
const at = (speed) => Object.assign(createCar(SUPERCAR), { vz: speed });

test('supercar numbers', () => assert.deepEqual(SUPERCAR, { topSpeed: 83, accel: 11, grip: 9, nitroSeconds: 4 }));

test('0 to 100 km/h takes 2.2 to 3.5 s', () => {
  const car = createCar(SUPERCAR); let t = 0;
  while (car.speed < 27.8 && t < 10) { stepCar(car, gas, 1 / 60, open); t += 1 / 60; }
  assert.ok(t > 2.2 && t < 3.5, `${t}`);
});

test('full throttle reaches top speed and never passes it', () => {
  const car = run(createCar(SUPERCAR), gas, 40, open, () => {});
  assert.ok(car.speed <= 83.001 && car.speed >= 83 * 0.98, `${car.speed}`);
});

test('nitro goes past top speed, lasts 4 s, and an empty tank gives nothing', () => {
  let peak = 0, boosted = 0; const car = at(83);
  run(car, { ...gas, nitro: true }, 6, open, () => { peak = Math.max(peak, car.speed); if (car.boosting) boosted += 1 / 60; });
  assert.ok(peak > 91.3, `peak ${peak}`);
  assert.ok(Math.abs(boosted - 4) <= 0.2, `boosted ${boosted}`);
  const dry = Object.assign(at(83), { nitro: 0 });
  run(dry, { ...gas, nitro: true }, 2);
  assert.ok(dry.speed <= 83.001);
});

test('steering right from heading 0 turns toward -x, and not at standstill', () => {
  const car = run(at(20), { ...gas, steer: 1 }, 1);
  assert.ok(car.x < -2, `${car.x}`);
  assert.equal(run(createCar(SUPERCAR), { ...idle, steer: 1 }, 1).heading, 0);
});

test('handbrake starts a drift and drifting fills nitro', () => {
  const car = Object.assign(at(30), { nitro: 0.5 }); let slip = 0;
  run(car, { ...gas, steer: 1, handbrake: true }, 1, open, () => { slip = Math.max(slip, Math.abs(car.slip)); });
  assert.ok(slip > 0.2, `slip ${slip}`);
  assert.ok(car.nitro > 0.55, `nitro ${car.nitro}`);
});

test('brake stops from 50 m/s within 4 s, then reverses slowly', () => {
  const car = run(at(50), { ...idle, brake: 1 }, 4);
  assert.ok(car.forward < 0.6, `${car.forward}`);
  run(car, { ...idle, brake: 1 }, 5);
  assert.ok(car.forward < -3 && car.forward >= -8.001, `${car.forward}`);
});

test('long frame: a 3 second gap moves the car no further than 0.1 s of travel', () => {
  const car = at(50);
  stepCar(car, gas, 3, open);
  assert.ok(car.z > 3 && car.z < 5.6, `${car.z}`);
});

test('barrier: the car cannot leave the road corridor', () => {
  const car = Object.assign(createCar(SUPERCAR), { heading: 0.6, vx: 25 * Math.sin(0.6), vz: 25 * Math.cos(0.6) });
  run(car, gas, 6, straight, () => assert.ok(Math.abs(car.x) <= LIMIT + 1e-6, `${car.x}`));
  assert.ok(Number.isFinite(car.speed) && car.z > 100, `${car.z}`);
});

test('reset puts the car on the road facing forward and stopped', () => {
  const track = createTrack(COAST_POINTS), car = at(40);
  placeOnTrack(car, track, 700);
  const p = track.pointAt(700);
  assert.ok(Math.hypot(car.x - p.x, car.z - p.z) < 0.01);
  assert.ok(Math.abs(Math.sin(car.heading) - p.tx) < 1e-6 && Math.abs(Math.cos(car.heading) - p.tz) < 1e-6);
  assert.equal(car.speed, 0); assert.equal(car.vx, 0); assert.equal(car.vz, 0);
});

test('gears only go up as speed rises and rpm stays in range', () => {
  let last = 1;
  for (let v = 0; v <= 100; v += 0.5) {
    const { gear, rpm } = gearAndRpm(v);
    assert.ok(gear >= last && gear <= 6 && rpm >= 0.15 && rpm <= 1, `${v}: ${gear} ${rpm}`);
    last = gear;
  }
  assert.equal(last, 6);
});

test('gas after reversing stops the backwards roll and drives forward within about a second', () => {
  const car = run(createCar(SUPERCAR), { ...idle, brake: 1 }, 3);
  assert.ok(car.forward < -6, `${car.forward}`);
  run(car, gas, 1.2);
  assert.ok(car.forward > 3, `${car.forward}`);
});

test('a head-on hit with the gas held does not leave the car sliding backwards', () => {
  const car = Object.assign(createCar(SUPERCAR), { heading: Math.PI / 2, vx: 60 });
  run(car, gas, 1.2, straight);                       // hits at about 0.17 s and bounces off
  assert.ok(car.forward > -1, `still going backwards at ${car.forward}`);
  assert.ok(car.x > -5, `slid across the whole road to ${car.x}`);
});

test('the whole car stays inside the guard rail, whichever way it points', () => {
  for (const heading of [0.05, 0.5, 1.0, Math.PI / 2, 2.6]) {
    const car = Object.assign(createCar(SUPERCAR), { x: 8, heading, vx: 30 * Math.sin(heading), vz: 30 * Math.cos(heading) });
    run(car, gas, 3, straight, () => {
      const reach = Math.abs(car.x) + Math.abs(Math.sin(car.heading)) * 2.42 + Math.abs(Math.cos(car.heading)) * 1.18;   // the car model: nose 2.42 m ahead, 1.18 m half wide
      assert.ok(reach <= RAIL + 0.05, `heading ${heading}: reaches ${reach}`);
    });
  }
});

test('rolling backwards shows R, not a forward gear', () => {
  assert.equal(gearAndRpm(-5).gear, 'R');
  assert.equal(gearAndRpm(0).gear, 1);
  assert.equal(gearAndRpm(-0.2).gear, 1);        // a twitch at standstill is not reverse
});

// `hold` is how much the road can be gripped: 1 dry, less in rain and snow.
const slippery = () => ({ y: 0, lateral: 0, rx: -1, rz: 0, hold: 0.7 });

test('on a slippery road a car takes longer to stop', () => {
  const distance = (surface) => {
    const car = at(50);
    let i = 0;
    do stepCar(car, { ...idle, brake: 1 }, 1 / 120, surface); while (car.forward > 0.5 && ++i < 900);
    return car.z;
  };
  assert.ok(distance(slippery) > distance(open) * 1.25, `${distance(slippery)} vs ${distance(open)}`);
});

test('on a slippery road a car runs wider through a bend', () => {
  const turn = (surface) => run(at(40), { ...gas, steer: 1 }, 1, surface);
  const dry = turn(open), wet = turn(slippery);
  // Positive steer turns right, which from heading 0 is toward -x: running wide means getting less far that way.
  assert.ok(wet.x > dry.x + 0.5, `${wet.x} vs ${dry.x}`);
});

test('steering left and right at speed never pushes the car past top speed', () => {
  const car = at(83); let peak = 0;
  for (let i = 0; i < 60 * 30; i++) {
    stepCar(car, { ...gas, steer: Math.floor(i / 12) % 2 ? 1 : -1 }, 1 / 60, open);
    peak = Math.max(peak, car.speed);
  }
  assert.ok(peak <= 83.5, `peaked at ${(peak * 3.6).toFixed(0)} km/h`);
});

test('holding a turn at top speed never pushes the car past top speed', () => {
  const car = at(83); let peak = 0;
  for (let i = 0; i < 60 * 12; i++) {
    stepCar(car, { ...gas, steer: 1 }, 1 / 60, open);
    peak = Math.max(peak, car.speed);
  }
  assert.ok(peak <= 83.5, `peaked at ${(peak * 3.6).toFixed(0)} km/h`);
});
