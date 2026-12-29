// Sparks from metal against metal, and the leaves that blow about on the coast.
import * as THREE from 'three';
import { LIMIT } from './track.js';

const GRAVITY = 16;

// The sparks as plain numbers, so their flight can be tested.
export function createSparkSim(count) {
  const sparks = Array.from({ length: count }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 1, life: 1 }));
  let next = 0;
  return {
    emit(x, y, z, vx, vy, vz, life) {
      Object.assign(sparks[next], { x, y, z, vx, vy, vz, life, age: 0 });
      next = (next + 1) % count;
    },
    update(dt, floor) {
      for (const s of sparks) {
        if (s.age >= s.life) continue;
        s.age += dt;
        s.vy -= GRAVITY * dt;
        s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
        if (s.y < floor) {
          s.y = floor + (floor - s.y) * 0.3;
          s.vy = -s.vy * 0.45; s.vx *= 0.8; s.vz *= 0.8;
        }
      }
    },
    each(fn) { sparks.forEach((s, i) => { if (s.age < s.life) fn(s, i); }); },
  };
}

// What a car strikes this frame: how many sparks (not always a whole number) and on which side of the road
// (-1, 1, or 0 for a knock away from the rails). `hitBefore` is last frame's knock, so one is not counted twice.
export function strike({ speed, hit }, hitBefore, lateral, dt) {
  const off = Math.abs(lateral);
  const side = off > LIMIT - 1.5 ? Math.sign(lateral) : 0;
  if (hit - hitBefore > 0.12) return { side, count: 14 + hit * 50 };
  if (off > LIMIT - 0.15 && speed > 8) return { side, count: Math.min(2, speed / 25) * 70 * dt };
  return { side, count: 0 };
}

// Drawn as short glowing strokes along the way each one is going.
export function createSparks(scene, count = 420) {
  const sim = createSparkSim(count);
  const position = new Float32Array(count * 6), colour = new Float32Array(count * 6);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('color', new THREE.BufferAttribute(colour, 3).setUsage(THREE.DynamicDrawUsage));
  const lines = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  lines.frustumCulled = false;
  scene.add(lines);
  const spread = (size) => (Math.random() - 0.5) * size;
  return {
    object: lines,
    // `amount` sparks from the point, carried along with the car at (vx, vz).
    burst(x, y, z, vx, vz, amount) {
      for (let n = amount; n > 0; n--) {
        if (Math.random() > n) break;
        const keep = 0.45 + Math.random() * 0.4;
        sim.emit(x + spread(0.4), y + spread(0.3), z + spread(0.4), vx * keep + spread(9), 1 + Math.random() * 6, vz * keep + spread(9), 0.25 + Math.random() * 0.55);
      }
    },
    update(dt, floor) {
      sim.update(dt, floor);
      colour.fill(0);
      sim.each((s, i) => {
        const left = 1 - s.age / s.life, trail = 0.022;
        position.set([s.x, s.y, s.z, s.x - s.vx * trail, s.y - s.vy * trail, s.z - s.vz * trail], i * 6);
        colour.set([7 * left, 3.6 * left * left, 1.2 * left * left, 2.4 * left, 0.6 * left, 0.1 * left], i * 6);
      });
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.color.needsUpdate = true;
    },
  };
}

// Leaves and specks of pollen adrift round the camera. They wrap round a box that travels with it, as the weather does.
export function createLeaves(scene, { low = false } = {}) {
  const count = low ? 220 : 520, box = new THREE.Vector3(48, 14, 48);
  const at = new Float32Array(count * 3);
  for (let i = 0; i < at.length; i += 3) at.set([Math.random() * box.x, Math.random() * box.y, Math.random() * box.z], i);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(at, 3));
  const material = new THREE.ShaderMaterial({
    uniforms: { box: { value: box }, time: { value: 0 }, eye: { value: new THREE.Vector3() }, scale: { value: 600 }, floorY: { value: 0 } },
    vertexShader: `uniform vec3 box, eye; uniform float time, scale, floorY; varying float vAlpha, vTurn, vLeaf; varying vec3 vTint;
      void main(){
        float own = fract(position.x * 7.31 + position.z * 3.17), other = fract(position.x * 2.19 + position.z * 9.73);
        vLeaf = step(0.72, own);
        vec3 drift = vec3(time * 1.6 + sin(time * 1.3 + own * 40.0) * 0.7, -time * mix(0.08, 0.55, vLeaf), sin(time * 0.9 + other * 40.0) * 0.9);
        vec3 at = mod(position + drift - eye + box * 0.5, box) - box * 0.5 + eye;
        at.y = floorY + mod(position.y + drift.y, box.y * 0.5);
        vec4 mv = viewMatrix * vec4(at, 1.0);
        gl_PointSize = clamp(mix(0.022, 0.11, vLeaf) * scale / -mv.z, 1.0, 22.0);
        vTurn = time * (2.0 + other * 3.0) + own * 30.0;
        vTint = vLeaf > 0.5 ? mix(vec3(0.32, 0.2, 0.02), vec3(0.16, 0.24, 0.03), other) : vec3(2.2, 1.7, 0.9);
        vAlpha = smoothstep(1.0, 3.0, -mv.z) * (1.0 - smoothstep(16.0, 24.0, -mv.z)) * mix(0.45, 0.95, vLeaf);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying float vAlpha, vTurn, vLeaf; varying vec3 vTint;
      void main(){
        vec2 p = gl_PointCoord - 0.5;
        p = mat2(cos(vTurn), -sin(vTurn), sin(vTurn), cos(vTurn)) * p;
        // A leaf is a pointed oval, seen more or less edge-on as it tumbles; pollen is a soft dot.
        float shape = vLeaf > 0.5 ? smoothstep(0.5, 0.38, length(vec2(p.x, p.y * (1.8 + abs(sin(vTurn * 0.7)) * 2.0)))) : smoothstep(0.5, 0.0, length(p));
        float a = shape * vAlpha;
        if (a < 0.02) discard;
        gl_FragColor = vec4(vTint, a);
      }`,
    transparent: true,
    depthWrite: false,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 2;
  scene.add(points);
  const uniforms = material.uniforms;
  return {
    object: points,
    // Call after the camera has moved. `floor` is the height of the road there, `height` that of the picture.
    update(time, camera, floor, height) {
      uniforms.time.value = time % 600;
      camera.getWorldPosition(uniforms.eye.value);
      uniforms.floorY.value = floor + 0.2;
      uniforms.scale.value = height / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    },
  };
}
