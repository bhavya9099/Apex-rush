// The rival cars: copies of the player's model, made light enough that five of them cost little.
// The inside is left out (it cannot be seen through their dark glass), fine trim is thinned,
// and a car further off is drawn with a much simpler shape.
import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';

const UNSEEN = /^Interior|BrakePad/;
const FAR_AWAY = 28;              // metres from the camera where the simple shape takes over
const WHEEL_AT = ['FL', 'FR', 'RL', 'RR'];

// The same points joined up with fewer triangles.
function thinned(geometry, ratio, error) {
  const index = geometry.index;
  if (!index || index.count < 1800) return geometry;
  const at = geometry.attributes.position, points = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) points.set([at.getX(i), at.getY(i), at.getZ(i)], i * 3);
  const [indices] = MeshoptSimplifier.simplify(Uint32Array.from(index.array), points, 3, Math.floor((index.count * ratio) / 3) * 3, error);
  const out = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes)) out.setAttribute(name, attribute);
  out.setIndex(new THREE.BufferAttribute(indices, 1));
  return out;
}

const called = (mesh, pattern) => pattern.test(mesh.name) || pattern.test(mesh.parent?.name ?? '');

// `source` is the loaded car the player's model uses; `shadow` the soft shade drawn under a car.
export async function createRivalModels(source, shadow, count) {
  await MeshoptSimplifier.ready;
  const template = source.clone(true);
  const unseen = [];
  template.traverse((o) => { if (UNSEEN.test(o.name)) unseen.push(o); });
  unseen.forEach((o) => o.removeFromParent());

  // Rivals keep their own materials, so what is done to the player's car does not touch them.
  const shared = new Map();
  const own = (material) => {
    if (!shared.has(material)) {
      const copy = material.transparent
        // Opaque dark glass: there is nothing behind it to see.
        ? new THREE.MeshStandardMaterial({ name: material.name, color: 0x05080c, roughness: 0.04, metalness: 0.7, envMapIntensity: 1.6 })
        : material.clone();
      copy.envMap = null;
      shared.set(material, copy);
    }
    return shared.get(material);
  };

  const shapes = new Map();       // full shape -> [near, far]
  const simple = new Map();       // near shape -> far shape (not in userData: cloning would turn it into text)
  template.traverse((o) => {
    if (!o.isMesh) return;
    const full = o.geometry;
    if (!shapes.has(full)) {
      const trim = called(o, /Gasket/), rim = called(o, /Rim/);
      const near = trim ? thinned(full, 0.2, 0.02) : rim ? thinned(full, 0.35, 0.02) : full;
      shapes.set(full, [near, thinned(full, trim ? 0.04 : 0.12, 0.08)]);
    }
    const [near, far] = shapes.get(full);
    simple.set(near, far);
    o.geometry = near;
    o.castShadow = /^Paint/.test(o.material.name);
    o.material = own(o.material);
  });

  return Array.from({ length: count }, () => {
    const body = template.clone(true);
    const meshes = [], mine = new Map();
    let paint = null, lamp = null;
    body.traverse((o) => {
      if (!o.isMesh) return;
      meshes.push({ mesh: o, near: o.geometry, far: simple.get(o.geometry) });
      const name = o.material.name;
      if (name !== 'Paint 1 Carmine' && name !== 'Brakelight') return;
      if (!mine.has(o.material)) mine.set(o.material, o.material.clone());
      o.material = mine.get(o.material);
      if (name === 'Brakelight') lamp = o.material; else paint = o.material;
    });
    const tail = lamp?.emissiveIntensity ?? 0;
    const wheels = WHEEL_AT.map((at) => ({ holder: body.getObjectByName(`wheel_${at}`), spinner: body.getObjectByName(`spin_${at}`), front: at[0] === 'F' }));
    const shell = body.getObjectByName('body');

    const group = new THREE.Group();
    group.rotation.order = 'YXZ';
    group.add(body, shadow.clone());
    group.visible = false;
    let far = false;

    return {
      group,
      setPaint(hex) { paint?.color.set(hex); },
      // Picks the detailed or the simple shape.
      setDistance(metres) {
        const next = metres > FAR_AWAY;
        if (next === far) return;
        far = next;
        for (const part of meshes) part.mesh.geometry = far ? part.far : part.near;
      },
      update({ steer = 0, spin = 0, roll = 0, pitch = 0, brake = false }) {
        for (const w of wheels) {
          if (w.front) w.holder.rotation.y = -steer * 0.42;
          w.spinner.rotation.x = (w.spinner.rotation.x + spin) % (Math.PI * 2);
        }
        shell.rotation.z = roll;
        shell.rotation.x = pitch;
        if (lamp) lamp.emissiveIntensity = brake ? tail * 5 : tail;
      },
    };
  });
}
