// One map's world: sky, light, road, barriers, land, water and everything standing on it. themes.js says how it looks.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ROAD_HALF, RAIL } from './track.js';
import * as tex from './textures.js';
import { createForest } from './forest.js';
import { createMountains } from './mountains.js';
import { reflective, roadPlane } from './mirror.js';
import { createLeaves } from './particles.js';
import { THEMES } from './themes.js';

// Smooth random blotches, for puddles, snow drifts and ice.
const BLOTCHES = `
  float speck(vec2 p) { return fract(sin(dot(mod(p, 289.0), vec2(127.1, 311.7))) * 43758.5453); }
  float blotch(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(speck(i), speck(i + vec2(1, 0)), f.x), mix(speck(i + vec2(0, 1)), speck(i + vec2(1, 1)), f.x), f.y);
  }`;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const srgb = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace);

const std = (o) => new THREE.MeshStandardMaterial(o);

function geometryFrom(position, { uv, index, color } = {}) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (color) g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  if (index) g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// A strip that follows the road. `profile` is [lateral, height, u] points from right to left or left to right.
function ribbon(track, profile, repeatEvery = 14) {
  const { samples, length } = track;
  const repeats = Math.max(1, Math.round(length / repeatEvery));
  const position = [], uv = [], index = [];
  const n = profile.length;
  for (let i = 0; i <= samples.length; i++) {
    const p = samples[i % samples.length];
    const s = i === samples.length ? length : p.s;
    for (const [lat, h, u] of profile) {
      position.push(p.x - p.tz * lat, p.y + h, p.z + p.tx * lat);
      uv.push(u, (s / length) * repeats);
    }
  }
  for (let i = 0; i < samples.length; i++) {
    for (let k = 0; k < n - 1; k++) {
      const a = i * n + k, b = a + n, c = a + 1, d = b + 1;
      index.push(a, c, b, b, c, d);
    }
  }
  return geometryFrom(position, { uv, index });
}

// ---------- sky ----------
// The photograph wrapped round the inside of a ball, turned so its sun stands where ours shines from.
function skyBall(map, radius, turn, gain) {
  const geometry = new THREE.SphereGeometry(radius, 64, 32).scale(-1, 1, 1);
  const picture = map.clone();
  picture.offset.x = 0.5;
  const ball = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: picture, fog: false, depthWrite: false }));
  ball.material.color.setScalar(gain);
  ball.rotation.y = turn;
  ball.renderOrder = -1;
  ball.frustumCulled = false;
  return ball;
}

// The colour just above the photo's horizon, so fog and far mountains melt into the sky.
function horizonColour(image, gain) {
  const canvas = document.createElement('canvas');
  canvas.width = 32; canvas.height = 1;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.drawImage(image, 0, image.height * 0.482, image.width, image.height * 0.008, 0, 0, 32, 1);
  const d = g.getImageData(0, 0, 32, 1).data;
  let r = 0, gr = 0, b = 0;
  for (let i = 0; i < d.length; i += 4) { r += d[i]; gr += d[i + 1]; b += d[i + 2]; }
  return srgb(r / 32 / 255, gr / 32 / 255, b / 32 / 255).multiplyScalar(gain);
}

// ---------- land ----------
// Photographed grass, dry ground, cliff and sand (or snow), blended by the weights stored on each corner of the land.
function landMaterial({ colour, normal }, look) {
  const material = std({ vertexColors: true, roughness: look.rough ?? 0.96 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      grassMap: { value: colour[look.grass] }, grassBump: { value: normal[look.grass] }, dryMap: { value: colour[look.dry] },
      cliffMap: { value: colour[look.cliff] }, cliffBump: { value: normal[look.cliff] }, sandMap: { value: colour[look.sand] }, sandBump: { value: normal[look.sand] },
      groundTint: { value: new THREE.Vector3(...look.tint) }, groundGain: { value: look.gain }, groundMacro: { value: new THREE.Vector2(...look.macro) },
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 splat; varying vec4 vSplat; varying vec3 vPlace; varying vec3 vFacing;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvSplat = splat; vPlace = (modelMatrix * vec4(transformed, 1.0)).xyz; vFacing = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D grassMap, grassBump, dryMap, cliffMap, cliffBump, sandMap, sandBump;
        uniform vec3 groundTint; uniform float groundGain; uniform vec2 groundMacro;
        varying vec4 vSplat; varying vec3 vPlace; varying vec3 vFacing;`)
      .replace('#include <map_fragment>', `
        vec2 ground = vec2(vPlace.x, -vPlace.z);
        vec3 facing = normalize(vFacing);
        vec2 wall = abs(facing.x) > abs(facing.z) ? vec2(vPlace.z, vPlace.y) : vec2(vPlace.x, vPlace.y);
        vec2 cliffAt = mix(wall, ground, step(0.82, facing.y)) / 12.0;
        vec4 part = vSplat / max(dot(vSplat, vec4(1.0)), 0.001);
        vec3 dryColour = texture2D(dryMap, ground / 24.0).rgb, rockColour = texture2D(cliffMap, cliffAt).rgb;
        dryColour = mix(vec3(dot(dryColour, vec3(0.3, 0.6, 0.1))), dryColour, 0.72);
        rockColour = mix(vec3(dot(rockColour, vec3(0.3, 0.6, 0.1))), rockColour, 0.45);
        vec3 albedo = texture2D(grassMap, ground / 9.0).rgb * part.x
          + dryColour * part.y
          + rockColour * part.z
          + texture2D(sandMap, ground / 7.0).rgb * part.w;
        // The same picture much larger breaks up the repeat.
        albedo *= groundMacro.x + texture2D(dryMap, ground / 157.0).g * groundMacro.y;
        diffuseColor.rgb *= albedo * groundTint * groundGain;`)
      .replace('#include <normal_fragment_maps>', `
        vec3 bump = texture2D(grassBump, ground / 9.0).xyz * part.x + texture2D(sandBump, ground / 7.0).xyz * (part.y + part.w)
          + texture2D(cliffBump, cliffAt).xyz * part.z;
        bump = bump * 2.0 - 1.0;
        normal = normalize(normal + (viewMatrix * vec4(bump.x, 0.0, -bump.y, 0.0)).xyz);`);
  };
  return material;
}

function makeLand(track, cell, lighthouse, assets, theme) {
  const xs = track.samples.map((p) => p.x), zs = track.samples.map((p) => p.z);
  const minX = Math.min(...xs) - 420, maxX = Math.max(...xs) + 420;
  const minZ = Math.min(...zs) - 420, maxZ = Math.max(...zs) + 420;
  const nx = Math.ceil((maxX - minX) / cell) + 1, nz = Math.ceil((maxZ - minZ) / cell) + 1;
  const dist = new Float32Array(nx * nz).fill(1e9), road = new Float32Array(nx * nz), height = new Float32Array(nx * nz);

  const R = 72, reach = Math.ceil(R / cell);
  for (const p of track.samples) {
    const ci = Math.round((p.x - minX) / cell), cj = Math.round((p.z - minZ) / cell);
    for (let j = Math.max(0, cj - reach); j <= Math.min(nz - 1, cj + reach); j++) {
      for (let i = Math.max(0, ci - reach); i <= Math.min(nx - 1, ci + reach); i++) {
        const d = Math.hypot(minX + i * cell - p.x, minZ + j * cell - p.z), k = j * nx + i;
        if (d < R && d < dist[k]) { dist[k] = d; road[k] = p.y; }
      }
    }
  }
  const coarse = track.samples.filter((_, i) => i % 12 === 0);
  for (let j = 0; j < nz; j++) {
    const z = minZ + j * cell;
    const crossings = [];
    for (let a = 0; a < coarse.length; a++) {
      const p = coarse[a], q = coarse[(a + 1) % coarse.length];
      if ((p.z > z) !== (q.z > z)) crossings.push(p.x + ((z - p.z) / (q.z - p.z)) * (q.x - p.x));
    }
    crossings.sort((a, b) => a - b);
    for (let i = 0; i < nx; i++) {
      const x = minX + i * cell, k = j * nx + i;
      if (dist[k] > 1e8) {
        for (const p of coarse) {
          const d = Math.hypot(x - p.x, z - p.z);
          if (d < dist[k]) { dist[k] = d; road[k] = p.y; }
        }
      }
      const inside = crossings.filter((c) => c < x).length % 2 === 1;
      const d = dist[k], base = lerp(road[k], 13, smoothstep(30, 150, d));
      let target;
      if (inside) {
        target = base + 0.8 + tex.fbm(x / 120, z / 120) * 22 * smoothstep(14, 90, d)
          + smoothstep(25, 260, d) * (8 + tex.fbm(x / 300 + 9, z / 300 + 4) * 78)
          // Spurs and gullies running down the slopes, so the hills are not smooth mounds.
          + (1 - Math.abs(tex.fbm(x / 52 + 3, z / 52) * 2 - 1) - 0.62) * 15 * smoothstep(20, 75, d);
      } else if (theme.outside === 'hills') {
        // Snowbound hills all round, running down to a frozen lake far off.
        const hills = base + 0.6 + tex.fbm(x / 110 + 5, z / 110) * 20 * smoothstep(16, 75, d)
          + (1 - Math.abs(tex.fbm(x / 48 + 7, z / 48) * 2 - 1) - 0.62) * 11 * smoothstep(22, 80, d);
        target = lerp(hills, -6, smoothstep(170, 330, d));
      } else {
        const headland = smoothstep(0.57, 0.73, tex.fbm(x / 150 + 31, z / 150 + 7));
        target = lerp(base - 3, -6, smoothstep(26, 105, d))
          + headland * (base + 9) * smoothstep(24, 55, d) * (1 - smoothstep(100, 175, d))
          + (tex.fbm(x / 28, z / 28) - 0.5) * 3;
        const rise = lighthouse ? 1 - smoothstep(12, 40, Math.hypot(x - lighthouse.x, z - lighthouse.z)) : 0;
        if (rise > 0) target = Math.max(target, rise * 9 - 1);
      }
      height[k] = lerp(road[k] - 0.3, target, smoothstep(13, 42, d));
    }
  }

  const at = (i, j) => height[clamp(j, 0, nz - 1) * nx + clamp(i, 0, nx - 1)];
  const heightAt = (x, z) => {
    const fx = (x - minX) / cell, fz = (z - minZ) / cell, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    return lerp(lerp(at(i, j), at(i + 1, j), u), lerp(at(i, j + 1), at(i + 1, j + 1), u), v);
  };
  const distAt = (x, z) => dist[clamp(Math.round((z - minZ) / cell), 0, nz - 1) * nx + clamp(Math.round((x - minX) / cell), 0, nx - 1)];
  const slopeAt = (x, z) => Math.hypot(heightAt(x + 3, z) - heightAt(x - 3, z), heightAt(x, z + 3) - heightAt(x, z - 3)) / 6;

  const meshes = [];
  const material = landMaterial(assets, theme.ground);
  const TILE = 40;
  const n = new THREE.Vector3();
  for (let tj = 0; tj < nz - 1; tj += TILE) {
    for (let ti = 0; ti < nx - 1; ti += TILE) {
      const w = Math.min(TILE, nx - 1 - ti) + 1, h = Math.min(TILE, nz - 1 - tj) + 1;
      const position = [], normal = [], splat = [], color = [], index = [];
      for (let j = tj; j < tj + h; j++) {
        for (let i = ti; i < ti + w; i++) {
          const x = minX + i * cell, z = minZ + j * cell, y = at(i, j);
          position.push(x, y, z);
          n.set(at(i - 1, j) - at(i + 1, j), 2 * cell, at(i, j - 1) - at(i, j + 1)).normalize();
          normal.push(n.x, n.y, n.z);
          // How much of each surface shows here: green grass, dry grass, rock, sand.
          const patch = tex.fbm(x / 55, z / 55), fine = tex.fbm(x / 13 + 5, z / 13);
          const dry = smoothstep(0.42, 0.62, patch), rock = smoothstep(0.09, 0.2, 1 - n.y + (fine - 0.5) * 0.08);
          const sand = 1 - smoothstep(0.8, 3.2, y + (fine - 0.5) * 1.6);
          splat.push((1 - dry) * (1 - rock) * (1 - sand), dry * (1 - rock) * (1 - sand), rock * (1 - sand), sand);
          const shade = lerp(1, (0.8 + fine * 0.45) * (1 - smoothstep(0.56, 0.76, fine) * 0.4), theme.ground.patchy);
          color.push(shade, shade, shade);
        }
      }
      for (let j = 0; j < h - 1; j++) {
        for (let i = 0; i < w - 1; i++) {
          const a = j * w + i, b = a + w;
          index.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
      g.setAttribute('splat', new THREE.Float32BufferAttribute(splat, 4));
      g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
      g.setIndex(index);
      const mesh = new THREE.Mesh(g, material);
      mesh.receiveShadow = true;
      meshes.push(mesh);
    }
  }
  return { meshes, heightAt, distAt, slopeAt, bounds: { minX, maxX, minZ, maxZ } };
}

// ---------- road ----------
// Photographed tarmac, with the lane paint and the darker, smoother tyre tracks worked out in the shader.
// `kind` is 'dry', 'wet' (dark, shining, puddled, rain rings) or 'snow' (drifts, with icy wheel tracks through them).
const SURFACE = {
  // The grain of the tarmac catches the light unevenly, and the tyre tracks are polished.
  dry: { colour: '', rough: 'roughnessFactor *= (1.0 - worn * 0.24) * clamp(0.86 + grain * 0.6, 0.82, 1.16);' },
  wet: {
    colour: `
        float puddle = smoothstep(0.55, 0.67, blotch(metres * vec2(0.3, 0.11)) * 0.72 + blotch(metres * 0.95) * 0.28 + worn * 0.1);
        diffuseColor.rgb *= mix(0.4, 0.17, puddle);`,
    rough: 'roughnessFactor = mix(0.3, 0.04, puddle);',
  },
  snow: {
    colour: `
        float ridge = (vRoad.x - 0.5) / 0.07;
        float drift = blotch(metres * vec2(0.45, 0.16)) * 0.65 + blotch(metres * 1.9) * 0.35;
        float edge = smoothstep(0.22, 0.02, min(vRoad.x, 1.0 - vRoad.x));
        // Fine grain breaks the edges of the drifts, so they read as snow and not as soft blobs.
        float grit = blotch(metres * 9.0) * 0.6 + blotch(metres * 27.0) * 0.4 - 0.5;
        float cover = smoothstep(0.47, 0.66, drift * 1.05 + edge * 0.75 + exp(-ridge * ridge) * 0.25 - worn * 0.45 + grit * 0.32);
        diffuseColor.rgb = mix(diffuseColor.rgb * 0.75, vec3(0.48, 0.55, 0.66) * (0.86 + blotch(metres * 7.0) * 0.24), cover);`,
    rough: 'roughnessFactor = mix(0.34, 0.92, cover);',
  },
};

// Rings spreading on the puddles where drops land.
const RAIN_RINGS = `
        if (puddle > 0.01 && length(vViewPosition) < 30.0) {
          vec2 drop = metres * 2.2, cell = floor(drop), from = fract(drop) - 0.5;
          float age = fract(uTime * 1.4 + speck(cell)), far = length(from);
          float ring = sin((far - age * 0.45) * 46.0) * smoothstep(0.09, 0.0, abs(far - age * 0.45)) * (1.0 - age);
          normal = normalize(mix(normal, nonPerturbedNormal, puddle) + (viewMatrix * vec4(from.x, 0.0, from.y, 0.0)).xyz * ring * puddle * 0.5 * smoothstep(30.0, 9.0, length(vViewPosition)));
        } else {
          normal = normalize(mix(normal, nonPerturbedNormal, puddle));
        }`;

function roadMaterial({ colour, normal }, kind, clock) {
  for (const map of [colour.road, normal.road]) map.repeat.set(4, 4);        // the photo covers 3.5 m
  const material = std({ map: colour.road, normalMap: normal.road, roughness: 0.78 });
  const surface = SURFACE[kind];
  material.customProgramCacheKey = () => `road-${kind}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = clock;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vRoad;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvRoad = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vRoad; uniform float uTime;
        ${BLOTCHES}
        float stripe(float at, float wide) { float soft = fwidth(vRoad.x); return 1.0 - smoothstep(wide - soft, wide + soft, abs(vRoad.x - at)); }
        float track(float at) { float d = (vRoad.x - at) / 0.035; return exp(-d * d); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float grain = sampledDiffuseColor.r * 14.0;
        float worn = max(max(track(0.19), track(0.33)), max(track(0.67), track(0.81)));
        diffuseColor.rgb *= 2.5 * (1.0 - worn * 0.2);
        float white = stripe(0.0405, 0.0055) + stripe(0.9595, 0.0055);
        float yellow = stripe(0.5, 0.0065) * step(fract(vRoad.y), 0.45);
        vec2 metres = vRoad * 14.0;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.66, 0.65, 0.6) * (0.72 + grain * 0.35), white * 0.92);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.42, 0.04) * (0.72 + grain * 0.35), yellow * 0.92);
        ${surface.colour}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${surface.rough}`);
    if (kind === 'wet') {
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = puddle * 0.4;')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${RAIN_RINGS}`);
    }
  };
  return material;
}

// ---------- plants and props ----------
// Instances grouped into map squares so that far squares are skipped by the camera.
function instanced(scene, geometry, material, transforms, shadow = true, vary = 0) {
  const squares = new Map();
  for (const t of transforms) {
    const key = `${Math.floor(t.x / 260)},${Math.floor(t.z / 260)}`;
    if (!squares.has(key)) squares.set(key, []);
    squares.get(key).push(t);
  }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const tint = new THREE.Color(), made = [];
  for (const list of squares.values()) {
    const mesh = new THREE.InstancedMesh(geometry, material, list.length);
    list.forEach((t, i) => {
      q.setFromEuler(e.set(t.rx ?? 0, t.ry ?? 0, t.rz ?? 0));
      m.compose(p.set(t.x, t.y, t.z), q, s.set(t.sx ?? t.s ?? 1, t.sy ?? t.s ?? 1, t.sz ?? t.s ?? 1));
      mesh.setMatrixAt(i, m);
      if (vary) {
        const shade = 1 + (tex.noise(t.x * 0.37, t.z * 0.37) - 0.5) * vary, warm = (tex.noise(t.x * 0.11 + 40, t.z * 0.11) - 0.5) * vary;
        mesh.setColorAt(i, tint.setRGB(shade * (1 + warm * 0.8), shade, shade * (1 - warm * 0.5)));
      }
    });
    mesh.castShadow = shadow;
    mesh.receiveShadow = false;
    mesh.computeBoundingSphere();
    scene.add(mesh);
    made.push(mesh);
  }
  return made;
}

// Flat cut-outs seen from both sides, all lit as if facing up so neither side turns black.
function twoSided(geometry) {
  const front = geometry.index ? geometry.toNonIndexed() : geometry;
  const back = front.clone();
  for (const name of ['position', 'uv']) {
    const a = back.attributes[name], size = a.itemSize;
    for (let i = 0; i < a.count; i += 3) {
      for (let k = 0; k < size; k++) {
        const t = a.array[(i + 1) * size + k];
        a.array[(i + 1) * size + k] = a.array[(i + 2) * size + k];
        a.array[(i + 2) * size + k] = t;
      }
    }
  }
  const merged = mergeGeometries([front, back]);
  const normal = merged.attributes.normal;
  for (let i = 0; i < normal.count; i++) normal.setXYZ(i, 0, 1, 0);
  return merged;
}

// Two upright planes crossed at right angles; each shows its own photograph of the plant.
function crossed({ width, height, views }) {
  return twoSided(mergeGeometries([0, 1].map((i) => {
    const g = new THREE.PlaneGeometry(width, height).translate(0, height / 2, 0).rotateY((-i * Math.PI) / 2);
    const uv = g.attributes.uv;
    for (let v = 0; v < uv.count; v++) uv.setX(v, (uv.getX(v) + (views > 1 ? i : 0)) / views);
    return g;
  })));
}

// Leaf cut-outs. Far away a shrunken picture turns thin and see-through, so its coverage is topped up.
function foliage(map, tone) {
  const material = std({ map, alphaTest: 0.4, alphaToCoverage: true, roughness: 0.95 });
  material.color.setScalar(tone);
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      vec2 texel = vMapUv * vec2(textureSize(map, 0));
      float shrink = max(dot(dFdx(texel), dFdx(texel)), dot(dFdy(texel), dFdy(texel)));
      diffuseColor.a *= 1.0 + max(0.0, 0.5 * log2(shrink)) * 0.22;`)
      // Leaves have no shine: seen edge-on, the usual sheen turned whole trees pale.
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor = vec3(0.0); material.specularColorBlended = vec3(0.0); material.specularF90 = 0.0;');
  };
  return material;
}

// A loaded rock as one plain geometry, centred, so thousands can be drawn from it.
function rockFrom(root, snow) {
  let mesh;
  root.updateMatrixWorld(true);
  root.traverse((o) => { if (o.isMesh) mesh = o; });
  const geometry = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const a = mesh.geometry.attributes[name], out = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(i, k);
    geometry.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
  }
  geometry.setIndex(mesh.geometry.index);
  geometry.applyMatrix4(mesh.matrixWorld);
  geometry.computeBoundingBox();
  const centre = geometry.boundingBox.getCenter(new THREE.Vector3());
  geometry.translate(-centre.x, -geometry.boundingBox.min.y, -centre.z);
  const material = mesh.material.clone();
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSnow = { value: snow };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uSnow;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))), diffuseColor.rgb, 0.3);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.6, 0.66, 0.76), uSnow * smoothstep(0.25, 0.7, (vec4(normal, 0.0) * viewMatrix).y));`);
  };
  return { geometry, material };
}

function plant(scene, track, land, assets, low, theme) {
  const grow = theme.trees;
  const R = tex.random;
  const lists = { grass: [] };
  const beside = (s, lat) => { const p = track.pointAt(s); return [p.x - p.tz * lat, p.z + p.tx * lat, p]; };
  const clear = (x, z, min) => track.nearest(x, z).dist > min;

  // Every tree, with its own slightly different green.
  const sites = [];
  const tree = (kind, x, y, z, s) => {
    const shade = 1 + (tex.noise(x * 0.37, z * 0.37) - 0.5) * 0.55, warm = (tex.noise(x * 0.11 + 40, z * 0.11) - 0.5) * 0.5;
    sites.push({ kind, x, y: y - 0.35, z, ry: R() * 6.3, s, shade: new THREE.Color(shade * (1 + warm * 0.8), shade, shade * (1 - warm * 0.5)) });
  };

  // Old trees lining the road.
  const leafy = 0.72 * grow.broadleaf / (0.72 * grow.broadleaf + 0.28 * grow.conifer);
  for (let s = 40; s < track.length; s += 11 + R() * 16) {
    const side = R() < 0.5 ? -1 : 1, [x, z] = beside(s, side * (15 + R() * 9));
    const y = land.heightAt(x, z);
    if (y > 2 && clear(x, z, 14)) tree(R() < leafy ? 'broadleaf' : 'conifer', x, y, z, 0.75 + R() * 0.45);
  }
  const spread = (count, pick, min, max, make) => {
    for (let i = 0; i < count; i++) {
      const s = R() * track.length, side = R() < 0.5 ? -1 : 1, lat = side * (min + R() ** 1.6 * (max - min));
      const [x, z] = beside(s, lat);
      const y = land.heightAt(x, z);
      if (y < 2 || !clear(x, z, min - 0.5)) continue;
      pick().push(make(x, y, z));
    }
  };
  const k = low ? 0.45 : 1;
  // Woods grow in patches with open ground between, not evenly spread.
  const woods = (kind, count, min, max, patch, thick, size) => {
    for (let i = 0; i < count; i++) {
      const s = R() * track.length, side = R() < 0.5 ? -1 : 1;
      const [x, z] = beside(s, side * (min + R() ** 1.4 * (max - min)));
      const y = land.heightAt(x, z);
      if (y < 2 || !clear(x, z, min - 0.5) || tex.fbm(x / patch + thick.shift, z / patch) < thick.from) continue;
      tree(kind, x, y, z, size + R() * 0.65);
    }
  };
  woods('conifer', 7000 * k * grow.conifer, 21, 270, 85, { shift: 0, from: 0.47 }, 0.6);
  woods('broadleaf', 2400 * k * grow.broadleaf, 19, 160, 70, { shift: 9, from: 0.5 }, 0.65);
  // Bushes grow in thickets.
  for (let i = 0; i < 5200 * k * grow.bush; i++) {
    const s = R() * track.length, side = R() < 0.5 ? -1 : 1, [x, z] = beside(s, side * (13.2 + R() ** 1.5 * 80));
    const y = land.heightAt(x, z);
    if (y < 2 || !clear(x, z, 12.7) || tex.fbm(x / 26 + 61, z / 26) < 0.52) continue;
    tree('bush', x, y + 0.2, z, 0.5 + R() ** 2 * 1.1);
  }
  spread(11000 * k * theme.tufts.amount, () => lists.grass, 12.3, 36, (x, y, z) => ({ x, y: y - 0.05, z, ry: R() * 6.3, s: 0.8 + R() * 1.1 }));

  const tufts = foliage(assets.plants.grass, 1);
  tufts.color.setRGB(...theme.tufts.colour);
  const grassMeshes = instanced(scene, crossed(assets.plantSizes.grass), tufts, lists.grass, false, 0.5);

  // Boulders along the shore and on steep ground, and reefs of rock standing in the sea.
  const boulder = rockFrom(assets.boulder, grow.snow), reef = rockFrom(assets.coastRock, grow.snow);
  const boulders = [], reefs = [];
  for (let i = 0; i < (low ? 600 : 1400); i++) {
    const s = R() * track.length, side = R() < 0.5 ? -1 : 1, [x, z] = beside(s, side * (14 + R() ** 1.5 * 100));
    const y = land.heightAt(x, z);
    if (y < -1.5 || !clear(x, z, 13.5)) continue;
    const shore = y < 4;
    if (shore || land.slopeAt(x, z) > 0.25 || R() < 0.1) boulders.push({ x, y: y - 0.25, z, ry: R() * 6.3, s: (shore ? 0.7 : 0.45) + R() ** 3 * 2.6 });
  }
  for (let i = 0; i < 1500 && reefs.length < 26; i++) {
    const s = R() * track.length, side = R() < 0.5 ? -1 : 1, [x, z] = beside(s, side * (62 + R() * 80));
    const y = land.heightAt(x, z);
    if (y > 1 || y < -5.5 || !clear(x, z, 56) || reefs.some((r) => Math.hypot(r.x - x, r.z - z) < 45)) continue;
    reefs.push({ x, y: -1.3, z, ry: R() * 6.3, s: 0.8 + R() * 0.6 });
  }
  const boulderMeshes = instanced(scene, boulder.geometry, boulder.material, boulders, true, 0.35);
  instanced(scene, reef.geometry, reef.material, reefs, false);
  return { sites, grassMeshes, boulderMeshes };
}

function roadside(scene, track) {
  const metal = std({ color: 0xaab1ba, metalness: 0.9, roughness: 0.3, side: THREE.DoubleSide });
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(ribbon(track, [[side * RAIL, 0.42, 0], [side * (RAIL - 0.09), 0.52, 0.3], [side * RAIL, 0.6, 0.5], [side * (RAIL - 0.09), 0.68, 0.7], [side * RAIL, 0.78, 1]]), metal);
    rail.castShadow = true;
    scene.add(rail);
  }
  const posts = [], glints = [], poles = [], lamps = [], legs = [], boards = { 1: [], '-1': [] };
  const at = (p, lat, h, extra) => ({ x: p.x - p.tz * lat, y: p.y + h, z: p.z + p.tx * lat, ry: Math.atan2(p.tx, p.tz), ...extra });
  for (let s = 0, i = 0; s < track.length; s += 4, i++) {
    const p = track.pointAt(s);
    for (const side of [-1, 1]) {
      posts.push(at(p, side * (RAIL + 0.09), 0.3));
      if (i % 3 === 0) glints.push(at(p, side * (RAIL - 0.11), 0.6));
    }
  }
  for (let s = 30; s < track.length; s += 55) {
    const p = track.pointAt(s);
    poles.push(at(p, 12.4, 0));
    lamps.push(at(p, 10.5, 7.42));
  }
  for (let s = 0; s < track.length; s += 9) {
    const p = track.pointAt(s);
    if (Math.abs(p.curv) < 1 / 110) continue;
    const bend = Math.sign(p.curv);
    boards[bend].push({ ...at(p, -bend * 11.9, 1.45), ry: Math.atan2(-p.tx, -p.tz), sx: bend });
    legs.push(at(p, -bend * 11.93, 0.35));
  }
  instanced(scene, new THREE.BoxGeometry(0.1, 0.85, 0.14), std({ color: 0x6d737c, metalness: 0.7, roughness: 0.5 }), posts);
  instanced(scene, new THREE.BoxGeometry(0.09, 1.7, 0.09), std({ color: 0x555a62, metalness: 0.8, roughness: 0.45 }), legs);
  instanced(scene, new THREE.BoxGeometry(0.03, 0.09, 0.14), std({ color: 0x552200, emissive: 0xff8a1f, emissiveIntensity: 1.6 }), glints, false);
  // +x of a post is the road's left, so an arm reaching toward the road from the right side runs along +x.
  const pole = mergeGeometries([new THREE.CylinderGeometry(0.09, 0.15, 7.5, 8).translate(0, 3.75, 0), new THREE.BoxGeometry(2, 0.09, 0.09).translate(1, 7.5, 0)]);
  instanced(scene, pole, std({ color: 0x3d434d, metalness: 0.8, roughness: 0.45 }), poles);
  instanced(scene, new THREE.BoxGeometry(0.55, 0.13, 0.24), std({ color: 0x222222, emissive: 0xffc877, emissiveIntensity: 3 }), lamps, false);
  const arrow = std({ map: tex.chevron(), side: THREE.DoubleSide, emissive: 0x331008, roughness: 0.6 });
  for (const list of Object.values(boards)) instanced(scene, new THREE.PlaneGeometry(1.5, 1.5), arrow, list);
}

function landmarks(scene, track, land, lighthouse) {
  const add = (geometry, material, x, y, z, ry = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    mesh.castShadow = true;
    scene.add(mesh);
    return mesh;
  };

  // Start gantry and line.
  const p = track.pointAt(16), yaw = Math.atan2(p.tx, p.tz);
  const steel = std({ color: 0x2b2f38, metalness: 0.85, roughness: 0.32 });
  const gantry = new THREE.Group();
  gantry.position.set(p.x, p.y, p.z);
  gantry.rotation.y = yaw;
  const part = (geometry, material, x, y, z, ry = 0) => { const mesh = add(geometry, material, x, y, z, ry); gantry.add(mesh); return mesh; };
  for (const side of [-1, 1]) part(new THREE.BoxGeometry(0.5, 7.4, 0.5), steel, side * 11.9, 3.7, 0);
  part(new THREE.BoxGeometry(24.4, 0.35, 0.6), steel, 0, 7.4, 0);
  part(new THREE.BoxGeometry(24.4, 0.2, 0.4), steel, 0, 5.75, 0);
  const banner = tex.banner('APEX RUSH');
  const sign = std({ map: banner, emissiveMap: banner, emissive: 0xffffff, emissiveIntensity: 0.45, roughness: 0.6 });
  part(new THREE.PlaneGeometry(12.4, 1.55), sign, 0, 6.58, -0.22, Math.PI);
  part(new THREE.PlaneGeometry(12.4, 1.55), sign, 0, 6.58, 0.22);
  scene.add(gantry);
  const lineMat = std({ map: tex.checker(28, 4), roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -3 });
  const line = new THREE.Mesh(new THREE.PlaneGeometry(14, 2).rotateX(-Math.PI / 2), lineMat);
  line.position.set(p.x, p.y + 0.082, p.z);
  line.rotation.y = yaw;
  line.receiveShadow = true;
  scene.add(line);

  if (!lighthouse) return line;

  // Lighthouse on its rock.
  const base = land.heightAt(lighthouse.x, lighthouse.z);
  const white = std({ color: 0xd8d4ca, roughness: 0.8 }), red = std({ color: 0xa53026, roughness: 0.7 });
  for (let i = 0; i < 5; i++) {
    add(new THREE.CylinderGeometry(3 - (i + 1) * 0.22, 3 - i * 0.22, 4.6, 32), i % 2 ? red : white, lighthouse.x, base + 2.3 + i * 4.6, lighthouse.z);
  }
  add(new THREE.CylinderGeometry(2.6, 2.6, 0.35, 32), steel, lighthouse.x, base + 23.2, lighthouse.z);
  add(new THREE.CylinderGeometry(1.45, 1.45, 2.2, 16), std({ color: 0xfff2c4, emissive: 0xffd98a, emissiveIntensity: 3.2 }), lighthouse.x, base + 24.5, lighthouse.z);
  add(new THREE.ConeGeometry(2.1, 2, 32), red, lighthouse.x, base + 26.6, lighthouse.z);
  return line;
}

// Lake and sea. Far off, the ripple pattern lines up into a grid, so it fades to flat; a frozen lake has snow drifted on it.
function waterMaterial(look, normalMap, frozen) {
  const material = std({ color: srgb(...look.colour), metalness: look.metalness, roughness: look.roughness, normalMap, normalScale: new THREE.Vector2(look.ripple, look.ripple) });
  material.customProgramCacheKey = () => (frozen ? 'water-ice' : 'water');
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = normalize(mix(normal, nonPerturbedNormal, smoothstep(90.0, 600.0, length(vViewPosition))));`);
    if (!frozen) return;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vIce;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvIce = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vIce;\n${BLOTCHES}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float drifted = smoothstep(0.46, 0.7, blotch(vIce.xz / 31.0) * 0.65 + blotch(vIce.xz / 7.0) * 0.35);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.62, 0.74), drifted);
        roughnessFactor = mix(roughnessFactor, 0.9, drifted);`);
  };
  return material;
}

// ---------- assembly ----------
export function createWorld(scene, renderer, track, assets, { low = false, theme = THEMES.coast, sky: skyName = 'coast', mirror = null } = {}) {
  tex.reseed();
  const photo = assets.skies[skyName];
  const sunDirection = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - theme.sun.elevation), THREE.MathUtils.degToRad(theme.sun.bearing));
  const turn = photo.sun.azimuth - Math.atan2(sunDirection.z, sunDirection.x);

  const sky = skyBall(photo.map, 5800, turn, theme.skyGain);
  scene.add(sky);

  // The car's live mirror sees this sky instead of the photograph, so the sun in it keeps its glare.
  const brightSky = skyBall(photo.env, 5790, turn, 1);
  brightSky.visible = false;
  scene.add(brightSky);

  // Light and reflections come from the high-range version of the same sky.
  const envScene = new THREE.Scene();
  envScene.add(skyBall(photo.env, 50, turn, 1));
  const ground = new THREE.Mesh(new THREE.CircleGeometry(45, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: srgb(...theme.bounce) }));
  ground.position.y = -1.2;
  envScene.add(ground);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(envScene, 0, 0.1, 100).texture;
  scene.environmentIntensity = theme.environment;
  pmrem.dispose();
  envScene.traverse((o) => { o.material?.map?.dispose(); o.material?.dispose(); o.geometry?.dispose(); });

  const haze = horizonColour(photo.map.image, theme.skyGain * theme.hazeGain);
  scene.fog = new THREE.FogExp2(haze, theme.fog);

  const sun = new THREE.DirectionalLight(srgb(...theme.sun.colour), theme.sun.intensity);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(low ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -48, right: 48, top: 48, bottom: -48, near: 20, far: 420 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05;
  sun.shadow.radius = theme.soft;
  scene.add(sun, sun.target);

  const start = track.pointAt(330);
  const lighthouse = theme.lighthouse ? { x: start.x + start.tz * 74, z: start.z - start.tx * 74 } : null;
  const land = makeLand(track, low ? 9 : 6, lighthouse, assets, theme);
  scene.add(...land.meshes);

  const clock = { value: 0 };
  const tarmacMaterial = roadMaterial(assets, theme.road, clock);
  const onRoad = theme.mirror.of === 'road';
  if (mirror && onRoad) reflective(tarmacMaterial, mirror, theme.mirror);
  const tarmac = new THREE.Mesh(
    ribbon(track, [[-ROAD_HALF, 0.02, 0], [-3.5, 0.055, 0.25], [0, 0.07, 0.5], [3.5, 0.055, 0.75], [ROAD_HALF, 0.02, 1]]),
    tarmacMaterial,
  );
  tarmac.receiveShadow = true;
  scene.add(tarmac);

  const edge = theme.verge.texture;
  for (const map of [assets.colour[edge], assets.normal[edge]]) map.repeat.set(2, 2);
  const vergeMat = std({ map: assets.colour[edge], normalMap: assets.normal[edge], color: new THREE.Color().setScalar(theme.verge.colour), roughness: theme.verge.roughness });
  const flush = [];          // lies on or under the road, so a mirror on the road must not draw it
  // A strip down one side of the road, wound so that it faces up on either side.
  const along = (side, profile, repeatEvery, material) => {
    const strip = new THREE.Mesh(ribbon(track, side > 0 ? profile : [...profile].reverse(), repeatEvery), material);
    strip.receiveShadow = true;
    scene.add(strip);
    flush.push(strip);
  };
  for (const side of [-1, 1]) {
    along(side, [[side * ROAD_HALF, 0.015, 0], [side * 9.4, 0.0, 0.5], [side * 11.9, -0.02, 1], [side * 13.2, -0.55, 1.2]], 5, vergeMat);
    // Snow ploughed up behind the barriers.
    if (theme.road === 'snow') along(side, [[side * (RAIL + 0.3), -0.1, 0], [side * (RAIL + 1.1), 0.72, 0.3], [side * (RAIL + 1.9), 0.82, 0.55], [side * (RAIL + 3.2), -0.6, 1]], 3, vergeMat);
  }

  // Red and white kerbs through the bends.
  const kerb = [], colour = [];
  const red = srgb(0.62, 0.08, 0.07), white = srgb(0.8, 0.79, 0.75);
  const n = track.samples.length;
  for (let i = 0; i < n; i++) {
    const a = track.samples[i], b = track.samples[(i + 1) % n];
    if (Math.abs(a.curv) < 1 / 170) continue;
    for (const side of [-1, 1]) {
      const corner = (p, lat, h) => [p.x - p.tz * lat, p.y + h, p.z + p.tx * lat];
      const q = [corner(a, side * (ROAD_HALF - 0.15), 0.05), corner(a, side * (ROAD_HALF + 0.95), 0.07), corner(b, side * (ROAD_HALF - 0.15), 0.05), corner(b, side * (ROAD_HALF + 0.95), 0.07)];
      const order = side > 0 ? [0, 1, 2, 2, 1, 3] : [0, 2, 1, 1, 2, 3];
      order.forEach((k) => { kerb.push(...q[k]); const c = i % 2 ? red : white; colour.push(c.r, c.g, c.b); });
    }
  }
  const kerbs = new THREE.Mesh(geometryFrom(kerb, { color: colour }), std({ vertexColors: true, roughness: theme.road === 'wet' ? 0.2 : 0.6, side: THREE.DoubleSide }));
  kerbs.receiveShadow = true;
  scene.add(kerbs);

  const water = tex.waterNormal();
  water.repeat.set(230, 230);
  const frozen = theme.road === 'snow';
  const seaMaterial = waterMaterial(theme.water, water, frozen);
  if (mirror && !onRoad) reflective(seaMaterial, mirror, theme.mirror);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000).rotateX(-Math.PI / 2), seaMaterial);
  scene.add(sea);

  roadside(scene, track);
  const { sites: trees, grassMeshes, boulderMeshes } = plant(scene, track, land, assets, low, theme);
  const forest = createForest(scene, renderer, assets, trees, sunDirection, { near: low ? 90 : 150, snow: theme.trees.snow, glow: theme.trees.glow, tint: theme.trees.tint });
  const line = landmarks(scene, track, land, lighthouse);
  createMountains(scene, assets, sunDirection, haze, theme.mountains);

  const leaves = theme.air === 'leaves' ? createLeaves(scene, { low }) : null;
  // What a mirror leaves out: the surface that shows it, what lies flat on that, and small stuff not worth drawing twice.
  // The boulders count as such: they were half the triangles of the reflection and cannot be told apart in it.
  const small = [...grassMeshes, ...boulderMeshes, leaves?.object].filter(Boolean);
  const unmirrored = onRoad ? [tarmac, kerbs, line, sea, ...flush, ...small] : [sea, ...small];
  const level = new THREE.Vector3(0, 1, 0), under = new THREE.Vector3();

  return {
    sun, sunDirection, land, theme, haze, unmirrored,
    // The flat mirror to use with the car at (x, z).
    mirrorPlane(x, z) { return onRoad ? roadPlane(track, x, z) : { point: under.set(x, 0, z), normal: level, clip: true, overWater: true }; },
    flatTrees(on) { forest.flat(on); },
    // The sky photographs are by far the biggest thing a map holds on the graphics card, so a phone gives them
    // back while another map is in use, and sends them again (wake) on return.
    rest() { for (const ball of [sky, brightSky]) ball.material.map.dispose(); },
    wake() { for (const ball of [sky, brightSky]) renderer.initTexture(ball.material.map); },
    // Swaps the photographed sky for the high-range one while a reflection is being drawn.
    mirrorSky(on) {
      brightSky.visible = on;
      sky.visible = !on;
    },
    update(focus, time, camera, height = 720) {
      forest.update(camera);
      leaves?.update(time, camera, focus.y, height);
      // Keep the shadow box around the car, moving in whole steps so shadow edges do not crawl.
      const x = Math.round(focus.x * 2) / 2, z = Math.round(focus.z * 2) / 2;
      sun.target.position.set(x, focus.y, z);
      sun.position.set(x, focus.y, z).addScaledVector(sunDirection, 220);
      sky.position.set(focus.x, 0, focus.z);
      brightSky.position.set(focus.x, 0, focus.z);
      if (!frozen) water.offset.set(time * 0.004, time * 0.0025);
      clock.value = time % 600;
    },
  };
}
