// Trees built from a trunk, limbs and flat cards that carry photographs of real twigs. Every card's normal
// leans out of the crown and its colour darkens toward the inside, which is what makes a tree look round:
// one side catches the low sun, the other is in shade.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function seeded(seed) {
  let s = ((seed * 7919 + 13) % 2147483646) + 1;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const up = new THREE.Vector3(0, 1, 0);

function geometry(position, uv, index) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

// A tapering round limb through the given points.
function limb(points, from, to, sides = 6) {
  const curve = new THREE.CatmullRomCurve3(points), rings = (points.length - 1) * 3;
  const position = [], uv = [], index = [], side = new THREE.Vector3(), other = new THREE.Vector3();
  const length = curve.getLength();
  for (let i = 0; i <= rings; i++) {
    const t = i / rings, at = curve.getPoint(t), along = curve.getTangent(t), radius = from + (to - from) * t;
    side.set(1, 0, 0).addScaledVector(along, -along.x).normalize();
    other.crossVectors(along, side);
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * Math.PI * 2, c = Math.cos(a) * radius, s = Math.sin(a) * radius;
      position.push(at.x + side.x * c + other.x * s, at.y + side.y * c + other.y * s, at.z + side.z * c + other.z * s);
      uv.push((k / sides) * 2, (t * length) / 1.6);
    }
  }
  for (let i = 0; i < rings; i++) {
    for (let k = 0; k < sides; k++) {
      const a = i * (sides + 1) + k, b = a + sides + 1;
      index.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const g = geometry(position, uv, index);
  g.computeVertexNormals();
  return g;
}

// A strip from `root` along `along`, sagging by `sag`, showing the twig picture from its stem (v = 0) to its tip.
function card(root, along, across, length, width, sag = 0, steps = 1) {
  const position = [], uv = [], index = [];
  for (let j = 0; j <= steps; j++) {
    const t = j / steps;
    const c = root.clone().addScaledVector(along, length * t).addScaledVector(up, -sag * t * t);
    for (const s of [-0.5, 0.5]) {
      position.push(c.x + across.x * width * s, c.y + across.y * width * s, c.z + across.z * width * s);
      uv.push(s + 0.5, t);
    }
  }
  for (let j = 0; j < steps; j++) {
    const a = j * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  return geometry(position, uv, index);
}

// Gives every leaf corner its outward normal and its inside-the-crown shade.
function shade(leaves, normalAt, shadeAt) {
  const p = leaves.attributes.position, normal = [], color = [];
  const v = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    normalAt(v, n).normalize();
    normal.push(n.x, n.y, n.z);
    const k = shadeAt(v);
    color.push(k, k, k);
  }
  leaves.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  leaves.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return leaves;
}

function finish(wood, cards, normalAt, shadeAt, height) {
  const leaves = shade(mergeGeometries(cards), normalAt, shadeAt);
  leaves.computeBoundingBox();
  const { min, max } = leaves.boundingBox;
  return { wood: mergeGeometries(wood), leaves, height, radius: Math.max(-min.x, max.x, -min.z, max.z) };
}

export function makeConifer(random, { height = 14 } = {}) {
  const H = height, low = H * 0.25;
  const wood = [limb([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, H * 0.5, 0), new THREE.Vector3(0, H * 0.96, 0)], H * 0.022, 0.03, 7)];
  const reachAt = (y) => Math.max(0, 1 - (y - low) / (H - low)) ** 0.8 * H * 0.22 + H * 0.045;
  const cards = [];
  for (let y = low, tier = 0; y < H * 0.9; y += H * 0.033, tier++) {
    const t = (y - low) / (H - low);
    for (let k = 0; k < 5; k++) {
      const a = tier * 2.4 + (k / 5) * Math.PI * 2 + (random() - 0.5) * 0.7;
      const length = reachAt(y) * (0.78 + random() * 0.4);
      const droop = -(0.1 + 0.18 * (1 - t)) + (random() - 0.5) * 0.16;
      const along = new THREE.Vector3(Math.cos(a) * Math.cos(droop), Math.sin(droop), Math.sin(a) * Math.cos(droop));
      const flat = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
      const root = new THREE.Vector3(0, y + (random() - 0.5) * H * 0.02, 0);
      // Two sprigs at different rolls give the branch thickness from any side.
      cards.push(card(root, along, flat.clone().applyAxisAngle(along, (random() - 0.5) * 0.6), length, length * 0.7, length * 0.07, 2));
      cards.push(card(root, along, flat.clone().applyAxisAngle(along, 1.15), length * 0.86, length * 0.44, length * 0.07, 2));
    }
  }
  // The leading shoot.
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI;
    cards.push(card(new THREE.Vector3(0, H * 0.84, 0), up, new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), H * 0.16, H * 0.09));
  }
  return finish(
    wood, cards,
    (v, n) => { const flat = Math.hypot(v.x, v.z) || 1; return n.set(v.x / flat, 0.55, v.z / flat); },
    (v) => (0.4 + 0.6 * smooth(0.05, 0.8, Math.hypot(v.x, v.z) / reachAt(v.y))) * (0.78 + 0.22 * smooth(low, H, v.y)),
    H,
  );
}

export function makeBroadleaf(random, { height = 10, clusters = 84 } = {}) {
  const H = height;
  const centre = new THREE.Vector3(0, H * 0.65, 0), radii = new THREE.Vector3(H * 0.4, H * 0.29, H * 0.4);
  const fork = new THREE.Vector3((random() - 0.5) * H * 0.06, H * 0.34, (random() - 0.5) * H * 0.06);
  const inCrown = (a, rise, out) => new THREE.Vector3(
    centre.x + Math.cos(a) * Math.cos(rise) * radii.x * out,
    centre.y + Math.sin(rise) * radii.y * out,
    centre.z + Math.sin(a) * Math.cos(rise) * radii.z * out,
  );
  const wood = [limb([new THREE.Vector3(), fork.clone().multiplyScalar(0.55), fork], H * 0.036, H * 0.024, 7)];
  const spots = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + random() * 0.6, end = inCrown(a, -0.25 + random() * 1.1, 0.72 + random() * 0.2);
    const middle = fork.clone().lerp(end, 0.5).add(new THREE.Vector3(0, H * 0.07, 0));
    const twig = inCrown(a + (random() - 0.5) * 1.6, random() * 1.2, 0.8);
    wood.push(limb([fork, middle, end], H * 0.017, H * 0.004, 6), limb([middle, middle.clone().lerp(twig, 0.6), twig], H * 0.008, H * 0.002, 5));
    spots.push(end, twig);
  }
  while (spots.length < clusters) spots.push(inCrown(random() * Math.PI * 2, Math.asin(random() * 1.7 - 0.7), 0.5 + random() * 0.5));

  const cards = [], size = H * 0.138;
  for (const spot of spots) {
    for (let k = 0; k < 7; k++) {
      const a = random() * Math.PI * 2, rise = (random() - 0.35) * 1.5;
      const along = new THREE.Vector3(Math.cos(a) * Math.cos(rise), Math.sin(rise), Math.sin(a) * Math.cos(rise));
      const across = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)).applyAxisAngle(along, (random() - 0.5) * 2.4);
      const length = size * (0.8 + random() * 0.45);
      cards.push(card(spot.clone().addScaledVector(along, -length * 0.45), along, across, length, length * 0.8));
    }
  }
  const scaled = new THREE.Vector3();
  return finish(
    wood, cards,
    (v, n) => n.copy(v).sub(centre).divide(radii).add(new THREE.Vector3(0, 0.3, 0)),
    (v) => {
      scaled.copy(v).sub(centre).divide(radii);
      return (0.38 + 0.62 * smooth(0.35, 1.05, scaled.length())) * (0.8 + 0.2 * smooth(-0.8, 0.8, scaled.y));
    },
    H,
  );
}

// A thicket: leaf cards fanned out of the ground in a low dome. No trunk shows, so it has no wood.
export function makeBush(random, { height = 1.4, count = 40 } = {}) {
  const H = height, R = H * 0.75, cards = [];
  for (let i = 0; i < count; i++) {
    const a = i * 2.4 + random() * 0.8, rise = Math.asin(random()), out = 0.2 + random() * 0.65;
    const spot = new THREE.Vector3(Math.cos(a) * Math.cos(rise) * R * out, H * (0.18 + Math.sin(rise) * 0.55 * out), Math.sin(a) * Math.cos(rise) * R * out);
    const lean = random() * 1.1;
    const along = new THREE.Vector3(Math.cos(a) * Math.cos(lean), Math.sin(lean), Math.sin(a) * Math.cos(lean));
    const across = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)).applyAxisAngle(along, (random() - 0.5) * 2.2);
    const length = H * (0.46 + random() * 0.22);
    cards.push(card(spot.addScaledVector(along, -length * 0.4), along, across, length, length * 0.85));
  }
  const centre = new THREE.Vector3(0, H * 0.3, 0), radii = new THREE.Vector3(R, H * 0.65, R), scaled = new THREE.Vector3();
  const leaves = shade(
    mergeGeometries(cards),
    (v, n) => n.copy(v).sub(centre).divide(radii).add(new THREE.Vector3(0, 0.35, 0)),
    (v) => {
      scaled.copy(v).sub(centre).divide(radii);
      return 0.45 + 0.55 * smooth(0.3, 1.05, scaled.length()) * (0.7 + 0.3 * smooth(-0.4, 0.7, scaled.y));
    },
  );
  leaves.computeBoundingBox();
  const { min, max } = leaves.boundingBox;
  return { wood: null, leaves, height, radius: Math.max(-min.x, max.x, -min.z, max.z) };
}
