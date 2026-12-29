// Turns the Khronos "Car Concept" download into the game's car:
// company logos removed, parts merged so it draws quickly, wheels kept separate so they can turn.
//   node tools/prepare-car.mjs <CarConcept.glb> assets/car.glb
import { statSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, join, weld, simplify, textureCompress, meshopt, transformMesh } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';

const [source, output] = process.argv.slice(2);
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(source);
const root = doc.getRoot();

// Paint colour variants and see-through glass need renderer work the game does its own way.
for (const name of ['KHR_materials_variants', 'KHR_materials_transmission']) {
  root.listExtensionsUsed().find((e) => e.extensionName === name)?.dispose();
}

// Pictures 3, 10 and 11 of this file carry the Khronos and 3D Commerce logos, which the licence does not cover.
const textures = root.listTextures();
const logos = new Set([textures[3], textures[10], textures[11]]);
const plate = await sharp(Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="512" height="160"><rect width="512" height="160" fill="#e9edf2"/>'
  + '<rect x="8" y="8" width="496" height="144" rx="14" fill="none" stroke="#1b1d22" stroke-width="8"/>'
  + '<text x="256" y="116" font-family="Arial" font-weight="700" font-size="96" text-anchor="middle" fill="#15171c">APEX 01</text></svg>',
)).png().toBuffer();
const plateTexture = doc.createTexture('plate').setMimeType('image/png').setImage(plate);
for (const material of root.listMaterials()) {
  if (logos.has(material.getEmissiveTexture())) material.setEmissiveTexture(null).setEmissiveFactor([0, 0, 0]);
  if (logos.has(material.getNormalTexture())) material.setNormalTexture(null);
  if (logos.has(material.getBaseColorTexture())) material.setBaseColorTexture(material.getName() === 'License' ? plateTexture : null);
  if (material.getName() === 'Tireside') material.setBaseColorFactor([0.012, 0.012, 0.013, 1]).setRoughnessFactor(0.72);
}

// Regroup: body, and for each wheel a spinning part and a fixed brake caliper.
const scene = root.listScenes()[0];
const WHEELS = { WheelFrontL: 'FL', WheelFrontR: 'FR', WheelRearL: 'RL', WheelRearR: 'RR' };
const found = [];
const walk = (node, wheel) => {
  const inWheel = WHEELS[node.getName()] ? node : wheel;
  if (node.getMesh()) found.push({ node, wheel: inWheel, matrix: node.getWorldMatrix(), centre: inWheel?.getWorldTranslation() });
  node.listChildren().forEach((child) => walk(child, inWheel));
};
scene.listChildren().forEach((node) => walk(node, null));
const old = [];
scene.traverse((node) => old.push(node));

// The download poses its front wheels turned. The brake disc's axle says by how much, so they can be set straight.
const turned = new Map();
for (const { node, wheel, matrix, centre } of found) {
  if (!wheel || !node.getName().includes('BrakeDisc')) continue;
  const points = node.getMesh().listPrimitives().flatMap((p) => {
    const a = p.getAttribute('POSITION'), v = [0, 0, 0];
    return Array.from({ length: a.getCount() }, (_, i) => {
      a.getElement(i, v);
      return [0, 2].map((r) => matrix[r] * v[0] + matrix[r + 4] * v[1] + matrix[r + 8] * v[2] + matrix[r + 12] - centre[r]);
    });
  });
  const mean = [0, 1].map((k) => points.reduce((t, p) => t + p[k], 0) / points.length);
  let xx = 0, xz = 0, zz = 0;
  for (const p of points) { const x = p[0] - mean[0], z = p[1] - mean[1]; xx += x * x; xz += x * z; zz += z * z; }
  let axle = 0.5 * Math.atan2(2 * xz, xx - zz) + Math.PI / 2;          // the direction in which the disc is thinnest
  if (Math.cos(axle) < 0) axle += Math.PI;
  turned.set(WHEELS[wheel.getName()], Math.atan2(-Math.sin(axle), Math.cos(axle)));
}
console.log('wheels were turned by (degrees):', Object.fromEntries([...turned].map(([k, a]) => [k, +(a * 180 / Math.PI).toFixed(1)])));

const body = doc.createNode('body');
const groups = new Map();
for (const { node, wheel, matrix, centre } of found) {
  if (node.getName() === 'InteriorSteeringEmblem') continue;          // a badge
  const mesh = node.getMesh().clone();
  let parent = body;
  const local = [...matrix];
  if (wheel) {
    const key = WHEELS[wheel.getName()];
    if (!groups.has(key)) {
      const holder = doc.createNode(`wheel_${key}`).setTranslation(centre);
      const spin = doc.createNode(`spin_${key}`);
      holder.addChild(spin);
      groups.set(key, { holder, spin });
    }
    parent = node.getName().includes('BrakePad') ? groups.get(key).holder : groups.get(key).spin;
    local[12] -= centre[0]; local[13] -= centre[1]; local[14] -= centre[2];
  }
  transformMesh(mesh, local);
  if (wheel) {
    const a = turned.get(WHEELS[wheel.getName()]) ?? 0, c = Math.cos(a), n = Math.sin(a);
    transformMesh(mesh, [c, 0, n, 0, 0, 1, 0, 0, -n, 0, c, 0, 0, 0, 0, 1]);
  }
  for (const prim of mesh.listPrimitives()) prim.setAttribute('TANGENT', null);
  parent.addChild(doc.createNode(node.getName()).setMesh(mesh));
}
old.forEach((node) => node.dispose());
scene.addChild(body);
for (const { holder } of groups.values()) scene.addChild(holder);

await doc.transform(
  prune(),
  dedup(),
  join({ keepNamed: false }),
  weld(),
  // No thinning of triangles: it left ripples in the reflections on the body panels.
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 88 }),
  prune(),
  meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
);
await io.write(output, doc);

const triangles = root.listMeshes().flatMap((m) => m.listPrimitives()).reduce((s, p) => s + p.getIndices().getCount() / 3, 0);
console.log(`${output}: ${(statSync(output).size / 1e6).toFixed(2)} MB, ${triangles} triangles, ${root.listMeshes().length} meshes, ${root.listMaterials().length} materials`);
