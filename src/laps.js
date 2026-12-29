// Lap counting from the car's distance along the loop.
export function createLapTimer(length, lineS) {
  const wrap = (d) => d - Math.round(d / length) * length;
  let prev = 0, travel = 0, back = 0, done = 0;
  const timer = {
    lap: 1, lapTime: null, last: null, best: null, wrongWay: false,
    start(s) {
      prev = s;
      travel = wrap(s - lineS);        // negative while still behind the line
      back = done = 0;
      Object.assign(timer, { lap: 1, lapTime: null, last: null, wrongWay: false });
    },
    // The car has been put back facing forward.
    turnedRound() {
      back = 0;
      timer.wrongWay = false;
    },
    update(s, dt) {
      const d = wrap(s - prev);
      prev = s;
      travel += d;
      back = d < 0 ? Math.min(40, back - d) : Math.max(0, back - d * 2);
      timer.wrongWay = back > 20;
      if (timer.lapTime == null) {
        if (travel >= 0) timer.lapTime = 0;
        return;
      }
      timer.lapTime += dt;
      if (travel >= (done + 1) * length) {
        done++;
        timer.last = timer.lapTime;
        timer.best = timer.best == null ? timer.last : Math.min(timer.best, timer.last);
        timer.lapTime = 0;
        timer.lap = done + 1;
      }
    },
  };
  return timer;
}
