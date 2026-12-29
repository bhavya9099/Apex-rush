import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, CHAPTERS, starsFor } from '../src/levels.js';
import { mapById } from '../src/maps.js';

const inChapter = (c) => LEVELS.filter((l) => l.chapter === c);
const average = (list, pick) => list.reduce((sum, l) => sum + pick(l), 0) / list.length;

test('there are 50 levels in 5 chapters of 10, numbered in order', () => {
  assert.equal(LEVELS.length, 50);
  LEVELS.forEach((level, i) => {
    assert.equal(level.id, i + 1);
    assert.equal(level.chapter, Math.floor(i / 10));
  });
  assert.equal(CHAPTERS.length, 5);
});

test('the three maps take turns, so all of them are met from the first three levels', () => {
  assert.deepEqual(LEVELS.slice(0, 3).map((l) => l.map), ['coast', 'rain', 'snow']);
  for (let c = 0; c < 5; c++) assert.equal(new Set(inChapter(c).map((l) => l.map)).size, 3);
});

test('every level asks more of the player than just racing', () => {
  for (const l of LEVELS) {
    assert.ok(l.type !== 'race' || l.traffic > 0 || l.hits != null || l.noNitro || l.limit != null, `level ${l.id} has no challenge`);
  }
  for (const rule of [(l) => l.traffic > 0, (l) => l.hits != null, (l) => l.noNitro, (l) => l.limit != null]) {
    assert.ok(LEVELS.filter(rule).length >= 8, 'each challenge turns up often enough to matter');
  }
});

test('every tenth level is a one-on-one boss; the others race five rivals', () => {
  for (const l of LEVELS) {
    if (l.id % 10 === 0) {
      assert.equal(l.type, 'duel');
      assert.equal(l.rivals, 1);
      assert.equal(l.need, 1);
    } else {
      assert.ok(l.type === 'race' || l.type === 'knockout', `level ${l.id} is ${l.type}`);
      assert.equal(l.rivals, 5);
    }
    assert.ok(l.laps >= 1 && l.laps <= 3, `level ${l.id} has ${l.laps} laps`);
  }
});

test('a knockout goes on to put a car out every half lap', () => {
  const knockouts = LEVELS.filter((l) => l.type === 'knockout');
  assert.ok(knockouts.length >= 8);
  for (const l of knockouts) {
    assert.equal(l.every, 0.5);
    assert.ok(l.laps >= 2, `level ${l.id}`);
  }
});

test('it starts hard and gets harder', () => {
  assert.ok(LEVELS[0].skill >= 0.4, 'the very first rivals already drive properly');
  assert.ok(LEVELS[0].traffic > 0);
  assert.ok(LEVELS[49].skill > 0.85 && LEVELS.every((l) => l.skill <= 1));
  for (let c = 1; c < 5; c++) {
    assert.ok(average(inChapter(c), (l) => l.skill) > average(inChapter(c - 1), (l) => l.skill) + 0.07);
  }
  // The pass mark tightens from "top three" to "win".
  const need = [0, 1, 2, 3, 4].map((c) => Math.max(...inChapter(c).map((l) => l.need)));
  assert.equal(need[0], 3);
  assert.equal(need[4], 1);
  need.reduce((before, now) => (assert.ok(now <= before), now));
  // Fewer crashes are forgiven, and more cars are in the way.
  const spare = [0, 4].map((c) => Math.max(...inChapter(c).map((l) => l.hits ?? 0)));
  assert.ok(spare[1] < spare[0]);
  const traffic = [0, 4].map((c) => Math.max(...inChapter(c).map((l) => l.traffic)));
  assert.ok(traffic[1] > traffic[0]);
});

test('a time limit can be beaten, but leaves less to spare as the career goes on', () => {
  const room = (l) => l.limit / (mapById(l.map).par * l.laps);
  for (const l of LEVELS.filter((x) => x.limit != null)) assert.ok(room(l) > 1.08, `level ${l.id} gives ${room(l)}`);
  const timed = (c) => average(inChapter(c).filter((l) => l.limit != null), room);
  assert.ok(timed(4) < timed(0) - 0.1);
});

test('stars: by place while others may pass, by winning margin when only the winner does', () => {
  const places = (need) => [1, 2, 3, 4].map((place) => starsFor({ need }, place));
  assert.deepEqual(places(3), [3, 2, 1, 0]);
  assert.deepEqual(places(2), [3, 2, 0, 0]);
  assert.equal(starsFor({ need: 1 }, 1, 5), 3);
  assert.equal(starsFor({ need: 1 }, 1, 1.5), 2);
  assert.equal(starsFor({ need: 1 }, 1, 0.2), 1);
  assert.equal(starsFor({ need: 1 }, 2, 0), 0);
});
