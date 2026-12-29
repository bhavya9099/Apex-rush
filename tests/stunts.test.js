import test from 'node:test';
import assert from 'node:assert/strict';
import { createStunts } from '../src/stunts.js';

const DT = 1 / 60;
// Heading 0 points along +z, and the driver's right is -x.
const car = (over = {}) => ({ x: 0, z: 0, heading: 0, speed: 50, forward: 50, vx: 0, vz: 50, slip: 0, drifting: false, offroad: false, hit: 0, ...over });
const other = (x, z, vz = 25) => ({ x, z, vx: 0, vz });

// Runs `seconds` of play and returns everything earned in it.
function run(stunts, seconds, state) {
  const earned = [];
  for (let t = 0; t < seconds - 1e-9; t += DT) earned.push(...stunts.update({ ...state, dt: DT }));
  return earned;
}

// Drives the player past a car standing `side` metres off.
function pass(stunts, side, over = {}, vz = 25) {
  const me = car(over), them = other(side, 8, vz);
  const earned = [];
  for (let i = 0; i < 80; i++) {
    them.z -= (me.speed - them.vz) * DT;
    earned.push(...stunts.update({ car: me, others: [them], dt: DT }));
  }
  return earned;
}

test('a drift is paid for when it ends, and pays more the longer it lasts', () => {
  const short = createStunts(), long = createStunts();
  const sliding = car({ drifting: true, slip: 0.35, speed: 40 });
  assert.deepEqual(run(short, 1, { car: sliding }), [], 'nothing while still sliding');
  run(long, 2, { car: sliding });
  assert.ok(short.drift > 0);
  const a = run(short, 0.6, { car: car() }), b = run(long, 0.6, { car: car() });
  assert.equal(a.length, 1);
  assert.equal(a[0].kind, 'drift');
  assert.ok(b[0].points > a[0].points * 1.8, `${a[0].points} then ${b[0].points}`);
  assert.equal(short.score, a[0].points);
  assert.equal(short.drift, 0);
});

test('a flick of the tail is not a drift, and a crash loses the one running', () => {
  const flick = createStunts();
  run(flick, 0.1, { car: car({ drifting: true, slip: 0.25, speed: 30 }) });
  assert.deepEqual(run(flick, 1, { car: car() }), []);

  const crash = createStunts();
  run(crash, 2, { car: car({ drifting: true, slip: 0.35, speed: 40 }) });
  const after = run(crash, 1, { car: car({ hit: 0.6 }) });
  assert.deepEqual(after, []);
  assert.equal(crash.score, 0);
});

test('passing close to a car without touching it is a near miss', () => {
  const stunts = createStunts();
  const earned = pass(stunts, 3.1);
  assert.deepEqual(earned.map((e) => e.kind), ['near']);
  assert.ok(earned[0].nitro > 0);
  assert.equal(stunts.stats.near, 1);
});

test('a wide pass, a pass at walking pace and a bump are not near misses', () => {
  assert.deepEqual(pass(createStunts(), 6.5), []);
  assert.deepEqual(pass(createStunts(), 3.1, { speed: 12, forward: 12, vz: 12 }, 0), []);
  assert.deepEqual(pass(createStunts(), 3.1, { hit: 0.4 }), []);
});

test('a car that is moved somewhere else is not passed', () => {
  const stunts = createStunts(), me = car(), them = other(3, 60);
  stunts.update({ car: me, others: [them], dt: DT });
  me.z = 120;                                    // set down well past it
  assert.deepEqual(stunts.update({ car: me, others: [them], dt: DT }), []);
});

test('each place gained is paid once, however often it is lost and won again', () => {
  const stunts = createStunts();
  const at = (place) => stunts.update({ car: car(), place, dt: DT });
  assert.deepEqual(at(6), [], 'the grid is not an overtake');
  assert.deepEqual(at(5).map((e) => e.kind), ['overtake']);
  assert.deepEqual(at(6), []);
  assert.deepEqual(at(5), []);
  assert.deepEqual(at(3).map((e) => e.kind), ['overtake']);
  assert.equal(stunts.stats.overtakes, 3, 'two places at once count as two');
});

test('stunts close together build a combo that runs out', () => {
  const stunts = createStunts();
  const [first] = pass(stunts, 3.1), [second] = pass(stunts, 3.1);
  assert.equal(first.combo, 1);
  assert.equal(second.combo, 2);
  assert.equal(second.points, first.points * 2);
  run(stunts, 5, { car: car() });
  assert.equal(pass(stunts, 3.1)[0].combo, 1);
});

test('a crash ends the combo', () => {
  const stunts = createStunts();
  pass(stunts, 3.1);
  stunts.update({ car: car({ hit: 0.6 }), dt: DT });
  run(stunts, 0.5, { car: car() });
  assert.equal(pass(stunts, 3.1)[0].combo, 1);
});

test('reaching 300 km/h is marked once, and the best speed is kept', () => {
  const stunts = createStunts();
  const fast = car({ speed: 86, forward: 86, vz: 86 });
  assert.deepEqual(run(stunts, 1, { car: fast }).map((e) => e.kind), ['speed']);
  run(stunts, 1, { car: car() });
  assert.deepEqual(run(stunts, 1, { car: fast }), []);
  assert.equal(stunts.stats.top, Math.round(86 * 3.6));
});

test('putting the car back on the road loses the running drift', () => {
  const stunts = createStunts();
  run(stunts, 2, { car: car({ drifting: true, slip: 0.35, speed: 40 }) });
  stunts.interrupt();
  assert.equal(stunts.drift, 0);
  assert.deepEqual(run(stunts, 1, { car: car() }), []);
});

test('the drift counter appears only once the drift is worth paying for', () => {
  const stunts = createStunts(), sliding = car({ drifting: true, slip: 0.35, speed: 40 });
  run(stunts, 0.5, { car: sliding });              // about 60 points, under the least that is paid
  assert.equal(stunts.drift, 0);
  run(stunts, 0.6, { car: sliding });
  assert.ok(stunts.drift >= 100, `${stunts.drift}`);
});
