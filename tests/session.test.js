import test from 'node:test';
import assert from 'node:assert/strict';
import { createSession } from '../src/session.js';
import { createDriver } from '../src/ai.js';
import { createCar, placeOnTrack, SUPERCAR } from '../src/physics.js';
import { createTrack, COAST_POINTS, ROAD_HALF } from '../src/track.js';
import { LEVELS } from '../src/levels.js';

const track = createTrack(COAST_POINTS), DT = 1 / 60;
const IDLE = { throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false };
const GAS = { ...IDLE, throttle: 1 };

// Drives the player's car well, so a race can be run to its end.
function runToEnd(session, player, limit = 600) {
  const me = createDriver(1, 9), events = [];
  for (let t = 0; t < limit && !session.race.result; t += DT) {
    const controls = me.drive(player, track, session.cars.slice(1), 0, DT);
    events.push(...session.step(controls, DT));
  }
  return events;
}

test('nobody moves during the count of three, then everyone goes', () => {
  const player = createCar(SUPERCAR), session = createSession(LEVELS[0], track, player, 16);
  assert.equal(session.cars.length, LEVELS[0].rivals + 1);
  assert.equal(session.cars[0], player);
  const start = session.cars.map((c) => [c.x, c.z]), events = [];
  for (let t = 0; t < 2.9; t += DT) events.push(...session.step(GAS, DT));
  session.cars.forEach((c, i) => assert.deepEqual([c.x, c.z], start[i]));
  for (let t = 0; t < 2; t += DT) events.push(...session.step(GAS, DT));
  session.cars.forEach((c) => assert.ok(c.speed > 5, `speed ${c.speed}`));
  assert.equal(events.filter((e) => e.type === 'go').length, 1);
});

test('a new race puts a car that was moving back on the grid at rest', () => {
  const player = createCar(SUPERCAR);
  placeOnTrack(player, track, 900);
  Object.assign(player, { vx: 30, vz: 30, speed: 42, nitro: 0.1, steer: 1 });
  const session = createSession(LEVELS[0], track, player, 16);
  assert.equal(player.speed, 0);
  assert.equal(player.vx, 0);
  assert.equal(player.nitro, 1);
  assert.equal(player.steer, 0);
  const at = track.nearest(player.x, player.z);
  assert.ok(Math.abs(at.s - session.race.grid[0].s) < 2);
  assert.ok(Math.abs(Math.abs(at.lateral) - 3.2) < 0.3);
});

test('a race can be run to the flag, and says so once', () => {
  const player = createCar(SUPERCAR), session = createSession(LEVELS[0], track, player, 16);
  const events = runToEnd(session, player);
  assert.equal(events.filter((e) => e.type === 'finish').length, 1);
  assert.ok(session.race.result.passed);
});

test('after the player finishes, the car drives itself on without crashing', () => {
  const player = createCar(SUPERCAR), session = createSession(LEVELS[0], track, player, 16);
  runToEnd(session, player);
  const before = session.race.progress(0), placed = session.race.result.place;
  let worst = 0;
  player.nitro = 1;
  for (let t = 0; t < 12; t += DT) {
    session.step(IDLE, DT);
    assert.equal(player.boosting, false, 'no nitro once the race is over');
    worst = Math.max(worst, Math.abs(track.nearest(player.x, player.z).lateral));
  }
  assert.ok(player.speed > 15, `speed ${player.speed}`);
  assert.ok(worst < ROAD_HALF + 1.5, `lateral ${worst}`);
  assert.equal(session.race.result.place, placed);
  assert.ok(session.race.progress(0) >= before);
});

test('a car that is knocked out is announced and then left where it is', () => {
  const level = LEVELS.find((l) => l.type === 'knockout');
  const player = createCar(SUPERCAR), session = createSession(level, track, player, 16);
  const events = runToEnd(session, player);
  const gone = events.filter((e) => e.type === 'knockout');
  assert.ok(gone.length >= 1);
  const { index } = gone[0];
  const at = [session.cars[index].x, session.cars[index].z];
  for (let t = 0; t < 1; t += DT) session.step(IDLE, DT);
  assert.deepEqual([session.cars[index].x, session.cars[index].z], at);
  assert.ok(session.race.out(index));
});

test('a long stall does not throw the cars through each other or off the road', () => {
  const player = createCar(SUPERCAR), session = createSession(LEVELS[4], track, player, 16);
  for (let t = 0; t < 8; t += DT) session.step(GAS, DT);
  for (let i = 0; i < 20; i++) session.step(GAS, 2);
  for (const car of session.cars) {
    assert.ok(Number.isFinite(car.x) && Number.isFinite(car.z));
    assert.ok(Math.abs(track.nearest(car.x, car.z).lateral) < 11.3);
  }
});

test('a knocked-out player is not left standing in the road: the car drives on by itself', () => {
  const level = LEVELS.find((l) => l.type === 'knockout');
  const player = createCar(SUPERCAR), session = createSession(level, track, player, 16);
  for (let t = 0; t < 200 && !session.race.result; t += DT) session.step(IDLE, DT);
  assert.ok(session.race.result.knockedOut);
  for (let t = 0; t < 6; t += DT) session.step(IDLE, DT);
  assert.ok(player.speed > 15, `speed ${player.speed}`);
});

const past = (session) => { for (let t = 0; t < 3.1; t += DT) session.step(IDLE, DT); };
const withRule = (rule) => LEVELS.find((l) => l.type === 'race' && rule(l));

// Throws the player's car at the barrier.
function ram(session, player, s) {
  const p = track.pointAt(s), heading = Math.atan2(p.tx, p.tz) - 0.8;   // turned toward the right-hand rail
  Object.assign(player, { x: p.x - p.tz * 8, z: p.z + p.tx * 8, heading, speed: 30, vx: Math.sin(heading) * 30, vz: Math.cos(heading) * 30 });
  const events = [];
  for (let t = 0; t < 1.6; t += DT) events.push(...session.step(IDLE, DT));
  return events;
}

test('a level with no nitro gives it to nobody', () => {
  const player = createCar(SUPERCAR), session = createSession(withRule((l) => l.noNitro), track, player, 16);
  past(session);
  for (let t = 0; t < 12; t += DT) {
    session.step({ ...GAS, nitro: true }, DT);
    assert.ok(session.cars.every((c) => !c.boosting));
  }
});

test('traffic is on the road, clear of the grid, drives slowly in its lane and is not placed', () => {
  const level = withRule((l) => l.traffic > 0);
  const player = createCar(SUPERCAR), session = createSession(level, track, player, 16);
  assert.equal(session.traffic.length, level.traffic);
  assert.equal(session.cars.length, level.rivals + 1);
  for (const t of session.traffic) {
    for (const c of session.cars) assert.ok(Math.hypot(t.x - c.x, t.z - c.z) > 120, 'nothing parked at the start');
  }
  const before = session.traffic.map((t) => [t.x, t.z]);
  past(session);
  for (let t = 0; t < 8; t += DT) session.step(IDLE, DT);
  session.traffic.forEach((t, i) => {
    const at = track.nearest(t.x, t.z);
    assert.ok(t.speed > 15 && t.speed < 35, `speed ${t.speed}`);
    assert.ok(Math.abs(at.lateral) > 1.5 && Math.abs(at.lateral) < 5.5, `lateral ${at.lateral}`);
    assert.ok(Math.hypot(t.x - before[i][0], t.z - before[i][1]) > 80, 'it moves along');
  });
});

test('one crash is counted once, and one too many wrecks the car', () => {
  const level = withRule((l) => l.hits != null);
  const player = createCar(SUPERCAR), session = createSession(level, track, player, 16);
  past(session);
  assert.equal(session.crashes.left, level.hits);
  const first = ram(session, player, 600);
  assert.deepEqual(first.filter((e) => e.type === 'crash').map((e) => e.left), [level.hits - 1]);
  const rest = [];
  for (let k = 0; k < level.hits; k++) rest.push(...ram(session, player, 700 + k * 100));
  assert.equal(session.race.result.failed, 'wrecked');
  assert.equal(rest.filter((e) => e.type === 'finish').length, 1);
});

test('a level without a crash limit forgives any number', () => {
  const player = createCar(SUPERCAR), session = createSession(withRule((l) => l.hits == null), track, player, 16);
  past(session);
  for (let k = 0; k < 8; k++) ram(session, player, 600 + k * 100);
  assert.equal(session.race.result, null);
  assert.equal(session.crashes.left, null);
});

// Jams a car against the left-hand rail, facing back down the road and still rolling: it can grind along like
// that for ever, too fast to count as stuck.
function jam(car, s) {
  const p = track.pointAt(s), heading = Math.atan2(p.tx, p.tz) + 2.4;
  Object.assign(car, { x: p.x + p.tz * 9.6, z: p.z - p.tx * 9.6, heading, speed: 9, vx: Math.sin(heading) * 9, vz: Math.cos(heading) * 9 });
}
const facing = (car) => { const at = track.nearest(car.x, car.z); return Math.sin(car.heading) * at.tx + Math.cos(car.heading) * at.tz; };

test('a car facing the wrong way when the race ends is put right and drives on', () => {
  const player = createCar(SUPERCAR), session = createSession(LEVELS[0], track, player, 16);
  past(session);
  for (let t = 0; t < 4; t += DT) session.step(GAS, DT);
  jam(player, 300);
  session.race.fail('time');
  for (let t = 0; t < 5; t += DT) session.step(IDLE, DT);
  assert.ok(facing(player) > 0.7, `facing ${facing(player)}`);
  assert.ok(player.speed > 15, `speed ${player.speed}`);
});

test('a rival grinding backwards along the rail, out of sight, is turned round', () => {
  const player = createCar(SUPERCAR), session = createSession(LEVELS[0], track, player, 16);
  past(session);
  for (let t = 0; t < 8; t += DT) session.step(IDLE, DT);
  const rival = session.cars[1];
  assert.ok(Math.hypot(rival.x - player.x, rival.z - player.z) > 100);
  jam(rival, track.nearest(rival.x, rival.z).s);
  for (let t = 0; t < 5; t += DT) session.step(IDLE, DT);
  assert.ok(facing(rival) > 0.7, `facing ${facing(rival)}`);
});
