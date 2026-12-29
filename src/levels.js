// The 50 races of the career: five chapters of ten, each harder than the last, taking the three maps in turn.
// On top of the racing itself nearly every level lays down a rule or two:
//   traffic  slow cars on the road to get past      hits     how many crashes are forgiven
//   noNitro  nobody gets nitro                      limit    seconds to finish in
import { mapById } from './maps.js';

export const CHAPTERS = ['Rookie', 'Street', 'Pro', 'Elite', 'Legend'];

const MAP_TURN = ['coast', 'rain', 'snow'];
// The same ten kinds of level in every chapter, each chapter meaner than the one before.
const PLAN = [
  { type: 'race', traffic: true },
  { type: 'race', limit: true },
  { type: 'knockout' },
  { type: 'race', hits: true },
  { type: 'race', noNitro: true },
  { type: 'race', traffic: true, hits: true },
  { type: 'knockout', traffic: true },
  { type: 'race', limit: true, traffic: true },
  { type: 'race', noNitro: true, traffic: true, hits: true },
  { type: 'duel' },
];
const LAPS = [
  [1, 1, 2, 1, 1, 2, 2, 1, 1, 2],
  [2, 2, 2, 2, 1, 2, 2, 2, 2, 2],
  [2, 2, 2, 2, 2, 2, 2, 2, 2, 2],
  [2, 2, 3, 2, 2, 2, 2, 2, 2, 3],
  [3, 2, 3, 2, 2, 3, 3, 2, 3, 3],
];
const NEED = [3, 2, 2, 1, 1];                        // the worst place that still passes
const TRAFFIC = [5, 7, 8, 9, 10];
const HITS = [5, 4, 4, 3, 3];
const SPARE = [1.3, 1.24, 1.18, 1.14, 1.11];         // time limit, as a multiple of a very good driver's time
const START = 3.5;                                   // seconds a standing start costs

export const LEVELS = Array.from({ length: 50 }, (_, i) => {
  const chapter = Math.floor(i / 10), at = i % 10, plan = PLAN[at], type = plan.type;
  const map = MAP_TURN[i % 3], laps = LAPS[chapter][at];
  // Rises steadily; the boss at the end of a chapter is a step up, the level after it a breather.
  // It stops short of the very best driver (1), so the last races can still be won from the back of the grid.
  const skill = Math.min(0.92, 0.45 + (0.43 * i) / 49 + (at === 9 ? 0.04 : at === 0 && i ? -0.03 : 0));
  // Bosses bring the chapter's rules with them.
  const boss = type === 'duel';
  const traffic = plan.traffic || (boss && chapter >= 1) ? TRAFFIC[chapter] : 0;
  return {
    id: i + 1, chapter, type, map, laps, skill,
    rivals: boss ? 1 : 5,
    need: boss ? 1 : NEED[chapter],
    every: type === 'knockout' ? 0.5 : 1,
    traffic,
    hits: plan.hits || (boss && chapter >= 2) ? HITS[chapter] : null,
    noNitro: Boolean(plan.noNitro),
    limit: plan.limit ? Math.round((mapById(map).par * laps + START) * (SPARE[chapter] + (traffic ? 0.03 : 0))) : null,
  };
});

// `margin` is how many seconds ahead of the next car the winner finished.
export function starsFor(level, place, margin = 0) {
  if (place > level.need) return 0;
  if (level.need === 1) return margin >= 3 ? 3 : margin >= 1 ? 2 : 1;
  return 4 - place;
}
