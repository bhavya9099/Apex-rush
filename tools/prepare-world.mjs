// Shrinks the downloaded sky, textures and boulders into assets/, and records where the sun is in the sky.
//   node tools/prepare-world.mjs <cache folder>
import { mkdirSync, readFileSync, writeFileSync, copyFileSync, statSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { FloatType } from 'three';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, join as joinMeshes, flatten, weld, simplify, textureCompress, meshopt, getBounds } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier, MeshoptDecoder } from 'meshoptimizer';

const cache = process.argv[2];
mkdirSync('assets', { recursive: true });

// ---------- sky ----------
copyFileSync(join(cache, 'sky', 'env.hdr'), 'assets/env.hdr');
await sharp(join(cache, 'sky', 'background.jpg'), { limitInputPixels: false }).resize(4096, 2048).webp({ quality: 84 }).toFile('assets/sky.webp');

const file = readFileSync(join(cache, 'sky', 'env.hdr'));
const hdr = new HDRLoader().setDataType(FloatType).parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
let best = 0, at = 0;
for (let i = 0; i < hdr.width * Math.floor(hdr.height / 2); i++) {
  const light = hdr.data[i * 4] * 0.21 + hdr.data[i * 4 + 1] * 0.72 + hdr.data[i * 4 + 2] * 0.07;
  if (light > best) { best = light; at = i; }
}
const u = ((at % hdr.width) + 0.5) / hdr.width, v = 1 - (Math.floor(at / hdr.width) + 0.5) / hdr.height;
const sun = { azimuth: (u - 0.5) * Math.PI * 2, elevation: (v - 0.5) * Math.PI, brightness: Math.round(best) };
writeFileSync('assets/sun.json', JSON.stringify(sun));
console.log('sun in the sky picture: elevation', (sun.elevation * 180 / Math.PI).toFixed(1), 'degrees, brightness', sun.brightness);

// ---------- ground and road textures ----------
const SIZES = { color: [1024, 82], normal: [1024, 90], rough: [512, 80] };
for (const id of readdirSync(join(cache, 'tex'))) {
  for (const name of readdirSync(join(cache, 'tex', id))) {
    const kind = name.replace('.jpg', ''), [size, quality] = SIZES[kind];
    if (kind === 'rough' && id !== 'asphalt_track') continue;
    if (kind === 'normal' && id === 'aerial_grass_rock') continue;
    await sharp(join(cache, 'tex', id, name)).resize(size, size).webp({ quality }).toFile(`assets/${id}-${kind}.webp`);
  }
}

// ---------- boulders ----------
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
for (const [id, out, wanted] of [['namaqualand_boulder_02', 'boulder', 900], ['coast_rocks_01', 'coast-rock', 2400]]) {
  const doc = await io.read(join(cache, 'models', id, `${id}.gltf`));
  const count = () => doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((s, p) => s + p.getIndices().getCount() / 3, 0);
  await doc.transform(dedup(), flatten(), joinMeshes(), weld());
  const before = count();
  await doc.transform(
    simplify({ simplifier: MeshoptSimplifier, ratio: wanted / before, error: 0.05 }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 85 }),
    prune(),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );
  await io.write(`assets/${out}.glb`, doc);
  const b = getBounds(doc.getRoot().listScenes()[0]);
  console.log(out, before, '->', count(), 'triangles, size', b.max.map((n, i) => (n - b.min[i]).toFixed(1)).join(' x '), 'm');
}

const total = readdirSync('assets').reduce((s, f) => s + statSync(join('assets', f)).size, 0);
for (const f of readdirSync('assets')) console.log(f.padEnd(34), (statSync(join('assets', f)).size / 1024).toFixed(0), 'KB');
console.log('assets total', (total / 1e6).toFixed(1), 'MB');
