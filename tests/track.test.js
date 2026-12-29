import test from 'node:test';
import assert from 'node:assert/strict';
import { createTrack, COAST_POINTS, LIMIT, ROAD_HALF } from '../src/track.js';

const close = (a, b, eps = 0.1) => assert.ok(Math.abs(a - b) <= eps, `${a} is not within ${eps} of ${b}`);
const circle = Array.from({ length: 16 }, (_, i) => {
  const a = (i / 16) * Math.PI * 2;
  return [200 * Math.cos(a), 200 * Math.sin(a), 5];
});

test('road width and barrier limit', () => { assert.equal(ROAD_HALF, 7); assert.equal(LIMIT, 10); });

test('loop wraps around both ways', () => {
  const t = createTrack(COAST_POINTS);
  for (const [a, b] of [[t.length + 5, 5], [-5, t.length - 5]]) {
    close(t.pointAt(a).x, t.pointAt(b).x); close(t.pointAt(a).z, t.pointAt(b).z);
  }
});

test('lateral is positive to the driver\'s right', () => {
  const t = createTrack(circle);            // at (200,0) the road heads +z, so right is -x
  close(t.nearest(197, 0).lateral, 3, 0.2);
  close(t.nearest(203, 0).lateral, -3, 0.2);
  close(t.nearest(197, 0).y, 5);
  close(t.nearest(197, 0).rx, -1, 0.05);
});

test('nearest works far from the road', () => {
  const t = createTrack(circle);
  close(Math.abs(t.nearest(900, 0).lateral), 700, 3);
});

test('coast loop is drivable: turn radius never under 35 m', () => {
  const t = createTrack(COAST_POINTS);
  const n = t.samples.length;
  for (let i = 0; i < n; i++) {
    const a = t.samples[i], b = t.samples[(i + 4) % n];
    const turn = Math.abs(Math.atan2(a.tx * b.tz - a.tz * b.tx, a.tx * b.tx + a.tz * b.tz));
    const ds = (b.s - a.s + t.length) % t.length;
    assert.ok(turn / ds <= 1 / 35, `radius ${(ds / turn).toFixed(1)} m at s=${a.s.toFixed(0)}`);
  }
});

test('coast loop never comes back within 60 m of itself', () => {
  const t = createTrack(COAST_POINTS);
  const s = t.samples.filter((_, i) => i % 4 === 0);
  for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length; j++) {
    let along = Math.abs(s[j].s - s[i].s); along = Math.min(along, t.length - along);
    if (along > 150) assert.ok(Math.hypot(s[i].x - s[j].x, s[i].z - s[j].z) > 60, `s=${s[i].s.toFixed(0)} and s=${s[j].s.toFixed(0)}`);
  }
});

test('coast loop length is 2.5 to 4.5 km and slopes are gentle', () => {
  const t = createTrack(COAST_POINTS);
  assert.ok(t.length > 2500 && t.length < 4500, `${t.length}`);
  for (let i = 1; i < t.samples.length; i++) {
    const a = t.samples[i - 1], b = t.samples[i];
    assert.ok(Math.abs(b.y - a.y) / (b.s - a.s) < 0.08, `slope at ${a.s}`);
    assert.ok(b.y > 2.5, `road must stay above the sea, y=${b.y}`);
  }
});
