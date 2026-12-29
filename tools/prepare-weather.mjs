// The skies of the snow and rain maps and the snow on their ground (all CC0, Poly Haven): downloads the originals
// into a cache folder and shrinks them into assets/.
//   node tools/prepare-weather.mjs <cache folder>
import { mkdirSync, writeFileSync, readFileSync, existsSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { FloatType } from 'three';

const cache = process.argv[2];
const HEADERS = { headers: { 'User-Agent': 'apex-rush-asset-fetch' } };
const SKIES = { snow: 'snow_field_puresky', rain: 'overcast_soil_puresky' };
const GROUND = 'snow_02';

async function save(url, path) {
  if (existsSync(path) && statSync(path).size > 0) return path;
  const response = await fetch(url, HEADERS);
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, Buffer.from(await response.arrayBuffer()));
  return path;
}
const files = async (id) => (await fetch(`https://api.polyhaven.com/files/${id}`, HEADERS)).json();

// A small high-range sky: half the size each way, written as plain RGBE pixels.
function shrinkHdr(path, out) {
  const file = readFileSync(path);
  const { data, width, height } = new HDRLoader().setDataType(FloatType).parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
  const w = width / 2, h = height / 2, pixels = Buffer.alloc(w * h * 4);
  let best = 0, at = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = [0, 1, 2].map((k) => [0, 1, width, width + 1].reduce((sum, o) => sum + data[((2 * y) * width + 2 * x + o) * 4 + k], 0) / 4);
      const light = c[0] * 0.21 + c[1] * 0.72 + c[2] * 0.07;
      if (y < h / 2 && light > best) { best = light; at = y * w + x; }
      const top = Math.max(...c);
      if (top < 1e-32) continue;
      const exponent = Math.floor(Math.log2(top)) + 1, scale = 256 / 2 ** exponent;
      pixels.set([...c.map((v) => Math.min(255, v * scale)), exponent + 128], (y * w + x) * 4);
    }
  }
  writeFileSync(out, Buffer.concat([Buffer.from(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${h} +X ${w}\n`), pixels]));
  const u = ((at % w) + 0.5) / w, v = 1 - (Math.floor(at / w) + 0.5) / h;
  return { azimuth: (u - 0.5) * Math.PI * 2, elevation: (v - 0.5) * Math.PI };
}

const suns = {};
for (const [name, id] of Object.entries(SKIES)) {
  const info = await files(id);
  const hdr = await save(info.hdri['1k'].hdr.url, join(cache, name, 'env.hdr'));
  const photo = await save(info.tonemapped.url, join(cache, name, 'background.jpg'));
  suns[name] = shrinkHdr(hdr, `assets/env-${name}.hdr`);
  await sharp(photo, { limitInputPixels: false }).resize(4096, 2048).webp({ quality: 80 }).toFile(`assets/sky-${name}.webp`);
}
writeFileSync('assets/suns.json', JSON.stringify(suns));

const ground = await files(GROUND);
for (const [map, name, quality] of [['Diffuse', 'color', 82], ['nor_gl', 'normal', 88]]) {
  const jpg = await save(ground[map]['1k'].jpg.url, join(cache, 'ground', `${name}.jpg`));
  await sharp(jpg).resize(1024, 1024).webp({ quality }).toFile(`assets/snow-${name}.webp`);
}
console.log(suns);
