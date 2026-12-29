// Lowers the picture settings step by step when the machine cannot keep up. It never climbs back, so it cannot flicker.
// `scale` multiplies the screen's own pixel ratio (capped at 1.5), so every step helps on every screen. `mirror` is the size of
// the road and water reflection against the screen (0: none); `mist` is the volumetric mist, its light shafts and lens glare.
export const LEVELS = [
  { scale: 1, bloom: true, shadows: true, mirror: 0.5, mist: true },
  { scale: 0.85, bloom: true, shadows: true, mirror: 0.35, mist: true },
  { scale: 0.72, bloom: true, shadows: true, mirror: 0, mist: true },
  { scale: 0.66, bloom: false, shadows: true, mirror: 0, mist: false },
  { scale: 0.55, bloom: false, shadows: false, mirror: 0, mist: false },
];

export function createQuality(start = 0) {
  let level = start, total = 0, count = 0;
  return {
    get level() { return level; },
    get settings() { return LEVELS[level]; },
    // Returns true when the level has just changed.
    sample(ms) {
      if (ms > 250) return false;          // a stall (hidden tab, loading), not a slow machine
      total += ms;
      count++;
      if (total < 2000) return false;
      const average = total / count;
      total = count = 0;
      if (average <= 22 || level === LEVELS.length - 1) return false;
      level++;
      return true;
    },
  };
}
