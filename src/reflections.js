// What the car's paint and glass mirror: the road, rails and trees around it right now, not just the sky.
// One side of a small picture cube is redrawn each frame, so a full turn takes six frames.
import * as THREE from 'three';

export function createReflections(renderer, scene) {
  const target = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
  const probe = new THREE.CubeCamera(0.5, 7000, target);
  let side = 0, ready = false;

  // `hidden` is what must not appear in the mirror (the car itself, its smoke).
  function without(hidden, draw) {
    const was = hidden.map((object) => object.visible);
    hidden.forEach((object) => { object.visible = false; });
    draw();
    hidden.forEach((object, i) => { object.visible = was[i]; });
  }

  return {
    texture: target.texture,
    // Another map: mirror that one, starting with all six sides.
    setScene(next) { scene = next; side = 0; ready = false; },
    // Call after the main picture, so the shadows drawn for it are reused here.
    update(at, hidden) {
      without(hidden, () => {
        if (!ready) {
          probe.position.set(at.x, at.y + 0.9, at.z);
          probe.update(renderer, scene);
          ready = true;
          target.texture.needsPMREMUpdate = true;
          return;
        }
        // The viewpoint only moves between turns, so the six sides always fit together.
        if (side === 0) {
          probe.position.set(at.x, at.y + 0.9, at.z);
          probe.updateMatrixWorld();
        }
        const before = renderer.getRenderTarget();
        renderer.setRenderTarget(target, side);
        renderer.render(scene, probe.children[side]);
        renderer.setRenderTarget(before);
        side = (side + 1) % 6;
        if (side === 0) target.texture.needsPMREMUpdate = true;
      });
    },
  };
}
