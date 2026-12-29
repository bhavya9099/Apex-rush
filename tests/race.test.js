import test from 'node:test';
import assert from 'node:assert/strict';
import { createRace } from '../src/race.js';
import { createTrack, COAST_POINTS } from '../src/track.js';

const track = createTrack(COAST_POINTS), LINE = 16;
const level = (over) => ({ id: 1, chapter: 0, type: 'race', laps: 1, rivals: 3, skill: 0, need: 3, ...over });

// Stands each car `metres` of road further on than it was, in small steps as a frame loop would.
function rig(over) {
  const race = createRace(level(over), track, LINE);
  const at = race.grid.map((g) => g.s);
  const move = (speeds, seconds) => {
    for (let t = 0; t < seconds - 1e-9; t += 0.1) {
      speeds.forEach((v, i) => { at[i] += v * 0.1; });
      race.update(at.map((s) => ((s % track.length) + track.length) % track.length), 0.1);
    }
  };
  const go = () => move(at.map(() => 0), 3.1);
  return { race, at, move, go };
}

test('the grid stands behind the line, two abreast, with the player last', () => {
  const { grid } = createRace(level({ rivals: 5 }), track, LINE);
  assert.equal(grid.length, 6);
  for (const slot of grid) {
    const behind = (LINE - slot.s + track.length) % track.length;
    assert.ok(behind > 2 && behind < 45, `${behind} m behind`);
    assert.ok(Math.abs(slot.lateral) > 1.5 && Math.abs(slot.lateral) < 5);
  }
  const back = (s) => (LINE - s + track.length) % track.length;
  assert.ok(grid.slice(1).every((g) => back(g.s) < back(grid[0].s)), 'entrant 0 is the player, at the back');
  for (let i = 0; i < grid.length; i++) {
    for (let j = i + 1; j < grid.length; j++) {
      assert.ok(Math.hypot(back(grid[i].s) - back(grid[j].s), grid[i].lateral - grid[j].lateral) > 5, `${i} and ${j} too close`);
    }
  }
});

test('nobody is off before the count of three ends', () => {
  const { race, move } = rig();
  assert.equal(race.phase, 'countdown');
  assert.equal(race.count, 3);
  move([0, 0, 0, 0], 1.5);
  assert.equal(race.count, 2);
  assert.equal(race.phase, 'countdown');
  move([0, 0, 0, 0], 1.6);
  assert.equal(race.phase, 'racing');
  assert.equal(race.count, 0);
});

test('places follow who has got furthest', () => {
  const { race, move, go } = rig();
  go();
  move([50, 30, 20, 10], 3);
  assert.equal(race.place(0), 1);
  assert.deepEqual(race.order(), [0, 1, 2, 3]);
});

test('the race is won by crossing the line after the last lap, and the result gives place, time and stars', () => {
  const { race, move, go } = rig({ laps: 2 });
  go();
  move([80, 40, 35, 30], (track.length + 100) / 80);
  assert.equal(race.lap(0), 2);
  assert.equal(race.result, null);
  move([80, 40, 35, 30], (track.length + 20) / 80);
  assert.equal(race.phase, 'done');
  assert.equal(race.result.place, 1);
  assert.equal(race.result.stars, 3);
  assert.equal(race.result.passed, true);
  assert.ok(Math.abs(race.result.time - (2 * track.length + 40) / 80) < 3, `${race.result.time}`);
});

test('finishing behind the pass mark fails the level', () => {
  const { race, move, go } = rig();
  go();
  move([20, 60, 55, 50], (track.length + 80) / 20);
  assert.equal(race.result.place, 4);
  assert.equal(race.result.passed, false);
  assert.equal(race.result.stars, 0);
});

test('crossing the line backwards and forwards again does not count a lap', () => {
  const { race, move, go } = rig();
  go();
  move([-60, 0, 0, 0], 2);
  move([60, 0, 0, 0], 4);
  assert.equal(race.lap(0), 1);
  assert.equal(race.result, null);
});

test('knockout: the last car over the line at the end of each lap is out', () => {
  const { race, move, go } = rig({ type: 'knockout', laps: 2, rivals: 3 });
  go();
  move([50, 60, 55, 20], (track.length + 60) / 50);
  assert.equal(race.out(3), true);
  assert.equal(race.out(0), false);
  assert.equal(race.place(3), 4);
  assert.equal(race.result, null);
});

test('knockout: a player who is last over the line is out and the race is over', () => {
  const { race, move, go } = rig({ type: 'knockout', laps: 3, rivals: 3 });
  go();
  move([20, 60, 55, 50], (track.length + 80) / 50);
  assert.equal(race.phase, 'done');
  assert.equal(race.result.passed, false);
  assert.equal(race.result.knockedOut, true);
  assert.equal(race.result.place, 4);
});

test('duel: the stars come from how far ahead the winner finished', () => {
  const { race, move, go } = rig({ type: 'duel', rivals: 1, need: 1 });
  go();
  move([60, 40], (track.length + 60) / 60);
  assert.equal(race.result.passed, true);
  assert.equal(race.result.stars, 3);
});

test('after the player finishes, the places already decided do not change', () => {
  const { race, move, go } = rig();
  go();
  move([40, 80, 30, 20], (track.length + 80) / 40);
  assert.equal(race.result.place, 2);
  move([200, 80, 30, 20], 5);
  assert.equal(race.result.place, 2);
});

test('knockout: the first car goes after a whole lap, then one every half lap', () => {
  const { race, move, go } = rig({ type: 'knockout', laps: 2, rivals: 5, every: 0.5 });
  go();
  const speeds = [60, 58, 55, 50, 45, 40], gone = () => [0, 1, 2, 3, 4, 5].filter((i) => race.out(i));
  move(speeds, (track.length * 0.9) / 60);
  assert.deepEqual(gone(), [], 'time to get up the field first');
  move(speeds, (track.length * 0.35) / 45);
  assert.deepEqual(gone(), [5]);
  move(speeds, (track.length * 0.5) / 45);
  assert.deepEqual(gone(), [4, 5]);
});

test('a time limit that runs out fails the level', () => {
  const { race, move, go } = rig({ limit: 20 });
  go();
  move([50, 40, 35, 30], 19);
  assert.equal(race.result, null);
  move([50, 40, 35, 30], 2);
  assert.equal(race.phase, 'done');
  assert.equal(race.result.passed, false);
  assert.equal(race.result.failed, 'time');
  assert.equal(race.result.stars, 0);
});

test('finishing inside the time limit passes, even if rivals are still out on the road', () => {
  const { race, move, go } = rig({ limit: (track.length + 100) / 80 });
  go();
  move([80, 20, 20, 20], (track.length + 60) / 80);
  assert.equal(race.result.passed, true);
});

test('the race can be called off against the player, once', () => {
  const { race, move, go } = rig();
  go();
  move([50, 40, 35, 30], 2);
  race.fail('wrecked');
  assert.equal(race.phase, 'done');
  assert.equal(race.result.failed, 'wrecked');
  assert.equal(race.result.passed, false);
  move([50, 40, 35, 30], (track.length + 100) / 50);
  assert.equal(race.result.failed, 'wrecked');
});

test('when only the winner passes, stars come from the margin over the next car', () => {
  const close = rig({ need: 1 });
  close.go();
  close.move([50.6, 49.9, 30, 20], (track.length + 60) / 50);   // the player starts some way back
  assert.equal(close.race.result.stars, 1);
  const clear = rig({ need: 1 });
  clear.go();
  clear.move([60, 40, 30, 20], (track.length + 60) / 60);
  assert.equal(clear.race.result.stars, 3);
});

test('knockout: the race says how many are still in and how far off the next cut is', () => {
  const { race, move, go } = rig({ type: 'knockout', laps: 2, rivals: 3, every: 0.5 });
  go();
  assert.equal(race.running(), 4);
  const before = race.toCut();
  move([100, 100, 100, 100], 5);
  assert.ok(Math.abs(before - race.toCut() - 500) < 1, `${before} ${race.toCut()}`);
  // Everyone but the last of the rivals gets past the first cut.
  const lap = track.length + 20;
  move([lap / 8, lap / 8, lap / 8, 0], 8);
  assert.equal(race.running(), 3);
  assert.ok(race.toCut() > 0, 'the next one is ahead again');
});

test('there is no cut to speak of in an ordinary race, nor once no more cars will go', () => {
  assert.equal(rig({ rivals: 3 }).race.toCut(), null);
  assert.equal(rig({ type: 'knockout', laps: 1, rivals: 3 }).race.toCut(), null);
});
