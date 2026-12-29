// Planar reflection: the world drawn once more from under the mirror, for the wet road and the water to show.
import * as THREE from 'three';

const look = new THREE.Vector3(), seen = new THREE.Vector3(), aim = new THREE.Vector3(), eye = new THREE.Vector3(), turn = new THREE.Matrix4();
const plane = new THREE.Plane(), under = new THREE.Vector4(), corner = new THREE.Vector4();

// Puts `out` where `camera` appears in the mirror through `point` facing `normal`, and writes into `matrix` the way from a
// world position to its place in that picture. False when the camera is under the mirror, which has nothing to show.
// `clip` cuts away what lies under the mirror: only for a level one (see below).
export function aimMirror(camera, point, normal, out, matrix, clip = false) {
  eye.setFromMatrixPosition(camera.matrixWorld);
  seen.subVectors(point, eye);
  if (seen.dot(normal) >= 0) return false;
  seen.reflect(normal).negate().add(point);
  turn.extractRotation(camera.matrixWorld);
  look.set(0, 0, -1).applyMatrix4(turn).add(eye);
  aim.subVectors(point, look).reflect(normal).negate().add(point);
  out.position.copy(seen);
  out.up.set(0, 1, 0).applyMatrix4(turn).reflect(normal);
  out.lookAt(aim);
  out.near = camera.near;
  out.far = camera.far;
  out.updateMatrixWorld();
  out.matrixWorldInverse.copy(out.matrixWorld).invert();
  out.projectionMatrix.copy(camera.projectionMatrix);
  matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(out.projectionMatrix).multiply(out.matrixWorldInverse);

  if (clip) {
    // The near plane is bent onto the mirror. This bends the far plane too, and the whole of a sloping mirror carried out
    // to the horizon would cut off the low sky, so the road does without: what lies under it faces up and is not drawn.
    plane.setFromNormalAndCoplanarPoint(normal, point).applyMatrix4(out.matrixWorldInverse);
    under.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const m = out.projectionMatrix.elements;
    corner.set((Math.sign(under.x) + m[8]) / m[0], (Math.sign(under.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14]);
    under.multiplyScalar(2 / under.dot(corner));
    m[2] = under.x; m[6] = under.y; m[10] = under.z + 1; m[14] = under.w;
  }
  out.projectionMatrixInverse.copy(out.projectionMatrix).invert();
  return true;
}

// The road as a flat mirror: the slope of it a little ahead of (x, z), where reflections are looked at.
export function roadPlane(track, x, z, ahead = 14) {
  const s = track.nearest(x, z).s + ahead;
  const at = track.pointAt(s), from = track.pointAt(s - 10), to = track.pointAt(s + 10);
  const tangent = new THREE.Vector3(to.x - from.x, to.y - from.y, to.z - from.z).normalize();
  const right = new THREE.Vector3(-at.tz, 0, at.tx);
  const normal = new THREE.Vector3().crossVectors(right, tangent).normalize();
  if (normal.y < 0) normal.negate();
  return { point: new THREE.Vector3(at.x, at.y + 0.06, at.z), normal };
}

// Owns the picture. `uniforms` are shared by every material that shows it, so turning it on and off rebuilds nothing.
export function createMirror(renderer) {
  const target = new THREE.WebGLRenderTarget(4, 4, {
    type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
  });
  const camera = new THREE.PerspectiveCamera();
  const uniforms = { uMirror: { value: target.texture }, uMirrorMatrix: { value: new THREE.Matrix4() }, uMirrorOn: { value: 0 } };
  let scale = 0;
  return {
    uniforms,
    camera,
    get scale() { return scale; },
    // `share` is the picture's size against the screen's; 0 turns reflections off.
    setSize(width, height, share) {
      scale = share;
      if (share) target.setSize(Math.max(4, Math.round(width * share)), Math.max(4, Math.round(height * share)));
      else uniforms.uMirrorOn.value = 0;
    },
    // Draws the picture for this frame. `hidden` is what must not be in it, above all the surface that shows it.
    render(scene, view, { point, normal, clip }, hidden) {
      view.updateMatrixWorld();
      uniforms.uMirrorOn.value = 0;
      if (!scale || !aimMirror(view, point, normal, camera, uniforms.uMirrorMatrix.value, clip)) return;
      const was = hidden.map((object) => object.visible);
      hidden.forEach((object) => { object.visible = false; });
      const before = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(before);
      hidden.forEach((object, i) => { object.visible = was[i]; });
      uniforms.uMirrorOn.value = 1;
    },
  };
}

// Lets a standard material show the mirror instead of the sky wherever it is smooth enough. `ripple` bends the picture with
// the surface's bumps; `smear` draws reflections out up and down, as a wet road does.
export function reflective(material, mirror, { strength = 1, ripple = 0.08, smear = 0.07 } = {}) {
  const before = material.onBeforeCompile.bind(material), key = material.customProgramCacheKey.bind(material);
  const own = { uMirrorStrength: { value: strength }, uMirrorRipple: { value: ripple }, uMirrorSmear: { value: smear } };
  material.customProgramCacheKey = () => `${key()}|mirror`;
  material.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer);
    Object.assign(shader.uniforms, mirror.uniforms, own);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 uMirrorMatrix; varying vec4 vMirrorAt;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvMirrorAt = uMirrorMatrix * modelMatrix * vec4(transformed, 1.0);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uMirror; uniform float uMirrorOn, uMirrorStrength, uMirrorRipple, uMirrorSmear; varying vec4 vMirrorAt;`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        #ifdef USE_ENVMAP
        {
          float gloss = 1.0 - smoothstep(0.28, 0.7, material.roughness);
          float weight = uMirrorOn * uMirrorStrength * gloss;
          if (weight > 0.001) {
            vec2 at = vMirrorAt.xy / vMirrorAt.w + (normal.xy - nonPerturbedNormal.xy) * uMirrorRipple;
            float spread = material.roughness * uMirrorSmear, soft = material.roughness * 6.0;
            vec3 picture = textureLod(uMirror, at, soft).rgb * 0.36
              + textureLod(uMirror, at + vec2(0.0, spread), soft).rgb * 0.22 + textureLod(uMirror, at - vec2(0.0, spread), soft).rgb * 0.22
              + textureLod(uMirror, at + vec2(0.0, spread * 2.3), soft).rgb * 0.1 + textureLod(uMirror, at - vec2(0.0, spread * 2.3), soft).rgb * 0.1;
            radiance = mix(radiance, picture, weight);
          }
        }
        #endif`);
  };
  return material;
}
