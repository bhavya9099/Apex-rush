// Chase camera: follows the car's direction with a little lag, widens with speed, shakes on nitro and bumps.
const VIEWS = [
  { back: 6.4, up: 2.25, look: 5, lookUp: 0.85 },   // chase
  { back: 4.9, up: 1.6, look: 7, lookUp: 0.8 },     // close
  { back: -1.5, up: 1.06, look: 14, lookUp: 0.7 },   // bonnet, just ahead of the windscreen
];

export function createChaseCamera(camera) {
  let view = 0, yaw = 0, pull = 0, boost = 0, time = 0;
  const towards = (from, to, k) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;
  return {
    get boost() { return boost; },
    get view() { return view; },
    next() { view = (view + 1) % VIEWS.length; return view; },
    snap(car) { yaw = car.heading; pull = 0; boost = 0; },
    update(car, dt, floorAt) {
      time += dt;
      const v = VIEWS[view];
      const pace = Math.min(1, car.speed / car.spec.topSpeed);
      boost += ((car.boosting ? 1 : 0) - boost) * Math.min(1, dt * 5);
      // Look a little toward where the car is going, so a drift shows its angle.
      const lead = car.forward >= -1 ? car.slip * 0.55 : 0;
      yaw = view === 2 ? car.heading : towards(yaw, car.heading - lead, 1 - Math.exp(-dt * 6.5));
      pull += ((car.braking ? -0.45 : boost * 0.9) - pull) * Math.min(1, dt * 3);
      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      const back = v.back + (view === 2 ? 0 : pull + pace * 0.5);
      const shake = (boost * 0.022 + car.hit * 0.16 + (car.offroad ? pace * 0.09 : 0) + pace * pace * 0.006) * (view === 2 ? 0.6 : 1);
      const x = car.x - fx * back + Math.sin(time * 47) * shake;
      const z = car.z - fz * back + Math.cos(time * 39) * shake;
      let y = car.y + v.up + Math.sin(time * 53) * shake;
      if (floorAt) y = Math.max(y, floorAt(x, z) + 0.6);
      camera.position.set(x, y, z);
      camera.lookAt(car.x + fx * v.look, car.y + v.lookUp, car.z + fz * v.look);
      const fov = (view === 2 ? 66 : 57) + pace * 14 + boost * 8;
      // Narrow screens need a wider view to keep the road visible.
      camera.fov = camera.aspect < 1 ? Math.min(100, fov * (1 + (1 - camera.aspect) * 0.55)) : fov;
      camera.updateProjectionMatrix();
    },
    // The opening of a race: from high ahead of the car round its side and down behind it. Call after update();
    // `progress` runs from 0 to 1, where it is the chase view itself.
    intro(car, progress) {
      if (progress >= 1) return;
      const t = Math.max(0, progress), ease = t * t * (3 - 2 * t), left = 1 - ease;
      const dx = camera.position.x - car.x, dz = camera.position.z - car.z;
      const radius = Math.hypot(dx, dz) + left * 2.4;
      const angle = Math.atan2(dx, dz) + left * 2.5;                  // half a turn less a little, seen from above
      camera.position.set(car.x + Math.sin(angle) * radius, camera.position.y + left * 2.6, car.z + Math.cos(angle) * radius);
      const v = VIEWS[view], look = v.look * ease;
      camera.lookAt(car.x + Math.sin(car.heading) * look, car.y + v.lookUp * ease + 0.6 * left, car.z + Math.cos(car.heading) * look);
    },
  };
}
