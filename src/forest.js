// The woods and thickets. Trees near the camera are real 3D ones (trees.js). Farther off each is a single flat picture of
// that same tree, photographed at start-up together with the way its leaves face, so the sun lights both alike.
import * as THREE from 'three';
import { makeConifer, makeBroadleaf, makeBush, seeded } from './trees.js';

const PICTURE = 768;                   // height in pixels of the far-off pictures
// kind -> the two shapes of it, the leaf photo on each, that photo's average colour, and how much to brighten it
const KINDS = {
  conifer: { bark: 'fir', shapes: [
    { make: makeConifer, seed: 1, height: 14, leaf: 'fir', mean: [75, 90, 44], tone: 1.5 },
    { make: makeConifer, seed: 4, height: 12, leaf: 'fir', mean: [75, 90, 44], tone: 1.25 },
  ] },
  broadleaf: { bark: 'oak', shapes: [
    { make: makeBroadleaf, seed: 2, height: 10, leaf: 'oak', mean: [87, 95, 25], tone: 1.05 },
    { make: makeBroadleaf, seed: 6, height: 11, leaf: 'broad', mean: [111, 123, 64], tone: 0.95 },
  ] },
  // Small things can swap to their flat picture much sooner.
  bush: { reach: 0.6, shapes: [
    { make: makeBush, seed: 8, height: 1.4, leaf: 'oak', mean: [87, 95, 25], tone: 1.05 },
    { make: makeBush, seed: 9, height: 1.2, leaf: 'broad', mean: [111, 123, 64], tone: 0.8 },
  ] },
};

// Leaves have no shine, keep their thickness at a distance, and glow when the low sun is behind them.
function dress(material, uniforms, card) {
  material.customProgramCacheKey = () => (card ? 'tree-card' : 'tree-leaf');
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uSun; uniform sampler2D uFacing; uniform float uSnow; uniform float uGlow; uniform vec3 uTint;
        ${card ? 'varying vec3 vRight; varying vec3 vAhead; varying float vFlip;' : ''}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 texel = vMapUv * vec2(textureSize(map, 0));
        float shrink = max(dot(dFdx(texel), dFdx(texel)), dot(dFdy(texel), dFdy(texel)));
        diffuseColor.a *= 1.0 + max(0.0, 0.5 * log2(shrink)) * 0.22;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        diffuseColor.rgb *= uTint;
        // Snow lies on whatever faces the sky, raggedly.
        float skyward = (vec4(normal, 0.0) * viewMatrix).y;
        float ragged = fract(sin(dot(floor(vMapUv * 90.0), vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.68, 0.76), uSnow * smoothstep(-0.2, 0.55, skyward + ragged * 0.8));
        float through = pow(max(dot(-normalize(vViewPosition), mat3(viewMatrix) * uSun), 0.0), 5.0);
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.72, 0.3) * through * 0.9 * uGlow;`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor = vec3(0.0); material.specularColorBlended = vec3(0.0); material.specularF90 = 0.0;');
    if (card) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `
        vec3 baked = texture2D(uFacing, vMapUv).xyz * 2.0 - 1.0;
        normal = normalize((viewMatrix * vec4(vRight * baked.x * vFlip + vec3(0.0, baked.y, 0.0) + vAhead * baked.z, 0.0)).xyz);`);
      // The flat picture turns to face the camera, and hides where the 3D tree stands in for it.
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uNear; varying vec3 vRight; varying vec3 vAhead; varying float vFlip;')
        .replace('#include <uv_vertex>', `#include <uv_vertex>
          vec3 base = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          vFlip = fract(base.x * 0.7393 + base.z * 0.3183) < 0.5 ? -1.0 : 1.0;
          if (vFlip < 0.0) vMapUv.x = 1.0 - vMapUv.x;`)
        .replace('#include <project_vertex>', `
          float grown = length(instanceMatrix[1].xyz);
          vec2 toward = cameraPosition.xz - base.xz;
          float away = length(toward);
          vAhead = vec3(toward.x, 0.0, toward.y) / max(away, 0.001);
          vRight = vec3(vAhead.z, 0.0, -vAhead.x);
          vec4 mvPosition = viewMatrix * vec4(base + (vRight * position.x + vec3(0.0, position.y, 0.0)) * grown, 1.0);
          gl_Position = away < uNear ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mvPosition;`);
    } else {
      // Both faces of a leaf card keep the outward normal; three.js would turn it round on the back face.
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal *= faceDirection; nonPerturbedNormal *= faceDirection;');
    }
  };
  return material;
}

// Photographs one tree from the side: its colours, and which way each leaf faces.
function photograph(renderer, tree, leaves, bark, mean, height) {
  const width = tree.radius * 2;
  const camera = new THREE.OrthographicCamera(-tree.radius, tree.radius, height, 0, 1, 200);
  camera.position.z = 100;
  const facing = (map, cut) => new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, cut: { value: cut } },
    side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vFace; varying vec2 vUv; void main() { vFace = normal; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D map; uniform float cut; varying vec3 vFace; varying vec2 vUv; void main() { if (texture2D(map, vUv).a < cut) discard; gl_FragColor = vec4(normalize(vFace) * 0.5 + 0.5, 1.0); }',
  });
  // Behind the tree goes see-through leaf colour, so shrinking the picture leaves no dark rim.
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { colour: { value: new THREE.Color() } },
    depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform vec3 colour; void main() { gl_FragColor = vec4(colour, 0.0); }',
  }));
  backdrop.renderOrder = -1;
  backdrop.frustumCulled = false;

  const picture = (colorSpace, behind, leafMaterial, woodMaterial) => {
    const tall = tree.wood ? PICTURE : PICTURE / 4;
    const target = new THREE.WebGLRenderTarget(Math.round((tall * width) / height), tall, { colorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    target.texture.anisotropy = 4;
    const scene = new THREE.Scene();
    backdrop.material.uniforms.colour.value.copy(behind);
    scene.add(backdrop, new THREE.Mesh(tree.leaves, leafMaterial));
    if (tree.wood) scene.add(new THREE.Mesh(tree.wood, woodMaterial));
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    return target.texture;
  };
  const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  white.needsUpdate = true;
  return {
    colour: picture(
      THREE.SRGBColorSpace, new THREE.Color().setRGB(mean[0] / 255, mean[1] / 255, mean[2] / 255, THREE.SRGBColorSpace),
      new THREE.MeshBasicMaterial({ map: leaves, vertexColors: true, alphaTest: 0.45, side: THREE.DoubleSide }),
      bark && new THREE.MeshBasicMaterial({ map: bark }),     // bushes have no wood
    ),
    facing: picture(THREE.NoColorSpace, new THREE.Color(0.5, 0.5, 1), facing(leaves, 0.45), facing(white, 0)),
  };
}

// The trees themselves and their photographs look the same on every map (snow and tint are added as they are drawn),
// so they are made once and shared.
const made = new Map();
function makeShape(renderer, assets, key, spec, bark) {
  if (!made.has(key)) {
    const tree = spec.make(seeded(spec.seed), { height: spec.height });
    tree.leaves.computeBoundingBox();
    const height = Math.max(tree.height, tree.leaves.boundingBox.max.y) * 1.04;
    made.set(key, { tree, height, taken: photograph(renderer, tree, assets.leaves[spec.leaf], assets.bark[bark], spec.mean, height) });
  }
  return made.get(key);
}

// `sites` lists where every tree stands: { kind, x, y, z, ry, s, shade: THREE.Color }.
export function createForest(scene, renderer, assets, sites, sunDirection, { near = 150, snow = 0, glow = 1, tint = [1, 1, 1] } = {}) {
  const sun = { value: sunDirection.clone().normalize() };
  const weather = { uSnow: { value: snow }, uGlow: { value: glow }, uTint: { value: new THREE.Vector3(...tint) } };
  const shapes = [];
  for (const [kind, { bark, reach = 1, shapes: list }] of Object.entries(KINDS)) {
    const close = near * reach;
    const mine = sites.filter((site) => site.kind === kind);
    list.forEach((spec, index) => {
      const at = mine.filter((_, i) => i % list.length === index);
      if (!at.length) return;                  // no broadleaf trees up in the snow
      const { tree, height, taken } = makeShape(renderer, assets, `${kind}${index}`, spec, bark);
      const map = assets.leaves[spec.leaf], skin = assets.bark[bark];
      const matrices = at.map((t) => new THREE.Matrix4().compose(
        new THREE.Vector3(t.x, t.y, t.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), t.ry), new THREE.Vector3(t.s, t.s, t.s)));

      const leafMaterial = dress(new THREE.MeshStandardMaterial({ map, alphaTest: 0.45, alphaToCoverage: true, vertexColors: true, side: THREE.DoubleSide, roughness: 0.95 }), { ...weather, uSun: sun, uFacing: { value: null } }, false);
      leafMaterial.color.setScalar(spec.tone);
      const wood = tree.wood && new THREE.InstancedMesh(tree.wood, new THREE.MeshStandardMaterial({ map: skin, normalMap: bark === 'fir' ? assets.bark.firNormal : null, roughness: 1, color: new THREE.Color().setScalar(1.3) }), at.length);
      const leaves = new THREE.InstancedMesh(tree.leaves, leafMaterial, at.length);
      at.forEach((t, i) => leaves.setColorAt(i, t.shade));
      const solid = [wood, leaves].filter(Boolean);
      for (const mesh of solid) {
        mesh.castShadow = true;
        mesh.frustumCulled = false;
        mesh.count = 0;
        scene.add(mesh);
      }

      const card = new THREE.PlaneGeometry(tree.radius * 2, height).translate(0, height / 2, 0);
      const uNear = { value: close };
      const cardMaterial = dress(new THREE.MeshStandardMaterial({ map: taken.colour, alphaTest: 0.45, alphaToCoverage: true, roughness: 0.95 }), { ...weather, uSun: sun, uFacing: { value: taken.facing }, uNear }, true);
      cardMaterial.color.setScalar(spec.tone);
      const far = new THREE.InstancedMesh(card, cardMaterial, at.length);
      at.forEach((t, i) => { far.setMatrixAt(i, matrices[i]); far.setColorAt(i, t.shade); });
      far.frustumCulled = false;
      scene.add(far);

      shapes.push({ at, matrices, solid, leaves, close, uNear });
    });
  }

  const looking = new THREE.Vector3();
  let lastX = Infinity, lastZ = 0, lastFx = 0, lastFz = 0;
  return {
    // Every tree as its flat picture, near ones too: far cheaper, and good enough for a reflection.
    flat(on) {
      for (const { solid, close, uNear } of shapes) {
        for (const mesh of solid) mesh.visible = !on;
        uNear.value = on ? 0 : close;
      }
    },
    // Hands the trees round the camera over to their 3D versions. Call after the camera has moved.
    update(camera) {
      camera.getWorldDirection(looking);
      const x = camera.position.x, z = camera.position.z, flat = Math.hypot(looking.x, looking.z) || 1;
      const fx = looking.x / flat, fz = looking.z / flat;
      if (Math.hypot(x - lastX, z - lastZ) < 3 && fx * lastFx + fz * lastFz > 0.985) return;
      lastX = x; lastZ = z; lastFx = fx; lastFz = fz;
      for (const { at, matrices, solid, leaves, close } of shapes) {
        let n = 0;
        for (let i = 0; i < at.length; i++) {
          const dx = at[i].x - x, dz = at[i].z - z, d = Math.hypot(dx, dz);
          // Well behind the camera only the close ones are needed, for their shadows.
          if (d >= close + 3 || (d > 60 && dx * fx + dz * fz < 0.35 * d)) continue;
          for (const mesh of solid) mesh.setMatrixAt(n, matrices[i]);
          leaves.setColorAt(n, at[i].shade);
          n++;
        }
        for (const mesh of solid) {
          mesh.count = n;
          mesh.instanceMatrix.needsUpdate = true;
        }
        if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
      }
    },
  };
}
