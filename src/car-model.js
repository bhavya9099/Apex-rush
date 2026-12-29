// The player's car: the loaded model, repainted and wired up so its wheels steer and spin and its lamps work.
// Faces +z, sits on y = 0, origin midway between the axles.
import * as THREE from 'three';

const WHEEL_R = 0.385;
// Where the nitro flames come out of the tail.
const JETS = [[-0.42, 0.43, -1.9], [0.42, 0.43, -1.9]];

// The shade under the car: a soft body shape, darker where it sits low and darkest where each tyre meets the road.
function contactShadow(wheels) {
  const W = 2.75, L = 5.1, Z = 0.22, PX = 100;
  const c = document.createElement('canvas');
  c.width = W * PX; c.height = L * PX;
  const g = c.getContext('2d');
  const across = (x) => (x + W / 2) * PX, along = (z) => (z - Z + L / 2) * PX;
  // Each shape is drawn far off the picture and only its blurred shadow lands on it.
  const soft = (blur, alpha, shape) => {
    g.save();
    g.shadowColor = `rgba(0,0,0,${alpha})`;
    g.shadowBlur = blur;
    g.shadowOffsetX = 2000;
    g.translate(-2000, 0);
    g.beginPath();
    shape();
    g.fill();
    g.restore();
  };
  soft(40, 0.65, () => g.roundRect(across(-1.02), along(-2.15), 2.04 * PX, 4.45 * PX, 70));
  soft(22, 0.7, () => g.roundRect(across(-0.82), along(-1.75), 1.64 * PX, 3.6 * PX, 36));
  for (const w of wheels) soft(12, 0.95, () => g.ellipse(across(w.x), along(w.z), 0.19 * PX, 0.34 * PX, 0, 0, Math.PI * 2));
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(W, L).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }),
  );
  mesh.position.set(0, 0.012, Z);
  return mesh;
}

export function createCarModel(source, { paint = '#a8071c' } = {}) {
  const group = new THREE.Group();
  group.add(source);
  const body = source.getObjectByName('body');

  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x060a0e, roughness: 0.09, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.06, transparent: true, opacity: 0.74, envMapIntensity: 1.5,
  });
  const materials = {};
  source.traverse((o) => {
    if (!o.isMesh) return;
    if (o.material.name === 'Glass') o.material = glass;
    materials[o.material.name] = o.material;
    o.castShadow = o.material !== glass;
  });

  const lacquer = materials['Paint 1 Carmine'];
  Object.assign(lacquer, { metalness: 0.62, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.15 });
  materials.Rim2.roughness = 0.2;             // mirror-bright rims flickered with glints
  lacquer.normalScale.multiplyScalar(0.3);    // the metal flake read as grain at this size
  const brakeLamp = materials.Brakelight, tail = brakeLamp.emissiveIntensity;

  const wheels = ['FL', 'FR', 'RL', 'RR'].map((at) => ({
    holder: source.getObjectByName(`wheel_${at}`), spinner: source.getObjectByName(`spin_${at}`), front: at[0] === 'F',
  }));

  const exhausts = JETS.map(([x, y, z]) => {
    const tip = new THREE.Object3D();
    tip.position.set(x, y, z);
    body.add(tip);
    return tip;
  });
  group.updateMatrixWorld(true);
  const shadow = contactShadow(wheels.map((w) => group.worldToLocal(w.holder.getWorldPosition(new THREE.Vector3()))));
  group.add(shadow);

  const setPaint = (hex) => lacquer.color.set(hex);
  setPaint(paint);

  return {
    group,
    body,
    exhausts,
    shadow,
    wheelRadius: WHEEL_R,
    setPaint,
    // Swaps what the paint, glass and metal mirror: a live picture of the surroundings, or (null) just the sky.
    setReflection(texture) {
      for (const material of [...Object.values(materials), glass]) {
        material.envMap = texture;
        material.needsUpdate = true;
      }
    },
    update({ steer = 0, spin = 0, roll = 0, pitch = 0, brake = false }) {
      for (const w of wheels) {
        if (w.front) w.holder.rotation.y = -steer * 0.42;
        w.spinner.rotation.x = (w.spinner.rotation.x + spin) % (Math.PI * 2);
      }
      body.rotation.z = roll;
      body.rotation.x = pitch;
      brakeLamp.emissiveIntensity = brake ? tail * 5 : tail;
    },
  };
}
