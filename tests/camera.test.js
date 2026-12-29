import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera } from 'three';
import { createChaseCamera } from '../src/camera.js';

const car = { x: 10, y: 2, z: 30, heading: 0.7, speed: 0, forward: 0, slip: 0, hit: 0, boosting: false, braking: false, offroad: false, spec: { topSpeed: 83 } };

// Where the camera stands `progress` of the way through the opening swoop.
function at(progress) {
  const camera = new PerspectiveCamera(58, 16 / 9, 0.3, 1000), chase = createChaseCamera(camera);
  chase.snap(car);
  chase.update(car, 0);
  chase.intro(car, progress);
  const { x, y, z } = camera.position;
  const dx = x - car.x, dz = z - car.z;
  return { x, y, z, ahead: dx * Math.sin(car.heading) + dz * Math.cos(car.heading), away: Math.hypot(dx, dz) };
}

test('the opening swoop starts ahead of the car and above it, and ends on the chase view', () => {
  const start = at(0), end = at(1), plain = (() => {
    const camera = new PerspectiveCamera(58, 16 / 9, 0.3, 1000), chase = createChaseCamera(camera);
    chase.snap(car);
    chase.update(car, 0);
    return camera.position;
  })();
  assert.ok(start.ahead > 2, `ahead ${start.ahead}`);
  assert.ok(start.y > end.y + 1.5, `height ${start.y} and ${end.y}`);
  assert.ok(Math.hypot(end.x - plain.x, end.y - plain.y, end.z - plain.z) < 1e-6);
});

test('the swoop goes round the car without cutting through it or jumping', () => {
  let was = at(0);
  for (let p = 0.02; p <= 1; p += 0.02) {
    const now = at(p);
    assert.ok(now.away > 4.5, `${now.away} m from the car at ${p.toFixed(2)}`);
    assert.ok(Math.hypot(now.x - was.x, now.y - was.y, now.z - was.z) < 1, `jump at ${p.toFixed(2)}`);
    was = now;
  }
});
