import test from 'node:test';
import assert from 'node:assert/strict';
import { SUPERCAR, createCar, collideCars } from '../src/physics.js';

// heading 0 points along +z
const car = (x, z, speed = 0, heading = 0) => Object.assign(createCar(SUPERCAR), {
  x, z, heading, speed, vx: Math.sin(heading) * speed, vz: Math.cos(heading) * speed,
});
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

test('cars that overlap are pushed apart until they no longer do', () => {
  const a = car(0, 0), b = car(1.2, 0);
  for (let i = 0; i < 4; i++) collideCars([a, b]);
  assert.ok(gap(a, b) >= 2.3, `${gap(a, b)}`);
  assert.ok(Math.abs(a.x + b.x - 1.2) < 1e-9, 'both give way equally');
});

test('running into the back of a car shoves it forward and slows the one behind', () => {
  const behind = car(0, 0, 40), ahead = car(0, 4.3, 20);
  collideCars([behind, ahead]);
  assert.ok(behind.vz < 40 && ahead.vz > 20, `${behind.vz} ${ahead.vz}`);
  assert.ok(Math.abs(behind.vz + ahead.vz - 60) < 1e-9, 'no speed appears from nowhere');
  assert.ok(behind.hit > 0 && ahead.hit > 0, 'both feel it');
});

test('cars already moving apart keep their speeds', () => {
  const a = car(0, 0, 10), b = car(0, 4.3, 30);
  collideCars([a, b]);
  assert.equal(a.vz, 10);
  assert.equal(b.vz, 30);
});

test('cars with room between them are left alone', () => {
  const a = car(0, 0, 30), b = car(3, 0, 10), c = car(0, 8, 0);
  collideCars([a, b, c]);
  assert.deepEqual([a.x, a.z, b.x, b.z, c.z, a.vz, b.vz], [0, 0, 3, 0, 8, 30, 10]);
});

test('two cars exactly on top of each other still come apart', () => {
  const a = car(5, 5), b = car(5, 5);
  for (let i = 0; i < 6; i++) collideCars([a, b]);
  assert.ok(gap(a, b) > 2, `${gap(a, b)}`);
  assert.ok(Number.isFinite(a.x + a.z + b.x + b.z));
});

test('the blame for a crash goes to the car that did the hitting', () => {
  const behind = car(0, 0, 40), ahead = car(0, 4.3, 20);
  collideCars([behind, ahead]);
  assert.ok(behind.blame > 0.2, `${behind.blame}`);
  assert.equal(ahead.blame, 0);
});

test('running into the guard rail is the driver\'s own fault', async () => {
  const { stepCar } = await import('../src/physics.js');
  const wall = (x) => ({ y: 0, lateral: -x, rx: -1, rz: 0 });
  const c = car(9.5, 0, 30, Math.PI / 4);
  let worst = 0;
  for (let i = 0; i < 30; i++) worst = Math.max(worst, stepCar(c, { throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: false }, 1 / 60, wall).blame);
  assert.ok(worst > 0.4, `${worst}`);
});

test('rubbing between racers is not a crash, but the same knock against traffic is', () => {
  const knock = (speed, traffic) => {
    const behind = car(0, 0, speed), ahead = Object.assign(car(0, 4.3, 30), { traffic });
    collideCars([behind, ahead]);
    return behind.blame;
  };
  assert.ok(knock(36, false) < 0.2, 'a nudge in the pack');
  assert.ok(knock(36, true) > 0.2, 'the same into traffic');
  assert.ok(knock(50, false) > 0.2, 'a real shunt still counts');
});

const quiet = { throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false };
const rail = (x) => ({ y: 0, lateral: -x, rx: -1, rz: 0 });

test('a car that has just been rammed is not blamed for what it is then knocked into', () => {
  const rival = car(0, 0, 55), me = car(0, 4.3, 22), slow = Object.assign(car(0, 12, 20), { traffic: true });
  collideCars([rival, me]);
  me.z = slow.z - 4.3;                         // and on into the slow car ahead
  collideCars([me, slow]);
  assert.equal(me.blame, 0);
});

test('nor for the rail it is shoved into, though two seconds later it is its own fault again', async () => {
  const { stepCar } = await import('../src/physics.js');
  const me = car(0, 0, 30), rival = car(-2.2, 0, 30);
  rival.vx = 12;                               // swipes across into me, toward +x
  collideCars([me, rival]);
  Object.assign(me, { x: 9.9, vx: 12 });
  stepCar(me, quiet, 1 / 30, rail);
  assert.equal(me.blame, 0);
  for (let i = 0; i < 25; i++) stepCar(Object.assign(me, { x: 0, vx: 0 }), quiet, 0.1, rail);
  Object.assign(me, { x: 9.9, vx: 12 });
  stepCar(me, quiet, 1 / 30, rail);
  assert.ok(me.blame > 0.2, `${me.blame}`);
});

test('a light brush along the rail is not a crash', async () => {
  const { stepCar } = await import('../src/physics.js');
  const blamed = (into) => {
    const me = Object.assign(car(9.99, 0, 50), { vx: into });
    stepCar(me, quiet, 1 / 120, rail);
    return me.blame;
  };
  assert.ok(blamed(4.5) <= 0.2, `${blamed(4.5)}`);
  assert.ok(blamed(9) > 0.2, `${blamed(9)}`);
});
