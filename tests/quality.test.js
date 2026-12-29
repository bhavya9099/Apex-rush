import test from 'node:test';
import assert from 'node:assert/strict';
import { createQuality, LEVELS } from '../src/quality.js';

const frames = (quality, ms, count) => {
  let changes = 0;
  for (let i = 0; i < count; i++) changes += quality.sample(ms) ? 1 : 0;
  return changes;
};

test('stays at the best level while frames are fast', () => {
  const quality = createQuality();
  assert.equal(frames(quality, 16.7, 600), 0);
  assert.equal(quality.level, 0);
});

test('steps down one level after about two seconds of slow frames', () => {
  const quality = createQuality();
  assert.equal(frames(quality, 33, 50), 0);
  assert.equal(frames(quality, 33, 15), 1);
  assert.equal(quality.level, 1);
  assert.equal(quality.settings, LEVELS[1]);
});

test('never goes below the last level', () => {
  const quality = createQuality();
  frames(quality, 50, 2000);
  assert.equal(quality.level, LEVELS.length - 1);
});

test('one long stall, such as a hidden tab, does not lower the quality', () => {
  const quality = createQuality();
  frames(quality, 16.7, 100);
  quality.sample(5000);
  frames(quality, 16.7, 100);
  assert.equal(quality.level, 0);
});

test('each step down asks no more of the machine than the one above it', () => {
  assert.ok(LEVELS[0].mirror > 0 && LEVELS[0].mist === true, 'the best level has reflections and mist');
  assert.equal(LEVELS.at(-1).mirror, 0);
  assert.equal(LEVELS.at(-1).mist, false);
  for (let i = 1; i < LEVELS.length; i++) {
    assert.ok(LEVELS[i].mirror <= LEVELS[i - 1].mirror, `mirror at level ${i}`);
    assert.ok(Number(LEVELS[i].mist) <= Number(LEVELS[i - 1].mist), `mist at level ${i}`);
  }
});
