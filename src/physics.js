// Arcade driving physics, free of three.js. Heading h points along (sin h, cos h); right is (-cos h, sin h).
import { ROAD_HALF, LIMIT, RAIL } from './track.js';

export const SUPERCAR = { topSpeed: 83, accel: 11, grip: 9, nitroSeconds: 4 };
const HALF_LENGTH = 2.42, HALF_WIDTH = 1.18;   // of the body, for keeping all of it inside the guard rail

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const turnTowards = (from, to, k) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;

export function createCar(spec) {
  return {
    spec, x: 0, y: 0, z: 0, heading: 0, vx: 0, vz: 0, speed: 0, forward: 0, slip: 0, steer: 0,
    drifting: false, boosting: false, braking: false, offroad: false, nitro: 1, hit: 0,
    blame: 0,          // like `hit`, but only for crashes this car caused
    shoved: 0,         // seconds for which what this car hits is another car's doing
    traffic: false,    // an ordinary car on the road, not one in the race
  };
}

function substep(car, input, h, surface) {
  const { spec } = car;
  car.steer += clamp(input.steer - car.steer, -7 * h, 7 * h);
  const handbrake = input.handbrake && Math.hypot(car.vx, car.vz) > 6;

  const before = car.vx * Math.sin(car.heading) + car.vz * Math.cos(car.heading);
  const pace = Math.abs(before);
  const yaw = Math.min(pace / 9, 1) * (2.3 / (1 + pace / 42)) * (handbrake ? 1.45 : 1);
  car.heading -= car.steer * yaw * Math.sign(before) * h;

  const fx = Math.sin(car.heading), fz = Math.cos(car.heading), rx = -fz, rz = fx;
  let vf = car.vx * fx + car.vz * fz;
  let vl = car.vx * rx + car.vz * rz;
  const here = surface(car.x, car.z);
  car.offroad = Math.abs(here.lateral) > ROAD_HALF;
  const hold = here.hold ?? 1;                     // less than 1 on a wet or snowy road

  const top = spec.topSpeed;
  car.boosting = input.nitro && input.throttle > 0 && car.nitro > 0 && vf > -0.5;
  if (car.boosting) car.nitro = Math.max(0, car.nitro - h / spec.nitroSeconds);
  const cap = car.boosting ? top * 1.2 : top;
  const power = car.boosting ? spec.accel * 1.6 : spec.accel;

  if (input.throttle > 0 && vf < -0.5) vf = Math.min(0, vf + 22 * input.throttle * h);   // gas first stops a backwards roll
  else if (input.throttle > 0 && vf < cap) vf += power * input.throttle * (1 - (vf / cap) ** 2) * h;
  if (vf > cap) vf = Math.max(cap, vf - 8 * h);          // easing off after nitro
  car.braking = input.brake > 0 && vf > 0.5;
  if (car.braking) vf = Math.max(0, vf - 22 * hold * input.brake * h);
  else if (input.brake > 0) vf = Math.max(-8, vf - 7 * input.brake * h);   // reverse
  else if (!input.throttle) vf -= Math.sign(vf) * Math.min(Math.abs(vf), (1.5 + 0.0008 * vf * vf) * h);
  if (handbrake) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 5 * h);
  if (car.offroad && vf > top * 0.45) vf -= 14 * h;

  let grip = handbrake ? 1.4 : car.drifting ? 3.4 : spec.grip;
  if (car.offroad) grip = Math.min(grip, 4);
  if (Math.abs(car.slip) > 0.65) grip = Math.max(grip, 7);    // never let a drift turn into a spin
  grip *= hold * hold;
  const kept = vl * Math.exp(-grip * h);
  // Grip turns half of the sideways speed it removes into forward speed, but never past the cap.
  if (!car.braking) vf = Math.sign(vf) * Math.min(Math.abs(vf) + (Math.abs(vl) - Math.abs(kept)) * 0.5, Math.max(Math.abs(vf), vf >= 0 ? cap : 8));
  vl = kept;

  car.vx = fx * vf + rx * vl;
  car.vz = fz * vf + rz * vl;
  car.x += car.vx * h;
  car.z += car.vz * h;

  const g = surface(car.x, car.z);
  car.hit *= Math.exp(-4 * h);
  car.blame *= Math.exp(-4 * h);
  car.shoved = Math.max(0, car.shoved - h);
  // A car across the road needs more room than one along it.
  const across = Math.min(1, Math.abs(fx * g.rx + fz * g.rz));
  const room = Math.min(LIMIT, RAIL - across * HALF_LENGTH - Math.sqrt(1 - across * across) * HALF_WIDTH);
  if (Math.abs(g.lateral) > room) {
    const side = Math.sign(g.lateral), excess = Math.abs(g.lateral) - room;
    car.x -= g.rx * side * excess;
    car.z -= g.rz * side * excess;
    const out = (car.vx * g.rx + car.vz * g.rz) * side;
    if (out > 0) {
      car.vx -= g.rx * side * out * 1.15;
      car.vz -= g.rz * side * out * 1.15;
      const keep = 1 - Math.min(0.15, out * 0.008);   // lose speed by how hard it hit, not per physics step
      car.vx *= keep; car.vz *= keep;
      car.hit = Math.max(car.hit, Math.min(1, out / 15));
      // Scraping is part of driving: it takes a real blow (about 6 m/s into the rail) to count as a crash.
      if (!car.shoved) car.blame = Math.max(car.blame, Math.min(1, out / 30));
    }
    // Swing the nose along the barrier so the car slides on instead of sticking.
    let along = Math.atan2(g.rz, -g.rx);
    if (Math.sin(along) * fx + Math.cos(along) * fz < 0) along += Math.PI;
    car.heading = turnTowards(car.heading, along, Math.min(1, 2.5 * h));
  }
  car.y = g.y;

  car.forward = vf;
  car.speed = Math.hypot(car.vx, car.vz);
  car.slip = Math.atan2(vl, Math.max(Math.abs(vf), 1));
  car.drifting = car.speed > 12 && Math.abs(car.slip) > (car.drifting ? 0.1 : 0.18);
  if (car.drifting) car.nitro = Math.min(1, car.nitro + 0.2 * h);
  else if (!input.nitro) car.nitro = Math.min(1, car.nitro + 0.02 * h);
}

export function stepCar(car, input, dt, surface) {
  let left = Math.min(dt, 0.1);       // a long frame (hidden tab) must not throw the car down the road
  while (left > 1e-6) {
    const h = Math.min(left, 1 / 120);
    substep(car, input, h, surface);
    left -= h;
  }
  return car;
}

const GEARS = [0, 16, 29, 43, 57, 70];

export function gearAndRpm(speed) {
  const v = Math.abs(speed);
  let g = GEARS.length - 1;
  while (v < GEARS[g]) g--;
  const lo = GEARS[g], hi = GEARS[g + 1] ?? 100;
  const u = clamp((v - lo) / (hi - lo), 0, 1);
  return { gear: speed < -0.5 ? 'R' : g + 1, rpm: g === 0 ? 0.15 + 0.85 * u : 0.45 + 0.55 * u };
}

export function placeOnTrack(car, track, s) {
  const p = track.pointAt(s);
  Object.assign(car, {
    x: p.x, y: p.y, z: p.z, heading: Math.atan2(p.tx, p.tz), vx: 0, vz: 0, speed: 0, forward: 0,
    slip: 0, steer: 0, drifting: false, boosting: false, braking: false, offroad: false, hit: 0, blame: 0, shoved: 0,
  });
  return car;
}

// Each car's body is two round ends, so cars can sit door to door but never inside one another.
const END = HALF_LENGTH - HALF_WIDTH;          // from the middle of the car to the middle of an end
const SHOVE = 2;                               // metres a second of closing speed that knocks a car off its line

// Pushes overlapping cars apart, shares out the push, and lets the one behind shove the one in front.
export function collideCars(cars) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j];
      if (Math.abs(a.x - b.x) > 6 || Math.abs(a.z - b.z) > 6) continue;
      let deep = 0, nx = 0, nz = 0;
      for (const p of [-END, END]) {
        for (const q of [-END, END]) {
          const dx = b.x + Math.sin(b.heading) * q - a.x - Math.sin(a.heading) * p;
          const dz = b.z + Math.cos(b.heading) * q - a.z - Math.cos(a.heading) * p;
          const d = Math.hypot(dx, dz), over = 2 * HALF_WIDTH - d;
          if (over <= deep) continue;
          deep = over;
          // Ends exactly on top of each other: part them sideways.
          nx = d > 1e-6 ? dx / d : -Math.cos(a.heading);
          nz = d > 1e-6 ? dz / d : Math.sin(a.heading);
        }
      }
      if (!deep) continue;
      a.x -= (nx * deep) / 2; a.z -= (nz * deep) / 2;
      b.x += (nx * deep) / 2; b.z += (nz * deep) / 2;
      const closing = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
      if (closing <= 0) continue;
      const push = closing * 0.625;            // each keeps a little bounce
      // Whoever was moving into the other harder is to blame.
      const into = a.vx * nx + a.vz * nz, back = -(b.vx * nx + b.vz * nz);
      const rammer = into > back ? a : b, rammed = rammer === a ? b : a;
      // Racers rubbing against each other is part of racing, so between them it takes twice the knock.
      if (!rammer.shoved) rammer.blame = Math.max(rammer.blame, Math.min(1, closing / (a.traffic || b.traffic ? 20 : 40)));
      // Where the car that was hit ends up is not its driver's doing.
      if (closing > SHOVE) rammed.shoved = 2;
      a.vx -= nx * push; a.vz -= nz * push;
      b.vx += nx * push; b.vz += nz * push;
      for (const car of [a, b]) {
        car.speed = Math.hypot(car.vx, car.vz);
        car.hit = Math.max(car.hit, Math.min(1, closing / 20));
      }
    }
  }
}
