import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { aimMirror, roadPlane } from '../src/mirror.js';
import { createTrack, COAST_POINTS } from '../src/track.js';

const rig = () => {
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.3, 7000);
  camera.position.set(3, 7, 4);
  camera.lookAt(1, 2, -20);
  camera.updateMatrixWorld();
  return { camera, out: new THREE.PerspectiveCamera(), matrix: new THREE.Matrix4() };
};
// Where on the screen (0..1 each way) a world point is seen.
const onScreen = (camera, p) => { const n = p.clone().project(camera); return [n.x * 0.5 + 0.5, n.y * 0.5 + 0.5]; };
const inMirror = (matrix, p) => { const q = new THREE.Vector4(p.x, p.y, p.z, 1).applyMatrix4(matrix); return [q.x / q.w, q.y / q.w]; };

for (const [name, point, normal] of [
  ['a flat mirror', new THREE.Vector3(0, 2, 0), new THREE.Vector3(0, 1, 0)],
  ['a sloping mirror', new THREE.Vector3(0, 2, -10), new THREE.Vector3(0.03, 1, 0.09).normalize()],
]) {
  // The mirror's camera is an ordinary one, so its picture is the screen's turned left to right.
  test(`a point lying on ${name} is read at its own place on the screen, turned left to right`, () => {
    const { camera, out, matrix } = rig();
    assert.equal(aimMirror(camera, point, normal, out, matrix), true);
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, point);
    for (const [x, z] of [[1, -12], [-6, -30], [9, -55]]) {
      const p = plane.projectPoint(new THREE.Vector3(x, 2, z), new THREE.Vector3());
      const [u, v] = onScreen(camera, p), [mu, mv] = inMirror(matrix, p);
      assert.ok(Math.abs(1 - u - mu) < 1e-6 && Math.abs(v - mv) < 1e-6, `(${u}, ${v}) read at (${mu}, ${mv})`);
    }
  });
}

test('the reflection of a lamp is read at the very spot of the road where a mirror would show it', () => {
  const { camera, out, matrix } = rig();
  aimMirror(camera, new THREE.Vector3(0, 2, 0), new THREE.Vector3(0, 1, 0), out, matrix);
  const lamp = new THREE.Vector3(2, 6, -30), image = new THREE.Vector3(2, -2, -30);
  // The spot on the road that lies on the line from the eye to the lamp's image under it.
  const spot = camera.position.clone().lerp(image, (2 - camera.position.y) / (image.y - camera.position.y));
  const [u, v] = inMirror(matrix, spot), [lu, lv] = inMirror(matrix, lamp);
  assert.ok(Math.abs(u - lu) < 1e-6 && Math.abs(v - lv) < 1e-6, `road reads (${u}, ${v}), lamp is at (${lu}, ${lv})`);
  assert.ok(Math.abs(out.position.y - -3) < 1e-6, `mirror camera at y ${out.position.y}`);
});

test('a camera under the mirror gets no reflection', () => {
  const { camera, out, matrix } = rig();
  assert.equal(aimMirror(camera, new THREE.Vector3(0, 20, 0), new THREE.Vector3(0, 1, 0), out, matrix), false);
});

test('the road mirror lies along the slope of the road', () => {
  const track = createTrack(COAST_POINTS);
  for (let s = 0; s < track.length; s += 173) {
    const p = track.pointAt(s), ahead = track.pointAt(s + 14);
    const { point, normal } = roadPlane(track, p.x, p.z);
    assert.ok(normal.y > 0.9 && Math.abs(normal.length() - 1) < 1e-9, `normal ${normal.toArray()}`);
    assert.ok(Math.abs(point.y - ahead.y) < 0.2, `height ${point.y} against road ${ahead.y}`);
    const along = track.pointAt(s + 24), back = track.pointAt(s + 4);
    const tangent = new THREE.Vector3(along.x - back.x, along.y - back.y, along.z - back.z).normalize();
    assert.ok(Math.abs(normal.dot(tangent)) < 0.02, `at ${s} the mirror leans ${normal.dot(tangent)} from the road`);
  }
});

test('the low sky is not cut off from the mirror where the road climbs', () => {
  const { camera, out, matrix } = rig();
  // A road rising 5 in 100 ahead: its mirror, carried out to the horizon, stands well above the lowest sky.
  const normal = new THREE.Vector3(0, 1, 0.05).normalize();
  aimMirror(camera, new THREE.Vector3(0, 2, 0), normal, out, matrix);
  let looked = 0;
  for (const up of [0.01, 0.03, 0.15, 0.4]) {
    for (const aside of [-0.6, 0, 0.6]) {
      // Points of the sky, a ball of radius 5800 round the car.
      const n = new THREE.Vector3(aside, up, -1).normalize().multiplyScalar(5800).project(out);
      if (Math.abs(n.x) > 1 || Math.abs(n.y) > 1) continue;
      looked++;
      assert.ok(n.z >= -1 && n.z <= 1, `sky at ${aside}, ${up} is cut off (depth ${n.z})`);
    }
  }
  assert.ok(looked >= 8, `only ${looked} points of the sky were in view`);
});

test('a level mirror, like the water, cuts away what lies under it and keeps what is above, sky and all', () => {
  const { camera, out, matrix } = rig();
  aimMirror(camera, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0), out, matrix, true);
  const depth = (x, y, z) => new THREE.Vector3(x, y, z).project(out).z;
  // the drowned foot of a rock is outside what the mirror draws; its head, the hills and the sky are inside
  assert.ok(depth(1, -1.2, -25) < -1, `under water drawn at ${depth(1, -1.2, -25)}`);
  for (const [x, y, z] of [[1, 1.5, -25], [40, 30, -300], [0, 60, -5799]]) {
    assert.ok(depth(x, y, z) >= -1 && depth(x, y, z) <= 1, `(${x}, ${y}, ${z}) cut off at ${depth(x, y, z)}`);
  }
});
