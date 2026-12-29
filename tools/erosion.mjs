// Wears a height field the way rain does: thousands of drops run downhill, picking up soil where they are fast
// and leaving it where they slow. That is what turns smooth cones into ridges and gullies.
export function erode(input, size, drops, seed = 11) {
  const h = Float32Array.from(input);
  let s = seed;
  const random = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const INERTIA = 0.08, CAPACITY = 6, MIN_SLOPE = 0.01, ERODE = 0.32, DEPOSIT = 0.3, EVAPORATE = 0.015, GRAVITY = 4;

  for (let d = 0; d < drops; d++) {
    let x = random() * (size - 3) + 1, y = random() * (size - 3) + 1;
    let dx = 0, dy = 0, speed = 1, water = 1, soil = 0;
    for (let step = 0; step < 64; step++) {
      const ix = x | 0, iy = y | 0, u = x - ix, v = y - iy, i = iy * size + ix;
      const a = h[i], b = h[i + 1], c = h[i + size], e = h[i + size + 1];
      const gx = (b - a) * (1 - v) + (e - c) * v, gy = (c - a) * (1 - u) + (e - b) * u;
      const here = a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + e * u * v;
      dx = dx * INERTIA - gx * (1 - INERTIA);
      dy = dy * INERTIA - gy * (1 - INERTIA);
      const length = Math.hypot(dx, dy);
      if (length < 1e-6) break;
      dx /= length; dy /= length;
      x += dx; y += dy;
      if (x < 1 || y < 1 || x >= size - 2 || y >= size - 2) break;
      const nx = x | 0, ny = y | 0, nu = x - nx, nv = y - ny, j = ny * size + nx;
      const there = h[j] * (1 - nu) * (1 - nv) + h[j + 1] * nu * (1 - nv) + h[j + size] * (1 - nu) * nv + h[j + size + 1] * nu * nv;
      const drop = there - here;
      const room = Math.max(-drop, MIN_SLOPE) * speed * water * CAPACITY;
      let change;                                   // positive: soil left behind; negative: soil picked up
      if (soil > room || drop > 0) {
        change = drop > 0 ? Math.min(drop, soil) : (soil - room) * DEPOSIT;
      } else {
        change = -Math.min((room - soil) * ERODE, -drop);
      }
      soil -= change;
      h[i] += change * (1 - u) * (1 - v); h[i + 1] += change * u * (1 - v);
      h[i + size] += change * (1 - u) * v; h[i + size + 1] += change * u * v;
      for (const k of [i, i + 1, i + size, i + size + 1]) if (h[k] < 0) h[k] = 0;
      speed = Math.sqrt(Math.max(0, speed * speed - drop * GRAVITY));
      water *= 1 - EVAPORATE;
    }
  }
  return h;
}
