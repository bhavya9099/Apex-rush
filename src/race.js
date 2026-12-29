// The rules of one race: the grid, the count of three, who is where, who is out and who has won.
// Entrant 0 is the player; the rest are rivals. All it needs each step is how far round the road each car is.
import { starsFor } from './levels.js';

export function createRace(level, track, lineS) {
  const length = track.length, goal = level.laps * length, count = level.rivals + 1;
  const stretch = (level.every ?? 1) * length;         // after the first lap a knockout car goes each time this much is run
  const cut = () => length + knocked * stretch;
  const running = () => entrants.filter((e) => !e.out).length;
  const round = (d) => d - Math.round(d / length) * length;

  // Two abreast behind the line; the player starts from the back.
  const slot = (k) => {
    const row = Math.floor(k / 2), side = k % 2;
    return { s: (lineS - 5 - row * 8 - side * 3 + length) % length, lateral: side ? 3.2 : -3.2 };
  };
  const grid = Array.from({ length: count }, (_, i) => slot(i === 0 ? count - 1 : i - 1));
  const entrants = grid.map((g) => ({ s: g.s, progress: round(g.s - lineS), finished: null, out: 0 }));

  let phase = 'countdown', wait = 3, time = 0, knocked = 0, result = null;

  // Finishers by the clock, then those still running by distance, then those knocked out (latest first).
  const ahead = (a, b) => {
    const x = entrants[a], y = entrants[b];
    if (x.finished != null || y.finished != null) return (x.finished ?? Infinity) - (y.finished ?? Infinity);
    if (x.out || y.out) return !x.out ? -1 : !y.out ? 1 : y.out - x.out;
    return y.progress - x.progress;
  };
  const order = () => entrants.map((_, i) => i).sort(ahead);
  const place = (i) => order().indexOf(i) + 1;

  // `failed` names the rule that was broken ('time', 'wrecked'), if one was.
  function finish(failed = null) {
    const me = entrants[0], at = place(0);
    let margin = 0;
    if (level.need === 1 && at === 1 && !failed) {
      // How much longer the next car would have needed at the pace it has held.
      const next = entrants[order()[1]];
      margin = next.finished != null ? next.finished - me.finished : (goal - next.progress) / Math.max(10, next.progress / time);
    }
    const stars = me.out || failed ? 0 : starsFor(level, at, margin);
    result = { place: at, time: me.finished, stars, passed: stars > 0, knockedOut: me.out > 0, failed };
    phase = 'done';
  }

  return {
    grid,
    level,
    get phase() { return phase; },
    // 3, 2, 1 while waiting to go, then 0.
    get count() { return Math.ceil(Math.max(0, wait)); },
    get time() { return time; },
    get result() { return result; },
    order,
    place,
    running,
    // Metres the player still has to cover to be past the next cut (0 once past it); null when no more cars will go.
    toCut: () => (level.type === 'knockout' && cut() < goal - 1 && running() >= 3 ? Math.max(0, cut() - entrants[0].progress) : null),
    // Ends the race against the player for breaking a rule of the level.
    fail(reason) { if (!result) finish(reason); },
    out: (i) => entrants[i].out > 0,
    finished: (i) => entrants[i].finished != null,
    progress: (i) => entrants[i].progress,
    lap: (i) => Math.min(level.laps, Math.floor(Math.max(0, entrants[i].progress) / length) + 1),

    update(where, dt) {
      if (phase === 'countdown') {
        wait -= dt;
        if (wait <= 1e-6) { wait = 0; phase = 'racing'; }
        return;
      }
      time += dt;
      entrants.forEach((e, i) => {
        const d = round(where[i] - e.s);
        e.s = where[i];
        if (e.out || e.finished != null) return;
        e.progress += d;
        // When the line was crossed, part way through this step.
        if (e.progress >= goal) e.finished = time - (d > 0 ? ((e.progress - goal) / d) * dt : 0);
      });

      // Knockout: once all but one have run a stretch, the one left is out.
      while (level.type === 'knockout' && cut() < goal - 1) {
        const still = entrants.filter((e) => !e.out);
        const behind = still.filter((e) => e.progress < cut());
        if (still.length < 3 || behind.length > 1) break;
        const last = behind[0] ?? still.reduce((a, b) => (b.progress < a.progress ? b : a));
        last.out = ++knocked;
      }

      if (result) return;
      // Over the limit: on the clock when the line was crossed, or still out on the road when it ran out.
      if (level.limit != null && (entrants[0].finished ?? time) > level.limit) finish('time');
      else if (entrants[0].finished != null || entrants[0].out) finish();
    },
  };
}
