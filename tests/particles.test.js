import test from 'node:test';
import assert from 'node:assert/strict';
import { createSparkSim, strike } from '../src/particles.js';

const all = (sim) => { const out = []; sim.each((s) => out.push(s)); return out; };

test('a spark falls, bounces off the road and then dies', () => {
  const sim = createSparkSim(4);
  sim.emit(0, 1, 0, 3, 0, 0, 0.8);
  let lowest = 9, rose = false, before = 1;
  for (let i = 0; i < 60; i++) {
    sim.update(1 / 100, 0);
    const [s] = all(sim);
    lowest = Math.min(lowest, s.y);
    if (s.y > before) rose = true;
    before = s.y;
  }
  assert.ok(lowest >= 0, `went through the road to ${lowest}`);
  assert.ok(rose, 'never bounced');
  for (let i = 0; i < 30; i++) sim.update(1 / 100, 0);
  assert.equal(all(sim).length, 0);
});

test('when every spark is in flight the oldest is used again', () => {
  const sim = createSparkSim(3);
  for (let i = 1; i <= 4; i++) sim.emit(i, 1, 0, 0, 0, 0, 1);
  assert.deepEqual(all(sim).map((s) => s.x).sort(), [2, 3, 4]);
});

test('hitting the rail throws a burst from the side that touched', () => {
  const left = strike({ speed: 40, hit: 0.6 }, 0, -9.9, 1 / 60);
  assert.equal(left.side, -1);
  assert.ok(left.count >= 30, `only ${left.count}`);
  assert.equal(strike({ speed: 40, hit: 0.6 }, 0, 9.9, 1 / 60).side, 1);
});

test('running into another car in the middle of the road throws a burst with no rail side', () => {
  const bump = strike({ speed: 30, hit: 0.5 }, 0.05, 1.5, 1 / 60);
  assert.equal(bump.side, 0);
  assert.ok(bump.count > 0);
});

test('scraping along the rail keeps a steady shower, whatever the frame rate', () => {
  const at = (dt) => strike({ speed: 30, hit: 0.02 }, 0.02, 9.95, dt).count / dt;
  assert.ok(at(1 / 60) > 40);
  assert.ok(Math.abs(at(1 / 60) - at(1 / 144)) < 1e-9);
});

test('the middle of the road, a car at rest and a knock already counted throw nothing', () => {
  assert.equal(strike({ speed: 60, hit: 0 }, 0, 2, 1 / 60).count, 0);
  assert.equal(strike({ speed: 1, hit: 0 }, 0, 9.95, 1 / 60).count, 0);
  assert.equal(strike({ speed: 30, hit: 0.3 }, 0.33, 2, 1 / 60).count, 0);
});
