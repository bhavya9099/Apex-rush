// The road as maths only (no three.js), so it can be unit tested and shared by physics and scenery.
export const ROAD_HALF = 7;   // half width of the tarmac
export const LIMIT = 10;      // the barrier: how far from the centre line a car can get
export const RAIL = 11.25;    // where the guard rail stands

// [x, z, height] control points of the coast loop.
export const COAST_POINTS = [
  [500, -300, 6], [502, -50, 6], [498, 215, 7], [455, 420, 10], [320, 525, 14], [135, 500, 18],
  [0, 408, 20], [-150, 395, 20], [-295, 495, 23], [-455, 475, 22], [-540, 335, 18], [-478, 175, 14],
  [-380, 45, 12], [-432, -118, 13], [-535, -265, 15], [-478, -438, 13], [-290, -500, 10],
  [-85, -425, 8], [105, -440, 7], [255, -532, 6], [425, -495, 6],
];

const CELL = 24;

function catmull(p0, p1, p2, p3, u) {
  // Centripetal Catmull-Rom: no loops or cusps between unevenly spaced points.
  const knot = (t, a, b) => t + Math.max(1e-4, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])));
  const t0 = 0, t1 = knot(t0, p0, p1), t2 = knot(t1, p1, p2), t3 = knot(t2, p2, p3);
  const t = t1 + (t2 - t1) * u;
  const mix = (a, b, ta, tb) => a.map((v, i) => v + (b[i] - v) * ((t - ta) / (tb - ta)));
  const a1 = mix(p0, p1, t0, t1), a2 = mix(p1, p2, t1, t2), a3 = mix(p2, p3, t2, t3);
  return mix(mix(a1, a2, t0, t2), mix(a2, a3, t1, t3), t1, t2);
}

export function createTrack(points) {
  const n = points.length;
  const dense = [];
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [-1, 0, 1, 2].map((k) => points[(i + k + n) % n]);
    for (let k = 0; k < 160; k++) dense.push(catmull(p0, p1, p2, p3, k / 160));
  }
  const acc = [0];
  for (let i = 1; i <= dense.length; i++) {
    const a = dense[i - 1], b = dense[i % dense.length];
    acc.push(acc[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const length = acc[dense.length];
  const count = Math.round(length / 2);
  const step = length / count;

  const samples = [];
  for (let i = 0, j = 0; i < count; i++) {
    const s = i * step;
    while (acc[j + 1] < s) j++;
    const a = dense[j], b = dense[(j + 1) % dense.length];
    const u = (s - acc[j]) / (acc[j + 1] - acc[j] || 1);
    samples.push({ x: a[0] + (b[0] - a[0]) * u, z: a[1] + (b[1] - a[1]) * u, y: a[2] + (b[2] - a[2]) * u, s });
  }
  for (let i = 0; i < count; i++) {
    const a = samples[(i - 1 + count) % count], b = samples[(i + 1) % count];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    samples[i].tx = (b.x - a.x) / len;
    samples[i].tz = (b.z - a.z) / len;
  }
  for (let i = 0; i < count; i++) {
    // Signed curvature, positive when the road bends to the driver's right.
    const a = samples[(i - 3 + count) % count], b = samples[(i + 3) % count];
    samples[i].curv = Math.atan2(a.tx * b.tz - a.tz * b.tx, a.tx * b.tx + a.tz * b.tz) / (6 * step);
  }

  const grid = new Map();
  const key = (cx, cz) => cx * 4096 + cz;
  samples.forEach((p, i) => {
    const k = key(Math.floor(p.x / CELL), Math.floor(p.z / CELL));
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(i);
  });

  function closestIndex(x, z) {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    let best = -1, bestD = Infinity;
    const look = (i) => {
      const d = (samples[i].x - x) ** 2 + (samples[i].z - z) ** 2;
      if (d < bestD) { bestD = d; best = i; }
    };
    for (let r = 0; r <= 5; r++) {
      for (let dx = -r; dx <= r; dx++) {
        for (let dz = -r; dz <= r; dz++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) === r) grid.get(key(cx + dx, cz + dz))?.forEach(look);
        }
      }
      if (best >= 0 && bestD <= (r * CELL) ** 2) return best;
    }
    for (let i = 0; i < count; i += 6) look(i);
    const mid = best;
    for (let k = -6; k <= 6; k++) look((mid + k + count) % count);
    return best;
  }

  function nearest(x, z) {
    const i = closestIndex(x, z);
    let out = null;
    for (const [from, to] of [[i - 1, i], [i, i + 1]]) {
      const a = samples[(from + count) % count], b = samples[to % count];
      const dx = b.x - a.x, dz = b.z - a.z;
      const u = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
      const px = a.x + dx * u, pz = a.z + dz * u;
      const d = Math.hypot(x - px, z - pz);
      if (out && d >= out.dist) continue;
      let tx = a.tx + (b.tx - a.tx) * u, tz = a.tz + (b.tz - a.tz) * u;
      const len = Math.hypot(tx, tz); tx /= len; tz /= len;
      out = {
        dist: d, s: (a.s + step * u) % length, y: a.y + (b.y - a.y) * u, tx, tz, rx: -tz, rz: tx,
        lateral: (x - px) * -tz + (z - pz) * tx, curv: a.curv + (b.curv - a.curv) * u,
      };
    }
    return out;
  }

  function pointAt(s) {
    const w = ((s % length) + length) % length;
    const i = Math.floor(w / step) % count, u = w / step - Math.floor(w / step);
    const a = samples[i], b = samples[(i + 1) % count];
    const mix = (k) => a[k] + (b[k] - a[k]) * u;
    const tx = mix('tx'), tz = mix('tz'), len = Math.hypot(tx, tz);
    return { x: mix('x'), y: mix('y'), z: mix('z'), tx: tx / len, tz: tz / len, curv: mix('curv') };
  }

  return { length, step, samples, pointAt, nearest };
}
