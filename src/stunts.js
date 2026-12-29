// Points for driving with style: long drifts, close passes, places gained and very high speed. Stunts that follow
// close on one another multiply, and the good ones put some nitro back.
const COMBO_S = 4, COMBO_MAX = 5;
const LAND_S = 0.35;                 // how long the car must run straight before a drift is paid
const DRIFT_MIN = 100;

export function createStunts() {
  let score = 0, combo = 0, comboLeft = 0, drift = 0, straight = 0, best = null, fast = false;
  let seen = new WeakMap();          // other car -> how far ahead of the player it was last step
  const stats = { drifts: 0, near: 0, overtakes: 0, top: 0 };

  function award(kind, base, nitro = 0) {
    combo = comboLeft > 0 ? Math.min(COMBO_MAX, combo + 1) : 1;
    comboLeft = COMBO_S;
    const points = base * combo;
    score += points;
    return { kind, points, combo, nitro };
  }

  return {
    stats,
    get score() { return score; },
    // What the drift being held is worth so far; 0 until it is worth paying for, so nothing shown is ever taken back.
    get drift() { return drift >= DRIFT_MIN ? Math.round(drift / 10) * 10 : 0; },
    // The car was picked up and put back: nothing that was under way counts.
    interrupt() {
      drift = 0;
      combo = comboLeft = 0;
      seen = new WeakMap();
    },
    // One step of driving. `others` are the cars on the road, `place` the race position. Returns what was earned.
    update({ car, others = [], place, dt }) {
      const earned = [];
      const crashed = car.hit > 0.3;
      if (crashed) drift = comboLeft = 0;

      if (!crashed && car.drifting && car.speed > 15 && !car.offroad) {
        drift += car.speed * Math.min(Math.abs(car.slip), 0.7) * dt * 8;
        straight = 0;
      } else if (drift && (straight += dt) >= LAND_S) {
        if (drift >= DRIFT_MIN) {
          stats.drifts++;
          earned.push(award('drift', Math.round(drift / 10) * 10));
        }
        drift = 0;
      }
      if (!drift) comboLeft = Math.max(0, comboLeft - dt);

      const fx = Math.sin(car.heading), fz = Math.cos(car.heading);
      for (const other of others) {
        const dx = other.x - car.x, dz = other.z - car.z;
        const ahead = dx * fx + dz * fz, side = Math.abs(dz * fx - dx * fz);
        const was = seen.get(other);
        seen.set(other, ahead);
        // It was just in front and is now just behind; a bigger step than that means one of the two was moved.
        if (!(was > 0 && ahead <= 0 && was - ahead < 4)) continue;
        const closing = car.forward - (other.vx * fx + other.vz * fz);
        if (side < 2.2 || side > 4.3 || closing < 6 || car.speed < 22 || car.hit > 0.1) continue;
        stats.near++;
        earned.push(award('near', 150, 0.15));
      }

      if (place != null) {
        if (best != null && place < best) {
          stats.overtakes += best - place;
          earned.push(award('overtake', 250 * (best - place), 0.12));
        }
        best = best == null ? place : Math.min(best, place);
      }

      const kmh = Math.round(car.speed * 3.6);
      stats.top = Math.max(stats.top, kmh);
      if (!fast && kmh >= 300) {
        fast = true;
        earned.push(award('speed', 200));
      }
      return earned;
    },
  };
}
