// Photographs the scanned Poly Haven trees and plants (millions of triangles) into flat cut-outs the game can
// draw by the thousand.   PLAYWRIGHT_CORE=<path> node tools/bake-foliage.mjs <cache folder>
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import sharp from 'sharp';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE ?? 'playwright-core');
const cache = process.argv[2];

// name in the game -> model, which of its plants to use, how many copies bunched how far apart (metres),
// how many pictures (turned round the plant) and picture height in pixels
const PLANTS = {
  grass: { model: "grass_medium_01", parts: ["mid_a", "mid_b", "mid_c", "tall_a", "tall_b", "large_b", "small_b"].map((n) => "grass_medium_01_" + n + "_LOD0"), copies: 46, spread: 0.3, views: 1, pixels: 256 },
};

const studio = `
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setClearColor(0x000000, 0);
window.bake = async (url, { views, pixels, parts, copies, spread = 0 }) => {
  const gltf = await new GLTFLoader().loadAsync(url);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x5a4a38, 2.5));
  const top = new THREE.DirectionalLight(0xffffff, 1.3); top.position.set(0.3, 1, 0.25); scene.add(top);
  let plant = gltf.scene;
  if (parts) {
    // Pick the wanted plants out of the pack and bunch copies of them round one spot.
    let seed = 7; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    plant = new THREE.Group();
    for (let i = 0; i < (copies ?? parts.length); i++) {
      const source = gltf.scene.getObjectByName(parts[i % parts.length]);
      if (!source) throw new Error("no plant called " + parts[i % parts.length]);
      const piece = source.clone(); const r = Math.sqrt(rand()) * spread, a = rand() * Math.PI * 2;
      piece.position.set(Math.cos(a) * r, source.position.y, Math.sin(a) * r);
      piece.rotation.y += copies ? rand() * Math.PI * 2 : 0;
      plant.add(piece);
    }
  }
  const holder = new THREE.Group(); holder.add(plant); scene.add(holder);
  plant.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material; m.side = THREE.DoubleSide; m.metalness = 0; m.roughness = 1;
    if (m.alphaMap || m.transparent || m.alphaTest) { m.transparent = false; m.alphaTest = 0.4; m.depthWrite = true; }
  });
  const box = new THREE.Box3().setFromObject(plant, true);
  const centre = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  plant.position.set(-centre.x, -box.min.y, -centre.z);
  const width = Math.hypot(size.x, size.z) * 0.92, height = size.y;
  const w = Math.min(2048, Math.round(pixels * width / height)), h = pixels;
  renderer.setSize(w * 2, h * 2, false);
  const camera = new THREE.OrthographicCamera(-width / 2, width / 2, height, 0, 0.01, 200);
  camera.position.set(0, 0, 100);
  const pictures = [];
  for (let v = 0; v < views; v++) {
    holder.rotation.y = (v / views) * Math.PI;
    renderer.render(scene, camera);
    // Downscale for smooth edges, then bleed leaf colour into the see-through pixels so no dark fringe shows.
    const small = document.createElement('canvas'); small.width = w; small.height = h;
    const g = small.getContext('2d', { willReadFrequently: true }); g.drawImage(renderer.domElement, 0, 0, w, h);
    const img = g.getImageData(0, 0, w, h), d = img.data;
    const filled = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) filled[i] = d[i * 4 + 3] > 24 ? 1 : 0;
    let frontier = [];
    for (let i = 0; i < w * h; i++) if (filled[i]) frontier.push(i);
    for (let pass = 0; pass < 24 && frontier.length; pass++) {
      const next = [];
      for (const i of frontier) {
        const x = i % w;
        for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
          if (j < 0 || j >= w * h || filled[j]) continue;
          filled[j] = 1; d[j * 4] = d[i * 4]; d[j * 4 + 1] = d[i * 4 + 1]; d[j * 4 + 2] = d[i * 4 + 2];
          next.push(j);
        }
      }
      frontier = next;
    }
    const out = new Uint8Array(d.buffer);
    let binary = '';
    for (let i = 0; i < out.length; i += 0x8000) binary += String.fromCharCode.apply(null, out.subarray(i, i + 0x8000));
    pictures.push({ w, h, data: btoa(binary) });
  }
  return { width, height, pictures };
};
`;

const bundle = (await build({ stdin: { contents: studio, resolveDir: process.cwd(), loader: 'js' }, bundle: true, format: 'iife', write: false })).outputFiles[0].text;
const TYPES = { '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream', '.jpg': 'image/jpeg', '.png': 'image/png' };
const server = createServer((req, res) => {
  const path = decodeURIComponent(req.url.split('?')[0]);
  if (path === '/') { res.setHeader('Content-Type', 'text/html'); return res.end('<!doctype html><script src="studio.js"></script>'); }
  if (path === '/studio.js') { res.setHeader('Content-Type', 'text/javascript'); return res.end(bundle); }
  const file = join(cache, 'models', path);
  if (path.includes('..') || !existsSync(file)) { res.statusCode = 404; return res.end(); }
  res.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream');
  res.end(readFileSync(file));
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));

const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'] });
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('page error', e.message));
await page.goto(`http://127.0.0.1:${server.address().port}/`);
const sizes = {};
for (const [name, plant] of Object.entries(PLANTS)) {
  const result = await page.evaluate(([url, spec]) => window.bake(url, spec), [`/${plant.model}/${plant.model}.gltf`, plant]);
  sizes[name] = { width: +result.width.toFixed(2), height: +result.height.toFixed(2), views: plant.views };
  // All the views of one plant side by side in one picture. "exact" keeps the leaf colour under the see-through
  // pixels, so no dark fringe appears when the graphics card shrinks it.
  const { w, h } = result.pictures[0], row = w * 4, wide = Buffer.alloc(row * plant.views * h);
  result.pictures.forEach((picture, v) => {
    const from = Buffer.from(picture.data, "base64");
    for (let y = 0; y < h; y++) from.copy(wide, y * row * plant.views + v * row, y * row, (y + 1) * row);
  });
  await sharp(wide, { raw: { width: w * plant.views, height: h, channels: 4 } }).webp({ quality: 82, alphaQuality: 90, exact: true }).toFile(`assets/plant-${name}.webp`);
  console.log(name, JSON.stringify(sizes[name]), `${result.pictures[0].w}x${result.pictures[0].h}`);
}
writeFileSync('assets/plants.json', JSON.stringify(sizes));
await browser.close();
server.close();
