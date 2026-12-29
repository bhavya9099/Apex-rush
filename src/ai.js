// A rival driver. It steers and works the pedals of the same physics car the player has, so it can be beaten
// (and can beat you) only by driving better.
import { SUPERCAR } from './physics.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// A driver going about its business: holds its lane at one steady speed.
export function createCruiser(lane, speed) {
  return {
    lane, speed,
    drive(car, track) {
      const here = track.nearest(car.x, car.z), aim = track.pointAt(here.s + 9 + car.speed * 0.5);
      let off = Math.atan2(aim.x - aim.tz * lane - car.x, aim.z + aim.tx * lane - car.z) - car.heading;
      off = Math.atan2(Math.sin(off), Math.cos(off));
      return { throttle: car.speed < speed ? 1 : 0, brake: car.speed > speed + 3 ? 1 : 0, steer: clamp(-off * 4, -1, 1), handbrake: false, nitro: false };
    },
  };
}

// `hold` is the grip of the road it is on: less means gentler bends and earlier braking.
export function createDriver(skill, seed = 1, hold = 1) {
  let s = ((seed * 7919 + 13) % 2147483646) + 1;
  const random = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const lane = (random() * 2 - 1) * 2.8;                       // where it likes to run on the straights
  const top = SUPERCAR.topSpeed * (0.76 + 0.23 * skill);
  const accel = SUPERCAR.accel * (0.8 + 0.2 * skill);
  const spec = { ...SUPERCAR, topSpeed: top, accel };
  const daring = (1.3 + 0.8 * skill) * hold ** 1.6;            // how much of the steering it dares use in bends
  const braking = (9 + 6 * skill) * hold ** 2;                 // how late it brakes
  let line = lane, slow = 0, backing = 0;

  return {
    spec, lane,
    // `gap` is how many metres of race this car is ahead of the player (behind when negative).
    drive(car, track, others, gap, dt = 1 / 60) {
      const here = track.nearest(car.x, car.z);
      const help = 1 - clamp(gap / 2500, -0.06, 0.06);         // a little catch-up keeps races close
      spec.topSpeed = Math.min(top * help, SUPERCAR.topSpeed);   // never a faster car than the player's
      spec.accel = Math.min(accel * help, SUPERCAR.accel);

      // The fastest it may go now and still make every bend it can see.
      let limit = Infinity;
      for (let d = 0; d < 240; d += 8) {
        const bend = Math.abs(track.pointAt(here.s + d).curv);
        if (bend < 0.001) continue;
        const corner = (Math.sqrt(1 + (4 * daring) / (bend * 42)) - 1) * 21;
        limit = Math.min(limit, Math.sqrt(corner * corner + 2 * braking * d));
      }

      // Its own lane on the straights, the inside in the bends.
      const coming = track.pointAt(here.s + 30).curv;
      const tight = clamp(Math.abs(coming) * 140, 0, 1);
      let want = lane * (1 - tight) + Math.sign(coming) * 3.8 * tight;

      // Round anything slower in the way.
      for (const other of others) {
        const o = track.nearest(other.x, other.z);
        let d = o.s - here.s;
        d -= Math.round(d / track.length) * track.length;
        if (d < -4 || d > 14 + car.speed * 0.7) continue;
        if (Math.abs(o.lateral - want) > 3.2 && Math.abs(o.lateral - here.lateral) > 3.2) continue;
        const room = other.traffic ? 4.6 : 3.8;          // traffic is not going to move over
        const left = o.lateral - room, right = o.lateral + room;
        if (right > 5.6) want = left;
        else if (left < -5.6) want = right;
        else want = Math.abs(right - here.lateral) < Math.abs(left - here.lateral) ? right : left;
        // Not clear yet and very close: match its pace rather than ram it.
        if (d > 0 && d < 11 && Math.abs(o.lateral - here.lateral) < 2.5) limit = Math.min(limit, other.speed + d * 0.9);
      }
      line += clamp(clamp(want, -5.6, 5.6) - line, -9 * dt, 9 * dt);

      const aim = track.pointAt(here.s + 9 + car.speed * 0.42);
      let off = Math.atan2(aim.x - aim.tz * line - car.x, aim.z + aim.tx * line - car.z) - car.heading;
      off = Math.atan2(Math.sin(off), Math.cos(off));

      // Wedged: back out, turning the other way, then try again.
      slow = car.speed < 3 ? slow + dt : 0;
      if (slow > 1.5) { backing = 1.2; slow = 0; }
      if (backing > 0) {
        backing -= dt;
        return { throttle: 0, brake: 1, steer: clamp(off * 4, -1, 1), handbrake: false, nitro: false };
      }

      return {
        throttle: car.speed <= limit ? 1 : 0,
        brake: car.speed > limit + 2 ? 1 : 0,
        steer: clamp(-off * 5, -1, 1),
        handbrake: false,
        nitro: skill > 0.25 && limit > spec.topSpeed * 1.05 && Math.abs(off) < 0.03 && car.nitro > (1 - skill) * 0.85,
      };
    },
  };
}
