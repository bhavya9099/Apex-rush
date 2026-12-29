import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createFlames } from '../src/effects.js';

const rig = () => {
  const scene = new THREE.Scene(), car = new THREE.Group(), body = new THREE.Group(), tip = new THREE.Object3D();
  scene.add(car);
  car.add(body);
  body.add(tip);
  return { scene, car, tip };
};

test('the nitro glow sits just behind the car where the car is now, before anything has been drawn', () => {
  const { scene, car, tip } = rig();
  const flames = createFlames(scene, [tip]);
  car.position.set(100, 5, 200);       // the car has just moved; no frame has been rendered since
  flames.update(true, 0);
  const glow = scene.children.find((o) => o.isPointLight);
  assert.ok(glow.position.distanceTo(new THREE.Vector3(100, 5.7, 196.7)) < 1e-6, `glow at ${glow.position.toArray()}`);
});

test('hiding the car does not take the glow light away, so the number of lights never changes', () => {
  const { scene, car, tip } = rig();
  createFlames(scene, [tip]).update(false, 0);
  car.visible = false;
  let lights = 0;
  scene.traverseVisible((o) => { if (o.isPointLight) lights++; });
  assert.equal(lights, 1);
});
