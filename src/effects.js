// Screen effects (bloom, speed blur, colour) and the things the car leaves behind: smoke, skids, flames.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SceneWithAir } from './air.js';

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, speed: { value: 0 }, boost: { value: 0 }, hurt: { value: 0 }, tint: { value: new THREE.Vector3(1, 1, 1) }, sat: { value: 1 }, lift: { value: new THREE.Vector3() }, gain: { value: new THREE.Vector3(1, 1, 1) }, grain: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float time; uniform float speed; uniform float boost; uniform float hurt; uniform vec3 tint; uniform float sat; uniform vec3 lift; uniform vec3 gain; uniform float grain; varying vec2 vUv;
    void main() {
      vec2 d = vUv - vec2(0.5, 0.52);
      float edge = smoothstep(0.16, 0.62, length(d * vec2(1.0, 1.25)));
      float amount = (speed * 0.017 + boost * 0.03) * edge;
      vec3 col = vec3(0.0);
      for (int i = 0; i < 8; i++) col += texture2D(tDiffuse, vUv - d * amount * (float(i) / 7.0)).rgb;
      col /= 8.0;
      float split = boost * 0.0005 * edge;
      col.r = mix(col.r, texture2D(tDiffuse, vUv - d * split).r, step(0.001, split));
      col.b = mix(col.b, texture2D(tDiffuse, vUv + d * split).b, step(0.001, split));
      float grey = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(grey), col, 1.1 * sat);                            // richer colour
      col = (col - 0.5) * 1.055 + 0.5;                                  // a touch of contrast
      col *= mix(vec3(0.96, 0.99, 1.05), vec3(1.04, 1.0, 0.95), grey);  // cool shadows, warm light
      col *= tint;                                                      // the chapter's time of day
      col = col * gain + lift * (1.0 - clamp(col, 0.0, 1.0));           // the map's film look: highlights, then shadows
      // Streaks of rushing air round the edges, at very high speed and on nitro.
      float rush = boost + max(0.0, speed - 0.6) * 0.8;
      float spoke = atan(d.y, d.x) * 46.0;
      float pick = fract(sin(floor(spoke) * 91.7 + floor(time * 20.0) * 13.1) * 43758.5453);
      float streak = step(0.8, pick) * pow(max(0.0, 1.0 - abs(fract(spoke) - 0.5) * 2.4), 2.0);
      col += streak * rush * 0.2 * smoothstep(0.3 + 0.2 * fract(pick * 9.0), 0.72, length(d));
      col *= 1.0 - 0.34 * smoothstep(0.35, 0.85, length(d));            // vignette
      col = mix(col, vec3(0.95, 0.08, 0.2), hurt * 0.75 * smoothstep(0.25, 0.68, length(d)));   // red edges after a knock
      // Fine film grain, stronger in the shadows.
      float speck = fract(sin(dot(vUv * vec2(1280.0, 720.0) + fract(time * 7.0) * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
      col += speck * grain * (1.0 - 0.6 * grey);
      gl_FragColor = vec4(col, 1.0);
    }`,
};

export function createPost(renderer, scene, camera, { low = false } = {}) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType });
  const composer = new EffectComposer(renderer, target);
  const view = new SceneWithAir(scene, camera, { samples: low ? 2 : 4 });
  composer.addPass(view);
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.24, 0.36, 3.6);
  bloom.enabled = !low;
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const grade = new ShaderPass(GradeShader);
  composer.addPass(grade);
  return {
    bloom,
    setScene(next) { view.scene = next; },          // another map
    // The map's mist and film look; `sunDirection` is where its sun stands.
    setLook({ mist, grade: { lift, gain, grain } }, sunDirection) {
      view.setLook(mist, sunDirection);
      grade.uniforms.lift.value.set(...lift);
      grade.uniforms.gain.value.set(...gain);
      grade.uniforms.grain.value = grain;
    },
    setMist(on) { view.mist = on; },
    setFloor(road) { view.setFloor(road); },
    setMood({ tint, sat }) {
      grade.uniforms.tint.value.set(...tint);
      grade.uniforms.sat.value = sat;
    },
    render(speed, boost, time = 0, hurt = 0) {
      grade.uniforms.hurt.value = hurt;
      grade.uniforms.time.value = time % 100;
      grade.uniforms.speed.value = speed;
      grade.uniforms.boost.value = boost;
      view.uniforms.time.value = time % 600;
      composer.render();
    },
    setSize(w, h, ratio) {
      composer.setPixelRatio(ratio);
      composer.setSize(w, h);
    },
  };
}

// One draw call of soft round puffs.
export function createSmoke(scene, count = 520) {
  const position = new Float32Array(count * 3), colour = new Float32Array(count * 3), data = new Float32Array(count * 2);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('tint', new THREE.BufferAttribute(colour, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('look', new THREE.BufferAttribute(data, 2).setUsage(THREE.DynamicDrawUsage));
  const material = new THREE.ShaderMaterial({
    uniforms: { scale: { value: 600 } },
    vertexShader: `attribute vec3 tint; attribute vec2 look; uniform float scale; varying vec3 vTint; varying float vAlpha;
      void main(){ vTint = tint; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = min(look.x * scale / -mv.z, 420.0);
        vAlpha = look.y * smoothstep(1.5, 5.0, -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vTint; varying float vAlpha;
      void main(){ vec2 p = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.05, length(p)) * vAlpha; if (a < 0.004) discard;
        gl_FragColor = vec4(vTint, a); }`,
    transparent: true,
    depthWrite: false,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  scene.add(points);
  const puffs = Array.from({ length: count }, () => ({ age: 1, life: 1 }));
  let next = 0;
  return {
    material,
    points,
    emit(x, y, z, tint, size, life, vx = 0, vy = 0.7, vz = 0) {
      Object.assign(puffs[next], { x, y, z, vx, vy, vz, size, life, age: 0, tint });
      next = (next + 1) % count;
    },
    update(dt) {
      puffs.forEach((p, i) => {
        if (p.age >= p.life) { data[i * 2 + 1] = 0; return; }
        p.age += dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        p.vx *= 1 - dt * 1.3; p.vz *= 1 - dt * 1.3;
        const t = p.age / p.life;
        position.set([p.x, p.y, p.z], i * 3);
        colour.set([p.tint.r, p.tint.g, p.tint.b], i * 3);
        data[i * 2] = p.size * (0.5 + t * 1.9);
        data[i * 2 + 1] = 0.3 * (1 - t) * Math.min(1, t * 10);
      });
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.tint.needsUpdate = true;
      geometry.attributes.look.needsUpdate = true;
    },
  };
}

// Black rubber left on the road; old marks are reused.
export function createSkids(scene, segments = 500) {
  const position = new Float32Array(segments * 2 * 18);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3).setUsage(THREE.DynamicDrawUsage));
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    color: 0x050505, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6,
  }));
  mesh.frustumCulled = false;
  scene.add(mesh);
  const last = [null, null];
  let next = 0;
  return {
    object: mesh,
    add(wheel, x, y, z) {
      const prev = last[wheel];
      const now = { x, y, z };
      if (prev) {
        const dx = x - prev.x, dz = z - prev.z, len = Math.hypot(dx, dz);
        if (len < 0.25) return;
        if (len < 6) {
          const ox = (-dz / len) * 0.13, oz = (dx / len) * 0.13;
          const a = [prev.x + ox, prev.y, prev.z + oz], b = [prev.x - ox, prev.y, prev.z - oz];
          const c = [x + ox, y, z + oz], d = [x - ox, y, z - oz];
          position.set([a, b, c, c, b, d].flat(), next * 18);
          next = (next + 1) % (segments * 2);
          geometry.attributes.position.needsUpdate = true;
        }
      }
      last[wheel] = now;
    },
    lift() { last[0] = last[1] = null; },
    clear() { position.fill(0); geometry.attributes.position.needsUpdate = true; last[0] = last[1] = null; },
  };
}

// Blue nitro flames at the exhaust tips.
export function createFlames(scene, exhausts) {
  const make = (radius, length, colour) => {
    const g = new THREE.ConeGeometry(radius, length, 16, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -length / 2);
    return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }));
  };
  const flames = exhausts.map((tip) => {
    const holder = new THREE.Group();
    holder.add(make(0.075, 0.85, new THREE.Color(0.25, 0.8, 3.4)), make(0.038, 0.42, new THREE.Color(2.4, 3, 4.4)));
    holder.visible = false;
    tip.add(holder);
    return holder;
  });
  // The glow lives in the scene, not on the car: hiding the car (for its mirror) must not change how many lights
  // there are, or every material is rebuilt.
  const glow = new THREE.PointLight(0x4a8dff, 0, 8, 1.4);
  const behind = new THREE.Vector3();
  scene.add(glow);
  return {
    // `shine` is less than 1 where the road is wet or snowy and throws the light straight back.
    update(on, time, shine = 1) {
      glow.intensity = on ? (4.5 + Math.sin(time * 61)) * shine : 0;
      if (on) glow.position.copy(exhausts[0].parent.localToWorld(behind.set(0, 0.7, -3.3)));
      flames.forEach((f, i) => {
        f.visible = on;
        if (on) f.scale.set(1, 1, 0.8 + Math.abs(Math.sin(time * 47 + i * 2)) * 0.45);
      });
    },
  };
}
