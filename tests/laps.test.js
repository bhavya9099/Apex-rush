import test from 'node:test';
import assert from 'node:assert/strict';
import { createLapTimer } from '../src/laps.js';

const L = 1000, LINE = 16;
// Moves the car along the loop in 5 m hops, `dt` seconds each.
function drive(timer, from, metres, dt = 0.1) {
  let s = from;
  for (let left = Math.abs(metres); left > 0; left -= 5) {
    s = (s + Math.sign(metres) * Math.min(5, left) + L) % L;
    timer.update(s, dt);
  }
  return s;
}

test('a car behind the line is on lap 1 with no time until it crosses', () => {
  const timer = createLapTimer(L, LINE);
  timer.start(6);
  assert.equal(timer.lap, 1);
  assert.equal(timer.lapTime, null);
  drive(timer, 6, 30);
  assert.equal(timer.lap, 1);
  assert.ok(timer.lapTime > 0);
});

test('a full loop records the time and starts lap 2', () => {
  const timer = createLapTimer(L, LINE);
  timer.start(6);
  drive(timer, 6, 10 + L);
  assert.equal(timer.lap, 2);
  assert.ok(Math.abs(timer.best - 20) < 0.3, `best ${timer.best}`);   // 200 hops of 0.1 s
  assert.ok(timer.lapTime < 0.2);
});

test('rolling back over the line and forward again does not count a lap', () => {
  const timer = createLapTimer(L, LINE);
  timer.start(6);
  let s = drive(timer, 6, 40);
  s = drive(timer, s, -80);
  drive(timer, s, 80);
  assert.equal(timer.lap, 1);
  assert.equal(timer.best, null);
});

test('driving the wrong way is flagged, and clears after turning round', () => {
  const timer = createLapTimer(L, LINE);
  timer.start(300);
  const s = drive(timer, 300, -60);
  assert.equal(timer.wrongWay, true);
  drive(timer, s, 40);
  assert.equal(timer.wrongWay, false);
});

test('putting the car back on the road clears the wrong-way warning at once', () => {
  const timer = createLapTimer(L, LINE);
  timer.start(6);
  let s = drive(timer, 6, 300);
  s = drive(timer, s, -60);
  const lapTime = timer.lapTime;
  timer.turnedRound();
  assert.equal(timer.wrongWay, false);
  assert.equal(timer.lapTime, lapTime);
  drive(timer, s, 5);
  assert.equal(timer.wrongWay, false);
});
