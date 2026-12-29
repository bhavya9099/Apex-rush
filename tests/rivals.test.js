import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createRivalModels } from '../src/rivals.js';

// A stand-in for the loaded car: same part names, a few hundred to a few thousand triangles each.
function fakeCar() {
  const materials = {};
  const material = (name) => (materials[name] ??= Object.assign(new THREE.MeshStandardMaterial({ color: 0x884422 }), { name }));
  const part = (name, materialName) => Object.assign(new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), material(materialName)), { name });
  const named = (name, ...children) => { const g = new THREE.Group(); g.name = name; g.add(...children); return g; };
  const body = named('body',
    part('BodyRearPanelsColor1', 'Paint 1 Carmine'), part('BodyWindshield', 'Glass'), part('BodyTaillights', 'Brakelight'),
    part('BodyWindshieldGasket', ''), part('InteriorDashMid', 'Interior 1'));
  const wheels = ['FL', 'FR', 'RL', 'RR'].map((at) => named(`wheel_${at}`, named(`spin_${at}`, part(`Wheel${at}Rim`, 'Rim2')), part(`Wheel${at}BrakePad`, 'Brake')));
  const source = new THREE.Group();
  source.add(body, ...wheels);
  return { source, materials };
}
const meshes = (root) => { const list = []; root.traverse((o) => o.isMesh && list.push(o)); return list; };
const triangles = (root) => meshes(root).reduce((sum, m) => sum + m.geometry.index.count / 3, 0);
const find = (root, name) => root.getObjectByName(name);

test('rival cars leave out what cannot be seen, and leave the player car alone', async () => {
  const { source } = fakeCar(), before = meshes(source).length;
  const [rival] = await createRivalModels(source, new THREE.Object3D(), 2);
  assert.equal(find(rival.group, 'InteriorDashMid'), undefined);
  assert.equal(find(rival.group, 'WheelFLBrakePad'), undefined);
  assert.ok(find(rival.group, 'BodyRearPanelsColor1'));
  assert.equal(meshes(source).length, before);
});

test('each car has its own paint and brake lamps', async () => {
  const { source, materials } = fakeCar();
  const [a, b] = await createRivalModels(source, new THREE.Object3D(), 2);
  a.setPaint('#00ff00');
  b.setPaint('#0000ff');
  const paint = (car) => find(car.group, 'BodyRearPanelsColor1').material;
  assert.equal(paint(a).color.getHexString(), '00ff00');
  assert.equal(paint(b).color.getHexString(), '0000ff');
  assert.equal(materials['Paint 1 Carmine'].color.getHexString(), '884422');
  a.update({ brake: true });
  b.update({ brake: false });
  const lamp = (car) => find(car.group, 'BodyTaillights').material;
  assert.ok(lamp(a).emissiveIntensity > lamp(b).emissiveIntensity);
});

test('a rival car steers and spins its wheels', async () => {
  const [rival] = await createRivalModels(fakeCar().source, new THREE.Object3D(), 1);
  rival.update({ steer: 1, spin: 0.5 });
  assert.ok(find(rival.group, 'wheel_FL').rotation.y < -0.3);
  assert.equal(find(rival.group, 'wheel_RL').rotation.y, 0);
  assert.equal(find(rival.group, 'spin_RL').rotation.x, 0.5);
});

test('a rival far away is drawn with far fewer triangles, and near ones keep every body panel', async () => {
  const { source } = fakeCar();
  const full = find(source, 'BodyRearPanelsColor1').geometry.index.count;
  const [rival] = await createRivalModels(source, new THREE.Object3D(), 1);
  rival.setDistance(5);
  const near = triangles(rival.group);
  assert.equal(find(rival.group, 'BodyRearPanelsColor1').geometry.index.count, full);
  rival.setDistance(120);
  assert.ok(triangles(rival.group) < near * 0.4, `${triangles(rival.group)} of ${near}`);
  rival.setDistance(5);
  assert.equal(triangles(rival.group), near);
});
