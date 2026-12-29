// Downloads the free (CC0) Poly Haven originals into a cache folder.
//   node tools/fetch-assets.mjs <cache folder>
import { mkdirSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';

const cache = process.argv[2];
const HEADERS = { headers: { 'User-Agent': 'apex-rush-asset-fetch' } };
export const SKY = 'kloppenheim_06_puresky';
const TEXTURES = ['asphalt_track', 'rocky_terrain_02', 'aerial_grass_rock', 'rock_face', 'coast_sand_01', 'gravelly_sand'];
// Only the twig, leaf and bark photographs of these trees are wanted; tools/prepare-trees.mjs cuts them up.
const TREES = { fir_tree_01: ['twig_diff', 'twig_alpha', 'bark_diff', 'bark_nor_gl'], jacaranda_tree: ['leaves_diff', 'leaves_alpha'], island_tree_01: ['leaves_diff', 'leaves_alpha', 'branches_diff'] };
const MODELS = ['grass_medium_01', 'namaqualand_boulder_02', 'coast_rocks_01'];

async function save(url, path) {
  if (existsSync(path) && statSync(path).size > 0) return 0;
  const response = await fetch(url, HEADERS);
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  const data = Buffer.from(await response.arrayBuffer());
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, data);
  return data.length;
}
const files = async (id) => (await fetch(`https://api.polyhaven.com/files/${id}`, HEADERS)).json();

let bytes = 0;
const sky = await files(SKY);
bytes += await save(sky.hdri['1k'].hdr.url, join(cache, 'sky', 'env.hdr'));
bytes += await save(sky.tonemapped.url, join(cache, 'sky', 'background.jpg'));
for (const id of TEXTURES) {
  const info = await files(id);
  for (const [map, name] of [['Diffuse', 'color'], ['nor_gl', 'normal'], ['Rough', 'rough']]) {
    if (info[map]) bytes += await save(info[map]['1k'].jpg.url, join(cache, 'tex', id, `${name}.jpg`));
  }
}
for (const [id, maps] of Object.entries(TREES)) {
  const info = await files(id);
  for (const map of maps) bytes += await save(info[map]['2k'].jpg.url, join(cache, 'trees', id, `${map}.jpg`));
}
for (const id of MODELS) {
  const gltf = (await files(id)).gltf['1k'].gltf;
  bytes += await save(gltf.url, join(cache, 'models', id, `${id}.gltf`));
  for (const [path, file] of Object.entries(gltf.include)) bytes += await save(file.url, join(cache, 'models', id, path));
  console.log('got', id);
}
console.log(`downloaded ${(bytes / 1e6).toFixed(0)} MB`);
