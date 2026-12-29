import test from 'node:test';
import assert from 'node:assert/strict';
import { erode } from '../tools/erosion.mjs';

const N = 64;
const grid = (fn) => Float32Array.from({ length: N * N }, (_, i) => fn(i % N, Math.floor(i / N)));
const cone = () => grid((x, y) => Math.max(0, 60 - Math.hypot(x - N / 2, y - N / 2) * 2.4));

test('rain wears a peak down, leaves no holes below the sea, and gives the same hills every time', () => {
  const a = erode(cone(), N, 6000), b = erode(cone(), N, 6000);
  assert.ok(a.every((v) => Number.isFinite(v) && v >= 0));
  assert.ok(Math.max(...a) < Math.max(...cone()), 'the peak did not wear');
  assert.deepEqual(a, b);
});

test('flat ground stays flat', () => {
  const out = erode(grid(() => 5), N, 2000);
  assert.ok(out.every((v) => Math.abs(v - 5) < 1e-4));
});

test('a smooth cone comes out cut with gullies: heights now differ going round it', () => {
  const spread = (h) => {
    const ring = [];
    for (let k = 0; k < 90; k++) {
      const a = (k / 90) * Math.PI * 2;
      ring.push(h[Math.round(N / 2 + Math.sin(a) * 14) * N + Math.round(N / 2 + Math.cos(a) * 14)]);
    }
    const mean = ring.reduce((s, v) => s + v, 0) / ring.length;
    return Math.sqrt(ring.reduce((s, v) => s + (v - mean) ** 2, 0) / ring.length);
  };
  const before = spread(cone()), after = spread(erode(cone(), N, 12000));
  assert.ok(after > before * 1.3, `${before} -> ${after}`);
});
