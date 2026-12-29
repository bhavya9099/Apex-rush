import test from 'node:test';
import assert from 'node:assert/strict';
import { makeConifer, makeBroadleaf, makeBush, seeded } from '../src/trees.js';

const finite = (g) => [...g.attributes.position.array].every(Number.isFinite);
const triangles = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
const box = (g) => { g.computeBoundingBox(); return g.boundingBox; };

for (const [name, make] of [['conifer', makeConifer], ['broadleaf', makeBroadleaf]]) {
  test(`${name}: stands on the ground, is as tall as asked, and its crown is clear of the road level`, () => {
    const tree = make(seeded(3), { height: 12 });
    assert.ok(Math.abs(box(tree.wood).min.y) < 0.2, `trunk starts at ${box(tree.wood).min.y}`);
    const crown = box(tree.leaves);
    assert.ok(crown.max.y > 10.5 && crown.max.y < 13.5, `top ${crown.max.y}`);
    assert.ok(crown.min.y > 1, `lowest leaf ${crown.min.y}`);
    assert.ok(finite(tree.wood) && finite(tree.leaves));
    const reach = Math.max(-crown.min.x, crown.max.x, -crown.min.z, crown.max.z);
    assert.ok(tree.radius >= reach - 1e-6, `says ${tree.radius}, reaches ${reach}`);
  });

  test(`${name}: cheap enough to draw by the hundred, and the same every load`, () => {
    const a = make(seeded(5), { height: 12 }), b = make(seeded(5), { height: 12 });
    const count = triangles(a.wood) + triangles(a.leaves);
    assert.ok(count > 300 && count <= 4500, `${count} triangles`);
    assert.deepEqual(a.leaves.attributes.position.array, b.leaves.attributes.position.array);
  });

  test(`${name}: leaf normals lean out of the crown, so one side catches the sun and the other is shaded`, () => {
    const { leaves } = make(seeded(7), { height: 12 });
    const p = leaves.attributes.position, n = leaves.attributes.normal;
    let outward = 0, checked = 0;
    for (let i = 0; i < p.count; i++) {
      if (Math.hypot(p.getX(i), p.getZ(i)) < 1) continue;
      checked++;
      if (p.getX(i) * n.getX(i) + p.getZ(i) * n.getZ(i) > 0) outward++;
    }
    assert.ok(checked > 50 && outward / checked > 0.9, `${outward}/${checked}`);
  });

  test(`${name}: leaves deep inside are darker than the ones at the edge`, () => {
    const { leaves } = make(seeded(9), { height: 12 });
    const c = leaves.attributes.color.array;
    assert.ok(Math.min(...c) < 0.6 && Math.max(...c) > 0.9);
  });
}

test('bush: sits on the ground, is cheap, and is shaded like a round thing', () => {
  const bush = makeBush(seeded(3), { height: 1.4 });
  const crown = box(bush.leaves);
  assert.ok(crown.min.y > -0.5 && crown.min.y < 0.3, `bottom ${crown.min.y}`);
  assert.ok(crown.max.y > 1 && crown.max.y < 1.8, `top ${crown.max.y}`);
  assert.ok(finite(bush.leaves) && triangles(bush.leaves) <= 100, `${triangles(bush.leaves)} triangles`);
  assert.equal(bush.wood, null);
  const c = bush.leaves.attributes.color.array;
  assert.ok(Math.min(...c) < 0.65 && Math.max(...c) > 0.9);
  const p = bush.leaves.attributes.position, n = bush.leaves.attributes.normal;
  let outward = 0, checked = 0;
  for (let i = 0; i < p.count; i++) {
    if (Math.hypot(p.getX(i), p.getZ(i)) < 0.2) continue;
    checked++;
    if (p.getX(i) * n.getX(i) + p.getZ(i) * n.getZ(i) > 0) outward++;
  }
  assert.ok(checked > 20 && outward / checked > 0.9, `${outward}/${checked}`);
});
