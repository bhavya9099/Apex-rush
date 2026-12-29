// Cuts the twig and leaf photographs of Poly Haven trees into the cards the game's trees are built from.
//   node tools/prepare-trees.mjs <folder holding fir_tree_01, jacaranda_tree, island_tree_01>
// Every picture has its stem at the bottom middle and its tip at the top.
import sharp from 'sharp';
import { join } from 'node:path';

const from = process.argv[2];
const rgba = async (id, diff, alpha) => {
  const colour = await sharp(join(from, id, diff)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const mask = await sharp(join(from, id, alpha)).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = colour.info, step = mask.info.channels;
  const data = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    colour.data.copy(data, i * 4, i * 3, i * 3 + 3);
    data[i * 4 + 3] = mask.data[i * step];
  }
  return { data, w, h };
};

// Connected blobs of solid pixels, biggest first. `skip` drops whole regions of the atlas.
function blobs({ data, w, h }, skip = () => false) {
  const id = new Int32Array(w * h).fill(-1), found = [], stack = [];
  for (let start = 0; start < w * h; start++) {
    if (id[start] >= 0 || data[start * 4 + 3] < 96) continue;
    const blob = { id: found.length, count: 0, x0: w, y0: h, x1: 0, y1: 0 };
    id[start] = blob.id; stack.push(start);
    while (stack.length) {
      const i = stack.pop(), x = i % w, y = (i / w) | 0;
      blob.count++;
      blob.x0 = Math.min(blob.x0, x); blob.x1 = Math.max(blob.x1, x); blob.y0 = Math.min(blob.y0, y); blob.y1 = Math.max(blob.y1, y);
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const nx = x + dx, ny = y + dy, j = ny * w + nx;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h || id[j] >= 0 || data[j * 4 + 3] < 96) continue;
          id[j] = blob.id; stack.push(j);
        }
      }
    }
    found.push(blob);
  }
  return { id, list: found.filter((b) => !skip(b)).sort((a, b) => b.count - a.count) };
}

// One blob on its own see-through background, trimmed to its box.
function cut(image, id, blob) {
  const w = blob.x1 - blob.x0 + 1, h = blob.y1 - blob.y0 + 1, data = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (blob.y0 + y) * image.w + blob.x0 + x;
      image.data.copy(data, (y * w + x) * 4, i * 4, i * 4 + 4);
      // Soft edge pixels carry no blob number; keep those, drop neighbours that belong to another blob.
      if (id[i] >= 0 && id[i] !== blob.id) data[(y * w + x) * 4 + 3] = 0;
    }
  }
  return { data, w, h };
}

const asSharp = (p) => sharp(p.data, { raw: { width: p.w, height: p.h, channels: 4 } });
const rawOf = async (s) => {
  const { data, info } = await s.raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
};

// Spreads leaf colour under the see-through pixels so no dark fringe appears when the picture shrinks.
function bleed({ data, w, h }) {
  const filled = new Uint8Array(w * h);
  let frontier = [], sum = [0, 0, 0], n = 0;
  for (let i = 0; i < w * h; i++) {
    if (data[i * 4 + 3] <= 40) continue;
    filled[i] = 1; frontier.push(i);
    for (let c = 0; c < 3; c++) sum[c] += data[i * 4 + c];
    n++;
  }
  for (let pass = 0; pass < 32 && frontier.length; pass++) {
    const next = [];
    for (const i of frontier) {
      const x = i % w;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (j < 0 || j >= w * h || filled[j]) continue;
        filled[j] = 1; data.copy(data, j * 4, i * 4, i * 4 + 3); next.push(j);
      }
    }
    frontier = next;
  }
  const mean = sum.map((v) => Math.round(v / n));
  for (let i = 0; i < w * h; i++) if (!filled[i]) for (let c = 0; c < 3; c++) data[i * 4 + c] = mean[c];
  return mean;
}

const SIZE = 512;
async function save(name, picture) {
  const fitted = await rawOf(asSharp(picture).resize(SIZE, SIZE, { fit: 'contain', position: 'bottom', background: { r: 0, g: 0, b: 0, alpha: 0 } }));
  const mean = bleed(fitted);
  await asSharp(fitted).webp({ quality: 86, alphaQuality: 92, exact: true }).toFile(`assets/${name}.webp`);
  console.log(name, 'average leaf colour', mean.join(','));
}

// Fir: the big branch sprig, stem already at the bottom. The white column (bark) and the strip of bits along the bottom are left out.
const fir = await rgba('fir_tree_01', 'twig_diff.jpg', 'twig_alpha.jpg');
const firBlobs = blobs(fir, (b) => b.x0 < fir.w * 0.22 || b.y1 > fir.h * 0.88);
await save('leaf-fir', cut(fir, firBlobs.id, firBlobs.list[0]));

// Jacaranda: the big frond lies with its stem to the left; stand it up.
const jac = await rgba('jacaranda_tree', 'leaves_diff.jpg', 'leaves_alpha.jpg');
const jacBlobs = blobs(jac);
await save('leaf-broad', await rawOf(asSharp(cut(jac, jacBlobs.id, jacBlobs.list[0])).rotate(-90)));

// Island tree: single leaves, gathered into a twig's worth of them fanned out from one stem.
const isle = await rgba('island_tree_01', 'leaves_diff.jpg', 'leaves_alpha.jpg');
const isleBlobs = blobs(isle);
const singles = isleBlobs.list.slice(0, 8).map((b) => cut(isle, isleBlobs.id, b));
let seed = 5;
const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const CANVAS = 1024, layers = [];
for (let i = 0; i < 46; i++) {
  const t = random(), side = random() * 2 - 1;
  const x = CANVAS / 2 + side * (130 + 270 * Math.sin(Math.PI * Math.min(1, t * 1.1)));
  const y = CANVAS * (0.82 - 0.66 * t);
  const angle = side * 70 + (random() - 0.5) * 50;
  const height = Math.round(190 + random() * 80), shade = 0.75 + random() * 0.4;
  const leaf = await asSharp(singles[i % singles.length]).resize({ height }).modulate({ brightness: shade })
    .rotate(angle, { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer({ resolveWithObject: true });
  layers.push({ input: leaf.data, left: Math.round(Math.min(CANVAS - leaf.info.width, Math.max(0, x - leaf.info.width / 2))), top: Math.round(Math.min(CANVAS - leaf.info.height, Math.max(0, y - leaf.info.height / 2))) });
}
const oak = await rawOf(sharp({ create: { width: CANVAS, height: CANVAS, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(layers).png());
await save('leaf-oak', oak);

// Bark, small: it is only ever seen on a trunk going past.
for (const [name, file] of [['bark-fir', 'fir_tree_01/bark_diff.jpg'], ['bark-fir-normal', 'fir_tree_01/bark_nor_gl.jpg'], ['bark-oak', 'island_tree_01/branches_diff.jpg']]) {
  await sharp(join(from, file)).resize(SIZE, SIZE).webp({ quality: 80 }).toFile(`assets/${name}.webp`);
}
console.log('bark done');
