// One race being run: the player's car, the rivals and any traffic on the same physics, stepped together,
// with the rules of the level watching.
import { SUPERCAR, createCar, stepCar, placeOnTrack, collideCars } from './physics.js';
import { createDriver, createCruiser } from './ai.js';
import { createRace } from './race.js';
import { mapById } from './maps.js';

const STEP = 1 / 120;
const LANE = 3.4;
const CRASH = 0.2;            // how hard a knock has to be to count against the car
const SLOW_CAR = { ...SUPERCAR, topSpeed: 40 };

// Stands a car `lateral` metres to the right of the middle of the road, `s` metres round it.
function stand(car, track, s, lateral) {
  placeOnTrack(car, track, s);
  const p = track.pointAt(s);
  car.x = p.x - p.tz * lateral;
  car.z = p.z + p.tx * lateral;
  return car;
}

export function createSession(level, track, player, lineS) {
  const race = createRace(level, track, lineS);
  const { hold } = mapById(level.map);
  const drivers = race.grid.map((_, i) => createDriver(i === 0 ? 0.5 : level.skill, level.id * 100 + i, hold));
  const cars = race.grid.map((g, i) => {
    const car = stand(i === 0 ? player : createCar(drivers[i].spec), track, g.s, g.lateral);
    car.nitro = 1;
    return car;
  });

  // Traffic starts spread round the loop, well clear of the grid. A lane has one speed, so it never runs into itself.
  const cruisers = Array.from({ length: level.traffic ?? 0 }, (_, i) => createCruiser(i % 2 ? -LANE : LANE, i % 2 ? 27 : 22));
  const traffic = cruisers.map((c, i) => Object.assign(stand(createCar(SLOW_CAR), track, lineS + 260 + (i * (track.length - 420)) / cruisers.length, c.lane), { traffic: true }));

  const surface = (x, z) => Object.assign(track.nearest(x, z), { hold });
  const where = () => cars.map((c) => track.nearest(c.x, c.z).s);
  const out = new Set();
  const crashes = { left: level.hits ?? null };
  let finished = false, shaken = 0;

  // Sets back on its way a car that has spun, stuck, or is scraping along a rail facing the wrong way.
  // With `unseen`, only where the player cannot see it happen.
  const strayed = new Map();     // car -> seconds it has been like that
  function straighten(car, dt, patience, lane, unseen) {
    const here = track.nearest(car.x, car.z);
    const astray = car.speed < 3 || Math.sin(car.heading) * here.tx + Math.cos(car.heading) * here.tz < 0.2;
    const since = astray ? (strayed.get(car) ?? 0) + dt : 0;
    strayed.set(car, since);
    if (since <= patience || (unseen && Math.hypot(car.x - player.x, car.z - player.z) <= 90)) return;
    stand(car, track, here.s, lane ?? Math.max(-4, Math.min(4, here.lateral)));
    strayed.set(car, 0);
  }
  function tidy(dt) {
    traffic.forEach((car, i) => straighten(car, dt, 2, cruisers[i].lane, true));
    cars.forEach((car, i) => { if (i && !race.out(i)) straighten(car, dt, 3, null, true); });
    // Behind the results the player's car must be seen to drive properly.
    if (race.result) straighten(player, dt, 1, null, false);
  }

  return {
    race,
    cars,
    traffic,
    crashes,
    // Moves the race on by one frame and returns what happened in it: 'go', 'crash', 'knockout' and 'finish'.
    step(controls, frame) {
      const dt = Math.min(frame, 0.1), events = [];
      if (race.phase === 'countdown') {
        race.update(where(), dt);
        if (race.phase === 'racing') events.push({ type: 'go' });
        return events;
      }

      const running = cars.filter((_, i) => !race.out(i));
      const road = [...running, ...traffic];
      const inputs = cars.map((car, i) => {
        // A rival that is out is left alone; the player's car is on screen, so it must keep moving.
        if (race.out(i) && i > 0) return null;
        // Once the player's race is over the car looks after itself.
        if (i === 0 && !race.result) return level.noNitro ? { ...controls, nitro: false } : controls;
        const gap = i === 0 ? 0 : race.progress(i) - race.progress(0);
        const wheel = drivers[i].drive(car, track, road.filter((other) => other !== car), gap, dt);
        // No flames behind the results, nor on a level that allows none.
        if (i === 0 || level.noNitro) wheel.nitro = false;
        return wheel;
      });
      const cruise = traffic.map((car, i) => cruisers[i].drive(car, track));
      for (let left = dt; left > 1e-6; left -= STEP) {
        const h = Math.min(left, STEP);
        cars.forEach((car, i) => { if (inputs[i]) stepCar(car, inputs[i], h, surface); });
        traffic.forEach((car, i) => stepCar(car, cruise[i], h, surface));
        collideCars(road);
      }
      tidy(dt);
      race.update(where(), dt);

      // One knock is one crash, however long the cars stay against each other.
      shaken = Math.max(0, shaken - dt);
      if (crashes.left != null && !race.result && !shaken && player.blame > CRASH) {
        shaken = 1.2;
        if (crashes.left === 0) race.fail('wrecked');
        else events.push({ type: 'crash', left: --crashes.left });
      }

      cars.forEach((_, i) => {
        if (!race.out(i) || out.has(i)) return;
        out.add(i);
        events.push({ type: 'knockout', index: i });
      });
      if (race.result && !finished) {
        finished = true;
        events.push({ type: 'finish' });
      }
      return events;
    },
  };
}
