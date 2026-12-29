import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { sunOnScreen } from '../src/air.js';
import { THEMES } from '../src/themes.js';
import { MAPS } from '../src/maps.js';

const camera = () => { const c = new THREE.PerspectiveCamera(60, 16 / 9, 0.3, 7000); c.lookAt(0, 0, -1); c.updateMatrixWorld(); return c; };

test('the sun straight ahead is seen in the middle of the screen', () => {
  const sun = sunOnScreen(camera(), new THREE.Vector3(0, 0, -1));
  assert.ok(Math.abs(sun.x - 0.5) < 1e-6 && Math.abs(sun.y - 0.5) < 1e-6);
  assert.equal(sun.seen, 1);
});

test('the sun behind or far to the side casts no rays', () => {
  assert.equal(sunOnScreen(camera(), new THREE.Vector3(0, 0.2, 1).normalize()).seen, 0);
  assert.equal(sunOnScreen(camera(), new THREE.Vector3(1, 0.1, -0.05).normalize()).seen, 0);
});

test('rays fade away smoothly as the sun leaves the screen', () => {
  const at = (angle) => sunOnScreen(camera(), new THREE.Vector3(Math.sin(angle), 0.1, -Math.cos(angle)).normalize()).seen;
  let last = at(0);
  for (let a = 0.05; a < 1.5; a += 0.05) {
    assert.ok(at(a) <= last + 1e-9, `brighter again at ${a}`);
    assert.ok(last - at(a) < 0.3, `jumps at ${a}`);
    last = at(a);
  }
  assert.equal(last, 0);
});

test('every map says how its mist, reflection, shadows and colour look', () => {
  for (const { id } of MAPS) {
    const { mist, mirror, grade, soft } = THEMES[id];
    assert.ok(mist.density > 0 && mist.falloff > 0, `${id} mist`);
    assert.ok(['road', 'water'].includes(mirror.of) && mirror.strength > 0 && mirror.strength <= 1, `${id} mirror`);
    for (const part of [grade.lift, grade.gain]) assert.equal(part.length, 3, `${id} grade`);
    assert.ok(soft >= 1, `${id} shadows`);
  }
});
