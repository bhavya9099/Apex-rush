// The mountain range on the horizon: heights worn by rain (tools/bake-mountains.mjs), coloured by how steep
// and how high each spot is, lit by the same sun as everything else, and faded into the sky with distance.
import * as THREE from 'three';

const TILE = 48;

export function createMountains(scene, assets, sunDirection, haze, { snow = 0, mist = 0.00034 } = {}) {
  const { bytes, meta: { size: N, half, low, range } } = assets.mountains;
  const raw = new Uint16Array(bytes.slice().buffer), cell = (half * 2) / (N - 1);
  const h = Float32Array.from(raw, (v) => (v / 65535) * range + low);
  const at = (i, j) => h[Math.max(0, Math.min(N - 1, j)) * N + Math.max(0, Math.min(N - 1, i))];

  // How much of the low sun reaches each spot (ridges throw long shadows), and how much open sky it sees.
  const flat = Math.hypot(sunDirection.x, sunDirection.z), sx = sunDirection.x / flat, sz = sunDirection.z / flat, climb = sunDirection.y / flat;
  const shade = (i, j) => {
    const here = at(i, j) + 4;
    let over = 0;
    for (let t = 1.5; t < 60; t *= 1.18) {
      over = Math.max(over, at(Math.round(i + sx * t), Math.round(j + sz * t)) - (here + t * cell * climb));
    }
    let around = 0;
    for (let k = 0; k < 8; k++) around += at(i + Math.round(Math.cos(k * 0.785) * 5), j + Math.round(Math.sin(k * 0.785) * 5));
    return [1 - Math.min(1, over / 22), Math.max(0.35, Math.min(1, 1 - (around / 8 - at(i, j)) / 45))];
  };

  const material = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, fog: false });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uRock: { value: assets.colour.cliff }, uRockBump: { value: assets.normal.cliff }, uGround: { value: assets.colour.dry }, uHaze: { value: haze },
      uSnow: { value: snow }, uMist: { value: mist },
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 shade; varying vec2 vShade; varying vec3 vPlace; varying vec3 vFacing;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvShade = shade; vPlace = transformed; vFacing = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uRock, uRockBump, uGround; uniform vec3 uHaze; uniform float uSnow; uniform float uMist;
        varying vec2 vShade; varying vec3 vPlace; varying vec3 vFacing;
        float speck(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float blotch(vec2 p) {
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(speck(i), speck(i + vec2(1, 0)), f.x), mix(speck(i + vec2(0, 1)), speck(i + vec2(1, 1)), f.x), f.y);
        }
        vec3 wrapped(sampler2D map, vec3 w, float size) {
          return texture2D(map, vPlace.zy / size).rgb * w.x + texture2D(map, vPlace.xz / size).rgb * w.y + texture2D(map, vPlace.xy / size).rgb * w.z;
        }`)
      .replace('#include <map_fragment>', `
        vec3 facing = normalize(vFacing);
        float steep = 1.0 - facing.y;
        vec3 side = pow(abs(facing), vec3(4.0)); side /= side.x + side.y + side.z;
        vec3 broad = wrapped(uRock, side, 260.0), fine = wrapped(uRock, side, 57.0);
        float grey = dot(broad, vec3(0.3, 0.6, 0.1));
        vec3 rock = mix(vec3(grey), broad, 0.16) * (0.55 + dot(fine, vec3(0.3, 0.6, 0.1)) * 3.4);
        // Layers of stone, tilted and bent the way real strata are.
        rock *= 0.72 + 0.62 * blotch(vec2((vPlace.y + blotch(vPlace.xz / 310.0) * 90.0 + vPlace.x * 0.05) / 17.0, 0.5));
        vec3 meadow = texture2D(uGround, vPlace.xz / 190.0).rgb;
        meadow = mix(vec3(dot(meadow, vec3(0.3, 0.6, 0.1))), meadow, 0.7) * 1.15;
        // Woods on the gentler lower slopes: clumps of dark crowns with light between them.
        float crowns = blotch(vPlace.xz / 13.0) * 0.6 + blotch(vPlace.xz / 31.0) * 0.4;
        float wooded = smoothstep(0.4, 0.56, blotch(vPlace.xz / 240.0) * 0.6 + blotch(vPlace.xz / 70.0) * 0.4 + (0.3 - steep) * 0.9)
          * (1.0 - smoothstep(230.0, 360.0, vPlace.y + blotch(vPlace.xz / 90.0) * 80.0));
        vec3 forest = mix(vec3(0.012, 0.026, 0.01), vec3(0.075, 0.11, 0.032), smoothstep(0.3, 0.75, crowns));
        float bare = smoothstep(0.2, 0.4, steep + (blotch(vPlace.xz / 55.0) - 0.5) * 0.2 + smoothstep(260.0, 520.0, vPlace.y) * 0.22);
        vec3 albedo = mix(mix(meadow, forest, wooded), rock, bare);
        albedo = mix(vec3(0.36, 0.29, 0.19), albedo, smoothstep(2.0, 11.0, vPlace.y + blotch(vPlace.xz / 40.0) * 5.0));
        // Snow on all but the steepest faces; the woods only dusted.
        float white = uSnow * (1.0 - smoothstep(0.38, 0.66, steep + (blotch(vPlace.xz / 40.0) - 0.5) * 0.3));
        albedo = mix(albedo, vec3(0.6, 0.66, 0.76), white * (1.0 - wooded * 0.5));
        diffuseColor.rgb *= albedo;`)
      .replace('#include <normal_fragment_maps>', `
        vec3 bump = texture2D(uRockBump, vPlace.xz / 140.0).xyz * 2.0 - 1.0;
        normal = normalize(normal + (viewMatrix * vec4(bump.x, 0.0, -bump.y, 0.0)).xyz * (0.35 + bare * 0.65));
        // Over the woods the light falls on rounded treetops, not on the flat ground under them.
        vec2 crown = vPlace.xz / 17.0;
        vec2 tilt = vec2(blotch(crown - vec2(0.3, 0.0)) - blotch(crown + vec2(0.3, 0.0)), blotch(crown - vec2(0.0, 0.3)) - blotch(crown + vec2(0.0, 0.3)));
        normal = normalize(normal + (viewMatrix * vec4(tilt.x, 0.0, tilt.y, 0.0)).xyz * 1.6 * wooded * (1.0 - bare));`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor = vec3(0.0); material.specularColorBlended = vec3(0.0); material.specularF90 = 0.0;')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= vShade.x; reflectedLight.indirectDiffuse *= vShade.y;')
      // Air between: farther ranges turn the colour of the sky, and mist lies along the water.
      .replace('#include <fog_fragment>', `
        float away = length(vViewPosition);
        float mist = 1.0 - exp(-away * uMist);
        mist += (1.0 - smoothstep(0.0, 110.0, vPlace.y)) * 0.22 * smoothstep(1200.0, 3000.0, away);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze * vec3(0.86, 0.95, 1.1), min(mist, 0.93));`);
  };

  for (let tj = 0; tj < N - 1; tj += TILE) {
    for (let ti = 0; ti < N - 1; ti += TILE) {
      const w = Math.min(TILE, N - 1 - ti) + 1, d = Math.min(TILE, N - 1 - tj) + 1;
      const index = [], used = new Map(), position = [], normal = [], light = [];
      const corner = (i, j) => {
        const key = j * N + i;
        let v = used.get(key);
        if (v === undefined) {
          v = used.size;
          used.set(key, v);
          position.push(-half + i * cell, at(i, j), -half + j * cell);
          const nx = at(i - 1, j) - at(i + 1, j), ny = 2 * cell, nz = at(i, j - 1) - at(i, j + 1), n = Math.hypot(nx, ny, nz);
          normal.push(nx / n, ny / n, nz / n);
          light.push(...shade(i, j));
        }
        return v;
      };
      for (let j = tj; j < tj + d - 1; j++) {
        for (let i = ti; i < ti + w - 1; i++) {
          // Squares wholly under the sea are never seen.
          if (Math.max(at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)) < -2) continue;
          const a = corner(i, j), b = corner(i, j + 1), c = corner(i + 1, j), e = corner(i + 1, j + 1);
          index.push(a, b, c, c, b, e);
        }
      }
      if (!index.length) continue;
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
      geometry.setAttribute('shade', new THREE.Float32BufferAttribute(light, 2));
      geometry.setIndex(index);
      scene.add(new THREE.Mesh(geometry, material));
    }
  }
}
