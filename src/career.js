// Which levels are open and how well each has been done, kept in the browser between visits.
import { LEVELS } from './levels.js';

// The levels were made harder and moved to other roads, so what was done on the old ones is left under its old
// name ('apex-rush-career'): neither deleted nor counted.
const KEY = 'apex-rush-career-2';

// `storage` is anything with getItem and setItem. A missing, full or blocked one only means nothing is remembered.
export function createCareer(storage) {
  const done = new Map();          // level id -> { stars, best }
  try {
    for (const [key, r] of Object.entries(JSON.parse(storage.getItem(KEY))?.levels ?? {})) {
      const id = Number(key);
      if (!Number.isInteger(id) || id < 1 || id > LEVELS.length) continue;
      if (!Number.isInteger(r?.stars) || r.stars < 1 || r.stars > 3) continue;
      done.set(id, { stars: r.stars, best: Number.isFinite(r.best) && r.best > 0 ? r.best : null });
    }
  } catch { /* nothing saved, or it cannot be read */ }

  return {
    get unlocked() { return Math.min(LEVELS.length, Math.max(0, ...done.keys()) + 1); },
    get total() { return [...done.values()].reduce((sum, r) => sum + r.stars, 0); },
    stars: (id) => done.get(id)?.stars ?? 0,
    best: (id) => done.get(id)?.best ?? null,
    // Only a passed run (one or more stars) is remembered.
    record(id, { stars, time }) {
      if (!(stars > 0)) return;
      const before = done.get(id);
      const best = before?.best != null ? Math.min(before.best, time) : time;
      done.set(id, { stars: Math.max(stars, before?.stars ?? 0), best });
      try {
        storage.setItem(KEY, JSON.stringify({ levels: Object.fromEntries(done) }));
      } catch { /* kept for this visit only */ }
    },
  };
}
