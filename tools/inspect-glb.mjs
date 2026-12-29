// Prints the parts of a .glb with their sizes, and can dump its pictures into a folder.
import { writeFileSync } from 'node:fs';
import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

const [file, dump] = process.argv.slice(2);
await MeshoptDecoder.ready;
const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }).read(file);
const scene = doc.getRoot().listScenes()[0];
const fmt = (v) => v.map((n) => n.toFixed(2)).join(',');
console.log('scene bounds', fmt(getBounds(scene).min), '->', fmt(getBounds(scene).max));
const walk = (node, depth) => {
  const mesh = node.getMesh();
  const prims = mesh ? mesh.listPrimitives() : [];
  const tris = prims.reduce((s, p) => s + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0);
  const b = getBounds(node);
  console.log('  '.repeat(depth) + (node.getName() || '(unnamed)'), 'at', fmt(node.getWorldTranslation()), 'tris', tris,
    mesh ? `[${[...new Set(prims.map((p) => p.getMaterial()?.getName()))].join('/')}] ${fmt(b.min)} ${fmt(b.max)}` : '');
  node.listChildren().forEach((c) => walk(c, depth + 1));
};
scene.listChildren().forEach((n) => walk(n, 0));
for (const m of doc.getRoot().listMaterials()) {
  const slots = ['BaseColor', 'Normal', 'Emissive', 'MetallicRoughness', 'Occlusion'].map((s) => [s, m[`get${s}Texture`]()]).filter(([, t]) => t);
  if (slots.length) console.log('material', m.getName(), slots.map(([s, t]) => `${s}=${doc.getRoot().listTextures().indexOf(t)}:${t.getName() || t.getURI()}`).join(' '));
}
if (dump) doc.getRoot().listTextures().forEach((t, i) => writeFileSync(`${dump}/${i}-${(t.getName() || 'tex').replace(/\W/g, '_')}.png`, t.getImage()));
