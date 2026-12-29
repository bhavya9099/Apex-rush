import test from 'node:test';
import assert from 'node:assert/strict';
import { createCareer } from '../src/career.js';

const store = (initial = {}) => {
  const data = new Map(Object.entries(initial));
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)), data };
};

test('a new player has only level 1 open and no stars', () => {
  const career = createCareer(store());
  assert.equal(career.unlocked, 1);
  assert.equal(career.stars(1), 0);
  assert.equal(career.best(1), null);
  assert.equal(career.total, 0);
});

test('passing a level opens the next one; failing opens nothing', () => {
  const career = createCareer(store());
  career.record(1, { stars: 0, time: 70 });
  assert.equal(career.unlocked, 1);
  career.record(1, { stars: 2, time: 66 });
  assert.equal(career.unlocked, 2);
  assert.equal(career.total, 2);
});

test('the best stars and best time are kept when a level is replayed worse', () => {
  const career = createCareer(store());
  career.record(1, { stars: 3, time: 60 });
  career.record(1, { stars: 1, time: 75 });
  assert.equal(career.stars(1), 3);
  assert.equal(career.best(1), 60);
});

test('a failed run does not set a best time', () => {
  const career = createCareer(store());
  career.record(1, { stars: 0, time: 90 });
  assert.equal(career.best(1), null);
});

test('progress is there again after the game is reopened', () => {
  const s = store();
  createCareer(s).record(1, { stars: 2, time: 66 });
  const again = createCareer(s);
  assert.equal(again.unlocked, 2);
  assert.equal(again.stars(1), 2);
});

test('the last level opens nothing beyond 50', () => {
  const s = store();
  const career = createCareer(s);
  for (let id = 1; id <= 50; id++) career.record(id, { stars: 1, time: 100 });
  assert.equal(career.unlocked, 50);
});

test('a broken, foreign or blocked store never stops the game', () => {
  const key = 'apex-rush-career-2';
  for (const bad of ['not json', 'null', '5', '{"levels":"x"}', '{"levels":{"1":{"stars":99}}}']) {
    const career = createCareer(store({ [key]: bad }));
    assert.equal(career.unlocked >= 1 && career.unlocked <= 50, true, bad);
    assert.ok(career.stars(1) >= 0 && career.stars(1) <= 3, bad);
  }
  const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('full'); } };
  const career = createCareer(blocked);
  career.record(1, { stars: 1, time: 80 });
  assert.equal(career.unlocked, 2);           // kept for this visit even though it cannot be saved
  assert.equal(createCareer(undefined).unlocked, 1);
});

test('progress made on the old, easier levels is set aside, not deleted', () => {
  const old = JSON.stringify({ levels: { 30: { stars: 3, best: 40 } } });
  const storage = store({ 'apex-rush-career': old });
  const career = createCareer(storage);
  assert.equal(career.unlocked, 1);
  assert.equal(career.best(30), null);
  career.record(1, { stars: 1, time: 70 });
  assert.equal(storage.data.get('apex-rush-career'), old);
});
