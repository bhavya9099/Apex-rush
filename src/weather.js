// Falling snow and driving rain round the camera, and the lightning that goes with the rain.
// The drops stand still in the world (or fall through it) and wrap round a box that travels with the camera,
// so driving through them looks like driving through weather.
import * as THREE from 'three';

const scatter = (count, box, each) => {
  const at = new Float32Array(count * 3 * each), end = new Float32Array(count * each);
  for (let i = 0; i < count; i++) {
    const x = Math.random() * box.x, y = Math.random() * box.y, z = Math.random() * box.z;
    for (let k = 0; k < each; k++) { at.set([x, y, z], (i * each + k) * 3); end[i * each + k] = k; }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(at, 3));
  geometry.setAttribute('end', new THREE.BufferAttribute(end, 1));
  return geometry;
};

function snowfall(count) {
  const box = new THREE.Vector3(56, 26, 56);
  const material = new THREE.ShaderMaterial({
    uniforms: { box: { value: box }, time: { value: 0 }, eye: { value: new THREE.Vector3() }, scale: { value: 600 } },
    vertexShader: `uniform vec3 box, eye; uniform float time, scale; varying float vAlpha;
      void main(){
        float own = fract(position.x * 7.31 + position.z * 3.17);
        vec3 drift = vec3(sin(time * 0.7 + own * 6.3) * 0.8 + time * 0.9, -time * (1.3 + own), cos(time * 0.5 + own * 9.0) * 0.8);
        vec3 at = mod(position + drift - eye + box * 0.5, box) - box * 0.5 + eye;
        vec4 mv = viewMatrix * vec4(at, 1.0);
        gl_PointSize = clamp((0.045 + own * 0.05) * scale / -mv.z, 1.0, 14.0);
        vAlpha = smoothstep(0.6, 2.5, -mv.z) * (1.0 - smoothstep(18.0, 28.0, -mv.z));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying float vAlpha;
      void main(){ float a = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5)) * vAlpha * 0.9; if (a < 0.01) discard; gl_FragColor = vec4(0.9, 0.93, 1.0, a); }`,
    transparent: true,
    depthWrite: false,
  });
  return new THREE.Points(scatter(count, box, 1), material);
}

function rainfall(count) {
  const box = new THREE.Vector3(36, 20, 36);
  const material = new THREE.ShaderMaterial({
    uniforms: { box: { value: box }, time: { value: 0 }, eye: { value: new THREE.Vector3() }, streak: { value: new THREE.Vector3() } },
    vertexShader: `attribute float end; uniform vec3 box, eye, streak; uniform float time; varying float vAlpha;
      void main(){
        float own = fract(position.x * 7.31 + position.z * 3.17);
        vec3 fall = vec3(1.6, -17.0 - own * 5.0, 0.5) * time;
        vec3 at = mod(position + fall - eye + box * 0.5, box) - box * 0.5 + eye;
        // The far end of the streak is where the drop was a moment ago, seen from a camera that was further back.
        at += streak * end;
        vec4 mv = viewMatrix * vec4(at, 1.0);
        vAlpha = (1.0 - end * 0.75) * smoothstep(1.0, 3.5, -mv.z) * (1.0 - smoothstep(12.0, 19.0, -mv.z));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying float vAlpha;
      void main(){ float a = vAlpha * 0.38; if (a < 0.01) discard; gl_FragColor = vec4(0.72, 0.8, 0.92, a); }`,
    transparent: true,
    depthWrite: false,
  });
  return new THREE.LineSegments(scatter(count, box, 2), material);
}

// `kind` is 'snow' or 'rain'.
export function createWeather(scene, kind, { low = false } = {}) {
  const rain = kind === 'rain';
  const drops = rain ? rainfall(low ? 1400 : 3200) : snowfall(low ? 3500 : 9000);
  drops.frustumCulled = false;
  drops.renderOrder = 2;
  scene.add(drops);
  const uniforms = drops.material.uniforms;
  const before = new THREE.Vector3(), speed = new THREE.Vector3(), now = new THREE.Vector3();
  let first = true, wait = 6, flash = 0, age = 9;

  return {
    drops,
    // Call after the camera has moved. Returns { flash: 0..1, struck: true on the frame lightning starts }.
    update(dt, time, camera, height) {
      camera.getWorldPosition(now);
      // How fast the camera is moving, smoothed; a jump (a new race, a reset) is not speed.
      if (first || dt <= 0 || now.distanceTo(before) > 6) speed.set(0, 0, 0);
      else speed.lerp(before.sub(now).negate().divideScalar(dt), Math.min(1, dt * 12));
      first = false;
      before.copy(now);
      uniforms.time.value = time % 600;
      uniforms.eye.value.copy(now);
      if (!rain) {
        uniforms.scale.value = height / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
        return { flash: 0, struck: false };
      }
      uniforms.streak.value.set(speed.x - 1.6, speed.y + 19, speed.z - 0.5).multiplyScalar(0.028);

      // Lightning: two quick pulses every now and then.
      wait -= dt;
      const struck = wait <= 0;
      if (struck) { wait = 8 + Math.random() * 12; age = 0; }
      age += dt;
      flash = age < 0.09 ? 0.55 : age < 0.17 ? 0.08 : age < 0.26 ? 0.4 : flash * Math.max(0, 1 - dt * 9);
      return { flash, struck };
    },
  };
}
