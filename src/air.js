// The air itself: mist lying near the road and lit by the sun (volumetric fog), shafts of light past whatever hides the
// sun, and the sun's glare in the lens. This pass also draws the scene, since the mist needs to know how far away things are.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const ahead = new THREE.Vector3(), there = new THREE.Vector3();

// Where the sun is on the screen (0..1 each way) and how much of its rays and glare to show, 0..1.
export function sunOnScreen(camera, direction) {
  camera.getWorldDirection(ahead);
  const facing = ahead.dot(direction);
  if (facing <= 0.2) return { x: 0.5, y: 0.5, seen: 0 };
  camera.getWorldPosition(there).addScaledVector(direction, 1000).project(camera);
  const off = Math.max(Math.abs(there.x), Math.abs(there.y));
  return { x: there.x * 0.5 + 0.5, y: there.y * 0.5 + 0.5, seen: (1 - smooth(0.9, 1.8, off)) * smooth(0.2, 0.5, facing) };
}

// Soft blotches that repeat without a seam, so the mist can lie in patches.
function noiseTexture(size = 64) {
  const lattice = Array.from({ length: 16 * 16 }, (_, i) => { const v = Math.sin(i * 91.17 + 3.1) * 43758.5453; return v - Math.floor(v); });
  const value = (x, y, cells) => {
    const fx = (x / size) * cells, fy = (y / size) * cells, i = Math.floor(fx), j = Math.floor(fy);
    const u = smooth(0, 1, fx - i), v = smooth(0, 1, fy - j);
    const at = (a, b) => lattice[((b % cells) * 16 + (a % cells))];
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
  };
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) data.fill(Math.round((value(x, y, 8) * 0.68 + value(x, y, 16) * 0.32) * 255), (y * size + x) * 4, (y * size + x) * 4 + 4);
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const WHOLE = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

// Light streaming from the sun round whatever stands before it: each spot gathers the open sky between it and the sun.
const RAYS = `
  uniform sampler2D tDepth; uniform vec2 sunAt; uniform float aspect, sunSeen; varying vec2 vUv;
  void main() {
    vec2 stride = (sunAt - vUv) * (0.92 / 36.0);
    vec2 at = vUv + stride * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float sum = 0.0, weight = 1.0;
    for (int i = 0; i < 36; i++) {
      vec2 d = (at - sunAt) * vec2(aspect, 1.0);
      sum += float(texture2D(tDepth, at).x > 0.999999) * exp(-dot(d, d) * 9.0) * weight;
      weight *= 0.955;
      at += stride;
    }
    gl_FragColor = vec4(vec3(sum / 18.0 * sunSeen), 1.0);
  }`;

const AIR_VERTEX = `
  uniform sampler2D tDepth; uniform vec2 sunAt; uniform float sunSeen; varying vec2 vUv; varying float vSun;
  void main() {
    vUv = uv;
    // How much of the sun is not hidden behind something, once for the whole screen.
    vSun = 0.0;
    if (sunSeen > 0.0) {
      for (int i = 0; i < 9; i++) vSun += float(texture2D(tDepth, sunAt + vec2(float(i % 3) - 1.0, float(i / 3) - 1.0) * 0.008).x > 0.999999);
      vSun *= sunSeen / 9.0;
    }
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }`;

const AIR = `
  uniform sampler2D tColor, tDepth, tRays, tNoise;
  uniform mat4 unproject, toWorld; uniform vec3 eye, sunDir, mistColour, sunColour;
  uniform vec2 sunAt; uniform float aspect, time, on, density, falloff, floorY, patches, rays, flare;
  varying vec2 vUv; varying float vSun;

  float spot(vec2 at, float size) { float d = length((vUv - at) * vec2(aspect, 1.0)) / size; return smoothstep(1.0, 0.75, d) * (0.35 + 0.65 * smoothstep(0.3, 0.9, d)); }

  void main() {
    vec4 scene = texture2D(tColor, vUv);
    // A glint of the sun can be hundreds of times brighter than white, which the bloom would smear over half the car.
    scene.rgb = min(scene.rgb, vec3(7.0));
    if (on < 0.5) { gl_FragColor = scene; return; }
    float depth = texture2D(tDepth, vUv).x;
    vec4 view = unproject * vec4(vUv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
    vec3 ray = (toWorld * vec4(view.xyz / view.w, 1.0)).xyz - eye;
    bool sky = depth > 0.999999;
    float far = sky ? 420.0 : length(ray);
    vec3 dir = normalize(ray);
    // Walk out along the line of sight, adding up the mist on the way.
    float reach = min(far, 240.0), stride = reach / 8.0, thick = 0.0;
    float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    for (int i = 0; i < 8; i++) {
      vec3 p = eye + dir * stride * (float(i) + jitter);
      float low = exp(-max(p.y - floorY, 0.0) * falloff);
      float patchy = texture2D(tNoise, p.xz * 0.011 + vec2(time * 0.012, time * 0.005)).r * 0.65
        + texture2D(tNoise, p.xz * 0.047 - vec2(time * 0.03, 0.0)).r * 0.35;
      thick += low * max(1.0 + (patchy - 0.5) * 2.6 * patches, 0.0);
    }
    thick *= density * stride;
    // Farther than that it carries on, thinner and without patches.
    thick += density * 0.35 * min(far - reach, 500.0) * exp(-max(eye.y + dir.y * (reach + 60.0) - floorY, 0.0) * falloff);
    float facing = max(dot(dir, sunDir), 0.0);
    vec3 lit = mistColour + sunColour * (pow(facing, 7.0) + pow(facing, 2.0) * 0.12);
    vec3 colour = mix(lit, scene.rgb, exp(-thick));
    colour += sunColour * texture2D(tRays, vUv).r * rays;
    if (flare > 0.0 && vSun > 0.0) {
      vec2 d = (vUv - sunAt) * vec2(aspect, 1.0);
      vec2 axis = vec2(0.5) - sunAt;
      vec3 glare = sunColour * (exp(-dot(d, d) * 110.0) * 0.7 + exp(-abs(d.y) * 190.0) * exp(-abs(d.x) * 2.8) * 0.45);
      // faint rings along the line through the middle of the lens
      glare += vec3(0.04, 0.024, 0.01) * spot(sunAt + axis * 0.75, 0.035) + vec3(0.008, 0.022, 0.018) * spot(sunAt + axis * 1.35, 0.06)
        + vec3(0.006, 0.006, 0.016) * spot(sunAt + axis * 2.1, 0.1);
      colour += glare * flare * vSun;
    }
    gl_FragColor = vec4(colour, scene.a);
  }`;

export class SceneWithAir extends Pass {
  constructor(scene, camera, { samples = 4 } = {}) {
    super();
    this.needsSwap = false;
    this.scene = scene;
    this.camera = camera;
    this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples, depthTexture: new THREE.DepthTexture(4, 4) });
    this.shafts = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    this.mist = true;
    this.floor = null;
    const sunAt = { value: new THREE.Vector2(0.5, 0.5) }, sunSeen = { value: 0 }, aspect = { value: 1 }, tDepth = { value: this.target.depthTexture };
    this.uniforms = {
      tColor: { value: this.target.texture }, tDepth, tRays: { value: this.shafts.texture }, tNoise: { value: noiseTexture() },
      unproject: { value: new THREE.Matrix4() }, toWorld: { value: new THREE.Matrix4() }, eye: { value: new THREE.Vector3() },
      sunDir: { value: new THREE.Vector3(0, 1, 0) }, mistColour: { value: new THREE.Vector3() }, sunColour: { value: new THREE.Vector3() },
      sunAt, sunSeen, aspect, time: { value: 0 }, on: { value: 1 },
      density: { value: 0 }, falloff: { value: 0.1 }, floorY: { value: 0 }, patches: { value: 1 }, rays: { value: 0 }, flare: { value: 0 },
    };
    this.air = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: AIR_VERTEX, fragmentShader: AIR, depthTest: false, depthWrite: false }));
    this.rays = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { tDepth, sunAt, sunSeen, aspect }, vertexShader: WHOLE, fragmentShader: RAYS, depthTest: false, depthWrite: false,
    }));
    this.depthBelow = 2;
  }

  setSize(width, height) {
    this.target.setSize(width, height);
    this.shafts.setSize(Math.max(4, width >> 2), Math.max(4, height >> 2));
    this.uniforms.aspect.value = width / height;
  }

  // How this map's air looks, and where its sun is.
  setLook({ density, falloff, depth, colour, sun, patches, rays, flare }, sunDirection) {
    const u = this.uniforms;
    u.density.value = density; u.falloff.value = falloff; u.patches.value = patches; u.rays.value = rays; u.flare.value = flare;
    u.mistColour.value.set(...colour);
    u.sunColour.value.set(...sun);
    u.sunDir.value.copy(sunDirection).normalize();
    this.depthBelow = depth;
  }

  // `road` is the height of the road by the car: the mist lies a little under it.
  setFloor(road) { this.uniforms.floorY.value = road - this.depthBelow; }

  render(renderer, writeBuffer, readBuffer) {
    renderer.setRenderTarget(this.target);
    renderer.render(this.scene, this.camera);
    const u = this.uniforms;
    u.on.value = this.mist ? 1 : 0;
    if (this.mist) {
      this.camera.updateMatrixWorld();
      u.unproject.value.copy(this.camera.projectionMatrixInverse);
      u.toWorld.value.copy(this.camera.matrixWorld);
      this.camera.getWorldPosition(u.eye.value);
      const sun = u.rays.value || u.flare.value ? sunOnScreen(this.camera, u.sunDir.value) : null;
      u.sunSeen.value = sun?.seen ?? 0;
      if (sun) u.sunAt.value.set(sun.x, sun.y);
      renderer.setRenderTarget(this.shafts);
      if (u.rays.value && u.sunSeen.value > 0) this.rays.render(renderer);
      else renderer.clear();
    }
    renderer.setRenderTarget(this.renderToScreen ? null : readBuffer);
    this.air.render(renderer);
  }
}
