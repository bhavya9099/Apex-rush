// Makes the mountain range round the coast: ridged noise, then worn by rain (erosion.mjs) so it has real
// ridges and gullies. Saves heights as assets/mountains.bin with its measurements in assets/mountains.json.
//   node tools/bake-mountains.mjs
import { writeFileSync } from 'node:fs';
import { erode } from './erosion.mjs';

const SIZE = 384, HALF = 4200, LOW = -80, RANGE = 1000;      // metres; the grid is centred on the track
const cell = (HALF * 2) / (SIZE - 1);

const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, y) => {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
  const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
  return (hash(i, j) * (1 - su) + hash(i + 1, j) * su) * (1 - sv) + (hash(i, j + 1) * (1 - su) + hash(i + 1, j + 1) * su) * sv;
};
const fbm = (x, y) => (noise(x, y) * 4 + noise(x * 2.1 + 5, y * 2.1) * 2 + noise(x * 4.3, y * 4.3 + 9)) / 7;
// Noise folded over on itself makes sharp crests; each finer layer mostly shows where the one before is high.
const ridged = (x, y) => {
  let sum = 0, weight = 1, size = 0.55, total = 0;
  for (let o = 0; o < 5; o++) {
    let n = 1 - Math.abs(noise(x + o * 7.3, y + o * 3.1) * 2 - 1);
    n *= n * weight;
    weight = Math.min(1, Math.max(0.15, n * 2.2));
    sum += n * size; total += size;
    x *= 2.03; y *= 2.03; size *= 0.5;
  }
  return sum / total;
};
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

const heights = new Float32Array(SIZE * SIZE);
for (let j = 0; j < SIZE; j++) {
  for (let i = 0; i < SIZE; i++) {
    const x = -HALF + i * cell, z = -HALF + j * cell, r = Math.hypot(x, z) || 1;
    const wx = x + (fbm(x / 900, z / 900) - 0.5) * 700, wz = z + (fbm(x / 900 + 41, z / 900 + 17) - 0.5) * 700;
    const coast = r + (fbm(x / 420 + 3, z / 420) - 0.5) * 520;                 // bays and headlands, not a circle
    const ring = smooth(1500, 2500, coast) * (1 - smooth(3650, 4150, r));
    const open = smooth(0.3, 0.75, x / r);                                      // open sea toward the sunset
    const islands = open * smooth(3000, 3500, r) * (1 - smooth(3900, 4150, r)) * smooth(0.52, 0.68, fbm(x / 600 + 5, z / 600));
    const land = Math.max(ring * (1 - open), islands * 0.45);
    // A few high massifs with saddles and lower shoulders between them, not a wall of equal teeth.
    const tall = 90 + 620 * smooth(0.28, 0.72, fbm(x / 1100 + 3, z / 1100 + 7));
    const shape = ridged(wx / 1400, wz / 1400) * 0.68 + fbm(wx / 650 + 9, wz / 650) * 0.42;
    heights[j * SIZE + i] = land * (40 + shape * tall) - (1 - land) * 35;
  }
}

// The rain works in grid squares, on ground lifted clear of zero.
const worn = erode(Float32Array.from(heights, (h) => (h - LOW) / cell), SIZE, Math.round(SIZE * SIZE * 0.9));

// The drops leave single-square pits and spikes behind, which look like crumpled paper. Smooth those away.
const settled = Float32Array.from(worn);
for (let j = 1; j < SIZE - 1; j++) {
  for (let i = 1; i < SIZE - 1; i++) {
    const k = j * SIZE + i;
    settled[k] = (worn[k] * 4 + (worn[k - 1] + worn[k + 1] + worn[k - SIZE] + worn[k + SIZE]) * 2
      + worn[k - SIZE - 1] + worn[k - SIZE + 1] + worn[k + SIZE - 1] + worn[k + SIZE + 1]) / 16;
  }
}

const out = new Uint16Array(SIZE * SIZE);
let peak = 0;
for (let j = 0; j < SIZE; j++) {
  for (let i = 0; i < SIZE; i++) {
    const k = j * SIZE + i, x = -HALF + i * cell, z = -HALF + j * cell;
    let h = settled[k] * cell + LOW;
    h += (ridged(x / 170 + 13, z / 170) - 0.45) * 22 * smooth(130, 320, h);     // crags too small for the rain to make, on the high bare ground only
    peak = Math.max(peak, h);
    out[k] = Math.round(Math.min(1, Math.max(0, (h - LOW) / RANGE)) * 65535);
  }
}
writeFileSync('assets/mountains.bin', new Uint8Array(out.buffer));
writeFileSync('assets/mountains.json', JSON.stringify({ size: SIZE, half: HALF, low: LOW, range: RANGE }));
console.log(`highest point ${peak.toFixed(0)} m, one grid square ${cell.toFixed(1)} m`);
