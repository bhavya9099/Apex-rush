import * as THREE from 'three';
import { createTrack } from './track.js';
import { SUPERCAR, createCar, stepCar, gearAndRpm, placeOnTrack } from './physics.js';
import { createInput } from './input.js';
import { loadAssets } from './assets.js';
import { createCarModel } from './car-model.js';
import { createWorld } from './world.js';
import { createPost, createSmoke, createSkids, createFlames } from './effects.js';
import { createChaseCamera } from './camera.js';
import { createHud, clock, replay } from './hud.js';
import { createStunts } from './stunts.js';
import { showFigures, confetti } from './screens.js';
import thumbCoast from '../assets/thumb-coast.webp';
import thumbSnow from '../assets/thumb-snow.webp';
import thumbRain from '../assets/thumb-rain.webp';
import { createAudio } from './audio.js';
import { createLapTimer } from './laps.js';
import { createQuality } from './quality.js';
import { createReflections } from './reflections.js';
import { createMirror } from './mirror.js';
import { createSparks, strike } from './particles.js';
import { softenShadows } from './soften.js';
import { createSession } from './session.js';
import { createRivalModels } from './rivals.js';
import { createCareer } from './career.js';
import { LEVELS, CHAPTERS } from './levels.js';
import { MAPS, mapById } from './maps.js';
import { THEMES } from './themes.js';
import { createWeather } from './weather.js';

const LINE_S = 16, GRID_S = 8, RIDE = 0.06;
const PAINTS = [['Ruby', '#a8071c'], ['Sunburst', '#e08a00'], ['Lagoon', '#0a6bb8'], ['Lime', '#3f8f12'], ['Pearl', '#d9dde3'], ['Midnight', '#0b0d14'], ['Violet', '#4a158c']];
const IDLE = { throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false };
const $ = (id) => document.getElementById(id);
const touch = matchMedia('(pointer: coarse)').matches;
const TRAFFIC_PAINTS = ['#8b919c', '#565f6d', '#c4c1b6', '#3d4a61', '#6b5847', '#7d2f2f'];
const RIVALS = Math.max(...LEVELS.map((l) => l.rivals)), TRAFFIC = Math.max(...LEVELS.map((l) => l.traffic));
// On the coast each chapter is raced at its own time of day, done in the final colour pass so nothing has to be rebuilt.
const MOODS = [
  { exposure: 0.9, tint: [1, 1, 1], sat: 1 },                // Rookie: the afternoon of the free drive
  { exposure: 0.93, tint: [1.07, 0.99, 0.88], sat: 1.06 },   // Street: golden hour
  { exposure: 0.88, tint: [0.9, 0.98, 1.1], sat: 0.86 },     // Pro: a cool, clear morning
  { exposure: 0.8, tint: [1.12, 0.9, 0.85], sat: 1.08 },     // Elite: sunset
  { exposure: 0.66, tint: [0.8, 0.86, 1.2], sat: 0.9 },      // Legend: dusk
];
const KIND = { race: 'Race', knockout: 'Knockout', duel: 'Boss duel' };
const TAG = { race: 'RACE', knockout: 'KNOCKOUT', duel: 'BOSS' };
// The extra rules a level can lay down, as small marks on its button.
const MARKS = [['traffic', '\ud83d\ude99'], ['limit', '\u23f1'], ['hits', '\ud83d\udca5'], ['noNitro', '\ud83d\udeab']];
const marksOf = (level) => MARKS.filter(([rule]) => level[rule]).map(([, mark]) => mark).join('');
const THUMBS = { coast: thumbCoast, snow: thumbSnow, rain: thumbRain };
const CONDITIONS = { coast: 'Dry \u00b7 fast', snow: 'Snow \u00b7 slippery', rain: 'Rain \u00b7 wet' };
const PLACES = ['1ST', '2ND', '3RD', '4TH', '5TH', '6TH'];
const many = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const crashWord = (n) => `${n} CRASH${n === 1 ? '' : 'ES'}`;

// What has to be done, one rule to a line, for the panel during the race.
function goalText(level, crashesLeft, toCut) {
  const lines = [level.type === 'duel' ? 'BEAT THE BOSS' : level.need === 1 ? 'WIN THE RACE' : `FINISH TOP ${level.need}`];
  if (level.type === 'knockout') lines.unshift('DON\u2019T BE LAST');
  // How far to where the next car is thrown out, or that this one is already past it.
  if (toCut != null) lines.push(toCut ? `\u2702 CUT IN ${Math.ceil(toCut / 10) * 10} m` : '\u2714 SAFE THIS TIME');
  if (level.limit != null) lines.push(`\u23f1 BEAT ${clock(level.limit)}`);
  if (crashesLeft != null) lines.push(crashesLeft ? `\ud83d\udca5 ${crashWord(crashesLeft)} LEFT` : '\ud83d\udca5 NEXT CRASH ENDS IT');
  if (level.noNitro) lines.push('\ud83d\udeab NO NITRO');
  return lines.join('\n');
}

// The same rules spelt out before the start.
function ruleText(level) {
  const rules = [level.need === 1 ? 'Win to pass (by 1 s for \u2605\u2605, 3 s for \u2605\u2605\u2605)' : `Finish top ${level.need} to pass`];
  if (level.type === 'knockout') rules.push('last car is thrown out after lap 1, then every half lap');
  if (level.limit != null) rules.push(`\u23f1 beat ${clock(level.limit)}`);
  if (level.traffic) rules.push(`\ud83d\ude99 ${level.traffic} slow cars on the road`);
  if (level.hits != null) rules.push(`\ud83d\udca5 only ${level.hits} crash${level.hits === 1 ? '' : 'es'} forgiven`);
  if (level.noNitro) rules.push('\ud83d\udeab no nitro');
  return rules.join(' \u00b7 ');
}
const stars = (n) => '\u2605'.repeat(n) + '\u2606'.repeat(3 - n);
// Reaching for the store itself can throw where the page is not allowed to keep anything.
const storage = () => { try { return window.localStorage; } catch { return undefined; } };

function createRenderer() {
  try {
    return new THREE.WebGLRenderer({ canvas: $('view'), powerPreference: 'high-performance' });
  } catch {
    $('loading').hidden = true;
    $('nowebgl').hidden = false;
    return null;
  }
}

async function build(renderer) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.9;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;       // once a frame, not again for each reflection side
  if (!touch) softenShadows();                  // before anything is compiled

  const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.3, 7000);
  const assets = await loadAssets(renderer);
  const career = createCareer(storage());
  // The road and water reflection. Phones do without it.
  const planar = touch ? null : createMirror(renderer);

  // One world for each map, built the first time it is wanted.
  function makeView(id) {
    const map = mapById(id), theme = THEMES[id];
    const track = createTrack(map.points), scene = new THREE.Scene();
    const world = createWorld(scene, renderer, track, assets, { low: touch, theme, sky: id, mirror: planar });
    const weather = theme.weather && createWeather(scene, theme.weather, { low: touch });
    const surface = (x, z) => Object.assign(track.nearest(x, z), { hold: map.hold });
    return { id, map, theme, track, scene, world, weather, surface, timer: createLapTimer(track.length, LINE_S) };
  }
  let view = makeView('coast');
  const views = new Map([[view.id, view]]);
  let chosen = 'coast';          // the map shown on the start screen and used for a free drive

  // Everything that moves goes from one world to the next together.
  const actors = new THREE.Group();
  const model = createCarModel(assets.car, { paint: PAINTS[0][1] });
  model.group.rotation.order = 'YXZ';
  actors.add(model.group);
  // Copied before the player's car is given its live mirror, so the two never share paint.
  const copies = await createRivalModels(assets.car, model.shadow, RIVALS + TRAFFIC);
  const rivals = copies.slice(0, RIVALS), traffic = copies.slice(RIVALS);
  traffic.forEach((shape, i) => shape.setPaint(TRAFFIC_PAINTS[i % TRAFFIC_PAINTS.length]));
  for (const shape of copies) actors.add(shape.group);
  view.scene.add(actors);

  const car = createCar(SUPERCAR);
  const input = createInput(window);
  const chase = createChaseCamera(camera);
  const post = createPost(renderer, view.scene, camera, { low: touch });
  const smoke = createSmoke(actors, touch ? 600 : 1100);
  const skids = createSkids(actors);
  const flames = createFlames(actors, model.exhausts);
  const sparks = createSparks(actors);
  const hud = createHud(view.track);
  const audio = createAudio();
  const quality = createQuality(touch ? 1 : 0);
  // Live mirroring costs an extra small picture each frame, so phones and struggling machines do without.
  const mirror = touch ? null : createReflections(renderer, view.scene);
  let mirroring = false;

  // Draws the road or water mirror for this frame, before the picture that shows it.
  function reflect() {
    if (!planar?.scale) return;
    const at = model.group.position, where = view.world.mirrorPlane(at.x, at.z);
    view.world.mirrorSky(true);
    view.world.flatTrees(true);
    // Last frame's shadows will do; drawing them now would leave out whatever is hidden from the mirror.
    renderer.shadowMap.needsUpdate = !view.world.sun.shadow.map;
    // The cars are never seen in the water (no water lies between them and the camera), so the sea need not draw them.
    const unseen = where.overWater ? [actors] : [skids.object, smoke.points];
    planar.render(view.scene, camera, where, [...view.world.unmirrored, ...unseen, view.weather?.drops].filter(Boolean));
    view.world.flatTrees(false);
    view.world.mirrorSky(false);
  }

  function draw(speed, boost) {
    post.setFloor(model.group.position.y);
    reflect();
    renderer.shadowMap.needsUpdate = true;
    post.render(speed, boost, time, hurt);
    if (!mirroring) return;
    view.world.mirrorSky(true);
    // The car's own all-round mirror cannot show the road mirror, which is drawn for the camera's eye only.
    if (planar) planar.uniforms.uMirrorOn.value = 0;
    mirror.update(model.group.position, view.weather ? [model.group, smoke.points, view.weather.drops] : [model.group, smoke.points]);
    view.world.mirrorSky(false);
  }

  const SMOKE = new THREE.Color(0.62, 0.6, 0.6), DUST = new THREE.Color(0.36, 0.25, 0.15);
  const SPRAY = new THREE.Color(0.42, 0.47, 0.54), POWDER = new THREE.Color(0.82, 0.86, 0.95);
  let mode = 'menu', time = 0, last = performance.now(), busy = false, exposure = 0.9;
  let race = null, picked = 1, paint = 0, bannerFor = 0;
  let stunts = createStunts(), knocked = 0, hurt = 0;      // `hurt` is the red flash of a knock, fading
  const lean = { roll: 0, pitch: 0 };

  function resize() {
    const s = quality.settings;
    const ratio = Math.min(devicePixelRatio || 1, 1.5) * s.scale;
    renderer.setPixelRatio(ratio);
    renderer.setSize(innerWidth, innerHeight, false);
    post.setSize(innerWidth, innerHeight, ratio);
    post.bloom.enabled = s.bloom && !touch;
    post.setMist(s.mist && !touch);
    planar?.setSize(innerWidth * ratio, innerHeight * ratio, s.mirror);
    const live = Boolean(mirror) && quality.level < 2;
    if (live !== mirroring) {
      mirroring = live;
      model.setReflection(live ? mirror.texture : null);
    }
    view.world.sun.castShadow = s.shadows;
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    if (mode === 'pause') draw(0, 0);
  }

  function park() {
    placeOnTrack(car, view.track, GRID_S);
    car.nitro = 1;
    skids.clear();
    view.timer.start(view.track.nearest(car.x, car.z).s);
    chase.snap(car);
    stunts = createStunts();
    hurt = 0;
    hud.clear();
  }

  function show(next) {
    mode = next;
    $('menu').hidden = next !== 'menu';
    $('levels').hidden = next !== 'levels';
    $('results').hidden = next !== 'results';
    $('hud').hidden = next !== 'drive' && next !== 'pause';
    $('pause').hidden = next !== 'pause';
    $('hud').classList.toggle('paused', next === 'pause');
    input.reset();
    audio.pause(next === 'pause');
    if (next !== 'drive') audio.quiet();
    document.activeElement?.blur();
    if (next === 'menu' || next === 'levels') {
      endRace();
      if (next === 'menu' && view.id !== chosen) use(chosen);     // already built, so it is there at once
      park();
    }
  }

  function setMood(chapter = 0) {
    const late = chapter === 4;          // the last chapter is raced toward dusk on every map
    const mood = view.id === 'coast' ? MOODS[chapter]
      : { exposure: view.theme.exposure * (late ? 0.86 : 1), tint: late ? [0.86, 0.92, 1.12] : [1, 1, 1], sat: 1 };
    exposure = mood.exposure;
    renderer.toneMappingExposure = exposure;
    post.setMood(mood);
  }

  function activate(next) {
    if (touch && next !== view) view.world.rest();
    view = next;
    if (touch) view.world.wake();
    view.scene.add(actors);
    post.setScene(view.scene);
    post.setLook(view.theme, view.world.sunDirection);
    mirror?.setScene(view.scene);
    hud.setTrack(view.track);
    audio.setWeather(view.theme.weather);
    view.world.sun.castShadow = quality.settings.shadows;
    skids.clear();
    $('map-name').textContent = view.map.name;
    setMood();
  }

  // While a map is being built nothing behind the loading screen may be pressed, by finger or by key.
  function lock(on) {
    busy = on;
    for (const element of document.body.children) if (element.id !== 'loading' && element.id !== 'lost') element.inert = on;
  }

  const painted = () => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 0)));

  // Goes to a map, building it behind the loading screen if this is the first time.
  async function use(id) {
    if (view.id === id) return;
    if (views.has(id)) return activate(views.get(id));
    lock(true);
    $('loading').querySelector('p').textContent = `Building ${mapById(id).name}\u2026`;
    $('loading').hidden = false;
    await painted();
    try {
      const next = makeView(id);
      views.set(id, next);
      activate(next);
      await warmUp();
    } catch (error) {
      $('lost').querySelector('p').textContent = 'That map could not be built on this device. Reload to try again.';
      $('lost').hidden = false;
      throw error;
    }
    $('loading').hidden = true;
    lock(false);
    last = performance.now();
  }

  function say(text, seconds = 1.6) {
    if (text && $('banner').textContent !== text) replay($('banner'), 'bang');
    $('banner').textContent = text;
    $('banner').hidden = !text;
    bannerFor = seconds;
  }

  // Clears away everything that belongs to a race: the other cars, messages and the chapter's light.
  function endRace() {
    race = null;
    for (const shape of copies) shape.group.visible = false;
    say('');
    hud.clear();
    $('position').hidden = true;
    document.querySelector('#pad .nitro').classList.remove('off');
    setMood();
  }

  // The rivals wear the colours the player has not picked; a boss comes in a dark one.
  function rivalPaints(level) {
    const others = PAINTS.filter((_, i) => i !== paint);
    if (level.type === 'duel') return [others.find(([name]) => name === 'Midnight') ?? others.find(([name]) => name === 'Pearl')];
    return Array.from({ length: level.rivals }, (_, i) => others[(i + level.id) % others.length]);
  }

  async function startRace(level) {
    if (busy) return;
    audio.resume();
    camera.clearViewOffset();
    endRace();
    await use(level.map);
    const session = createSession(level, view.track, car, LINE_S);
    const colours = rivalPaints(level);
    colours.forEach(([, hex], i) => rivals[i].setPaint(hex));
    const upright = () => ({ roll: 0, pitch: 0 });
    race = { level, session, colours, lean: session.cars.map(upright), sway: session.traffic.map(upright), lap: 1, over: null, timer: createLapTimer(view.track.length, LINE_S) };
    lean.roll = lean.pitch = 0;
    skids.clear();
    race.timer.start(view.track.nearest(car.x, car.z).s);
    setMood(level.chapter);
    show('drive');
    stunts = createStunts();
    document.querySelector('#pad .nitro').classList.toggle('off', level.noNitro);
    $('wrong').hidden = true;
    chase.snap(car);
    chase.update(car, 0, view.world.land.heightAt);
    chase.intro(car, 0);
    poseOthers(0);
  }

  const cells = LEVELS.map((level) => {
    const cell = document.createElement('button');
    cell.className = `on-${level.map}${level.type === 'duel' ? ' boss' : ''}`;
    cell.innerHTML = `<b>${level.id}</b><small>${TAG[level.type]}</small><em>${marksOf(level)}</em><i></i>`;
    cell.addEventListener('click', () => pick(level.id));
    return cell;
  });
  CHAPTERS.forEach((name, chapter) => {
    const title = document.createElement('h3'), row = document.createElement('div');
    title.innerHTML = `${chapter + 1} \u00b7 ${name} <span></span><u></u>`;
    row.className = 'row';
    row.append(...cells.slice(chapter * 10, chapter * 10 + 10));
    $('grid').append(title, row);
  });

  function refreshCareer() {
    $('grid').querySelectorAll('h3').forEach((title, chapter) => {
      const won = Array.from({ length: 10 }, (_, i) => career.stars(chapter * 10 + i + 1)).reduce((a, b) => a + b, 0);
      title.querySelector('span').textContent = `\u2605 ${won}/30`;
      title.querySelector('u').style.setProperty('--done', won / 30);
    });
    cells.forEach((cell, i) => {
      const id = i + 1, locked = id > career.unlocked;
      cell.disabled = locked;
      cell.querySelector('i').textContent = locked ? '' : stars(career.stars(id));
      cell.setAttribute('aria-label', `Level ${id}, ${KIND[LEVELS[i].type]} at ${mapById(LEVELS[i].map).name}, ${locked ? 'locked' : many(career.stars(id), 'star')}`);
    });
    $('star-total').textContent = `\u2605 ${career.total} / ${LEVELS.length * 3}`;
    $('career-line').textContent = career.total ? `Career \u2605 ${career.total} / ${LEVELS.length * 3}` : `Career \u00b7 ${LEVELS.length} races`;
  }

  function pick(id) {
    picked = id;
    cells.forEach((cell, i) => cell.setAttribute('aria-pressed', String(i + 1 === id)));
    const level = LEVELS[id - 1], best = career.best(id);
    $('brief').textContent = `Level ${id} \u00b7 ${mapById(level.map).name} \u00b7 ${CHAPTERS[level.chapter]} ${KIND[level.type]} \u00b7 ${many(level.laps, 'lap')} \u00b7 ${many(level.rivals, 'rival')}${best ? ` \u00b7 best ${clock(best)}` : ''}\n${ruleText(level)}`;
  }

  function openLevels() {
    show('levels');
    refreshCareer();
    pick(career.unlocked);
    cells[picked - 1].scrollIntoView({ block: 'center' });
  }

  const failure = { time: ['TIME UP!', 'TIME UP'], wrecked: ['WRECKED!', 'WRECKED'] };

  function finishRace() {
    const { level, session } = race, result = session.race.result;
    career.record(level.id, result);
    race.over = 1.8;                  // a moment to see the finish before the figures come up
    say(failure[result.failed]?.[0] ?? (result.knockedOut ? 'YOU ARE OUT' : 'FINISH!'), 2);
  }

  function showResults() {
    const { level, session } = race, result = session.race.result, duel = level.type === 'duel', last = level.id === LEVELS.length;
    race.over = null;
    refreshCareer();
    $('result-title').textContent = failure[result.failed]?.[1]
      ?? (result.knockedOut ? 'KNOCKED OUT' : duel ? (result.passed ? 'BOSS BEATEN' : 'BOSS WINS') : `${PLACES[result.place - 1]} PLACE`);
    [...$('result-stars').children].forEach((star, i) => star.classList.toggle('on', i < result.stars));
    const next = result.passed ? (last ? 'You have won the whole career!' : `Level ${level.id + 1} is open`)
      : result.failed === 'time' ? `Finish inside ${clock(level.limit)} to pass`
        : result.failed === 'wrecked' ? 'Too many crashes. Keep it clean to pass'
          : duel ? 'Beat the boss to open the next level'
            : level.need === 1 ? 'Win the race to open the next level' : `Finish top ${level.need} to open the next level`;
    $('result-line').textContent = `${result.time == null ? '' : `Time ${clock(result.time)} \u00b7 `}${next}`;
    $('next').hidden = !result.passed || last;
    show('results');
    showFigures({ style: stunts.score, ...stunts.stats });
    for (let i = 0; i < result.stars; i++) setTimeout(() => audio.signal('star', i), 150 + i * 350);
    if (result.passed) confetti();
  }

  function drive() {
    audio.resume();
    camera.clearViewOffset();
    show('drive');
    chase.snap(car);
  }

  function reset() {
    if (race && race.session.race.phase !== 'racing') return;
    const { s } = view.track.nearest(car.x, car.z);
    placeOnTrack(car, view.track, s);
    (race?.timer ?? view.timer).turnedRound();
    stunts.interrupt();
    $('wrong').hidden = true;
    chase.snap(car);
    skids.lift();
  }

  function toggleSound() {
    $('sound').textContent = `Sound: ${audio.toggle() ? 'off' : 'on'}`;
  }

  // Puts a model where its physics car is and leans the body with the forces on it.
  function pose(shape, c, tilt, controls, dt) {
    const fx = Math.sin(c.heading), fz = Math.cos(c.heading);
    const slope = Math.atan2(view.surface(c.x + fx * 1.4, c.z + fz * 1.4).y - view.surface(c.x - fx * 1.4, c.z - fz * 1.4).y, 2.8);
    shape.group.position.set(c.x, c.y + RIDE, c.z);
    shape.group.rotation.set(-slope, c.heading, 0);
    const k = Math.min(1, dt * 7);
    tilt.roll += (-c.steer * Math.min(c.speed / 40, 1) * 0.034 - tilt.roll) * k;
    tilt.pitch += ((c.braking ? 0.017 : c.boosting ? -0.018 : controls.throttle ? -0.007 : 0) - tilt.pitch) * k;
    shape.update({ steer: c.steer, spin: (c.forward * dt) / model.wheelRadius, roll: tilt.roll, pitch: tilt.pitch, brake: controls.brake > 0 });
  }

  // The rivals and the traffic.
  function poseOthers(dt) {
    const place = (shape, c, tilt, shown) => {
      // Cars far off in the haze are not worth drawing.
      shape.group.visible = shown && camera.position.distanceTo(c) < 450;
      pose(shape, c, tilt, { brake: Number(c.braking), throttle: 1 }, dt);
      shape.setDistance(camera.position.distanceTo(shape.group.position));
    };
    race.session.cars.forEach((c, i) => { if (i) place(rivals[i - 1], c, race.lean[i], !race.session.race.out(i)); });
    race.session.traffic.forEach((c, i) => place(traffic[i], c, race.sway[i], true));
  }

  // The messages and the end of the race, from what happened in this frame.
  function follow(events, dt) {
    const { level, session, colours } = race, rules = session.race;
    bannerFor -= dt;
    if (bannerFor <= 0) $('banner').hidden = true;
    if (race.green != null && (race.green -= dt) <= 0) {
      race.green = null;
      hud.lights(null);
    }
    if (rules.phase === 'countdown') {
      say(String(rules.count), 0.5);
      if (rules.count !== race.count) {
        race.count = rules.count;
        hud.lights(rules.count);
        audio.signal('count');
      }
    }
    const lap = rules.lap(0);
    if (lap > race.lap && !rules.result) {
      race.lap = lap;
      say(lap === level.laps ? 'FINAL LAP' : `LAP ${lap}`);
    }
    for (const event of events) {
      if (event.type === 'go') {
        say('GO!', 1);
        hud.lights(0);
        audio.signal('go');
        race.green = 1;
      }
      if (event.type === 'crash') say(event.left ? `CRASH! ${event.left} LEFT` : 'LAST CHANCE!', 1.4);
      if (event.type === 'knockout' && event.index > 0) say(`${colours[event.index - 1][0].toUpperCase()} IS OUT`, 2);
      if (event.type === 'finish') finishRace();
    }
    if (race.over != null && (race.over -= dt) <= 0) showResults();
  }

  function raceFigures() {
    const { level, session } = race, rules = session.race;
    return {
      lap: rules.lap(0), laps: level.laps, time: rules.result?.time ?? rules.time, goal: goalText(level, session.crashes.left, rules.result ? null : rules.toCut()),
      urgent: level.limit != null && !rules.result && rules.time > level.limit - 10,
      // While racing, the place is out of the cars still in it.
      place: rules.result?.place ?? rules.place(0), field: rules.result ? session.cars.length : rules.running(),
    };
  }

  // What the tyres throw up behind a car: water in the rain, powder in the snow.
  function spray(c, dt) {
    if (c.speed < 12) return;
    const fx = Math.sin(c.heading), fz = Math.cos(c.heading), colour = view.theme.weather === 'snow' ? POWDER : SPRAY;
    for (let n = dt * Math.min(c.speed, 70) * 0.9; n > 0; n--) {
      if (Math.random() > n) break;
      const side = (Math.random() < 0.5 ? -0.98 : 0.98) + (Math.random() - 0.5) * 0.5;
      smoke.emit(c.x - fx * 2 - fz * side, c.y + 0.25, c.z - fz * 2 + fx * side, colour, 0.7 + c.speed * 0.012, 0.35 + Math.random() * 0.35,
        c.vx * 0.55 + (Math.random() - 0.5) * 3, 0.6 + Math.random() * 1.8, c.vz * 0.55 + (Math.random() - 0.5) * 3);
    }
  }

  function trails(controls, dt) {
    const fx = Math.sin(car.heading), fz = Math.cos(car.heading);
    const sliding = car.drifting || (car.braking && car.speed > 25) || (controls.handbrake && car.speed > 8);
    const dusty = car.offroad && car.speed > 8 && !view.theme.weather;
    [-0.98, 0.98].forEach((side, wheel) => {
      const x = car.x - fx * 1.31 - fz * side, z = car.z - fz * 1.31 + fx * side;
      if (sliding && !car.offroad) skids.add(wheel, x, car.y + 0.082, z);
      // Puffs keep much of the car's pace at first, so they billow round it instead of being left behind.
      for (let n = dt * 70; ((car.drifting && !view.theme.weather) || dusty) && n > 0; n--) {
        if (Math.random() > n) break;
        smoke.emit(x - fx * Math.random() * 0.6, car.y + 0.3, z - fz * Math.random() * 0.6, dusty ? DUST : SMOKE, 1.15, 0.8 + Math.random() * 0.7,
          car.vx * 0.62 + (Math.random() - 0.5) * 3, 0.5 + Math.random() * 1.2, car.vz * 0.62 + (Math.random() - 0.5) * 3);
      }
    });
    if (!sliding || car.offroad) skids.lift();
    if (!view.theme.weather) return;
    spray(car, dt);
    if (race) {
      for (const c of [...race.session.cars.filter((_, i) => i && !race.session.race.out(i)), ...race.session.traffic]) {
        if (Math.abs(c.x - car.x) < 45 && Math.abs(c.z - car.z) < 45) spray(c, dt * 0.6);
      }
    }
  }

  // Behind the results the camera goes slowly round the car as it drives on, keeping it clear of the figures.
  function circle() {
    const tall = innerHeight > innerWidth, radius = tall ? 9 : 6.8;
    const a = car.heading + 2.25 + Math.sin(time * 0.22) * 0.75, x = car.x + Math.sin(a) * radius, z = car.z + Math.cos(a) * radius;
    camera.position.set(x, Math.max(car.y + 1.9, view.world.land.heightAt(x, z) + 0.6), z);
    camera.lookAt(car.x, car.y + 0.6, car.z);
    camera.setViewOffset(innerWidth, innerHeight, tall ? 0 : -innerWidth * (innerHeight < 500 ? 0.22 : 0.17), tall ? innerHeight * 0.24 : 0, innerWidth, innerHeight);
  }

  // Pays for drifts, near misses, places gained and speed, while there is driving to be paid for.
  function earn(dt) {
    if (mode !== 'drive' || (race && race.session.race.phase !== 'racing')) return;
    const others = !race ? [] : [...race.session.cars.filter((_, i) => i && !race.session.race.out(i)), ...race.session.traffic];
    for (const stunt of stunts.update({ car, others, place: race?.session.race.place(0), dt })) {
      hud.pop(stunt);
      audio.signal('stunt', stunt.combo);
      if (stunt.nitro && !race?.level.noNitro) car.nitro = Math.min(1, car.nitro + stunt.nitro);
    }
  }

  // Sparks where the car strikes or scrapes something: at its side by a rail, or between it and the car it has hit.
  function strikeSparks(here, dt) {
    const { side, count } = strike(car, knocked, here.lateral, dt);
    if (!count) return;
    let x = car.x + here.rx * side, z = car.z + here.rz * side;
    if (!side) {
      const near = !race ? null : [...race.session.cars.slice(1), ...race.session.traffic]
        .reduce((best, c) => (!best || Math.hypot(c.x - car.x, c.z - car.z) < Math.hypot(best.x - car.x, best.z - car.z) ? c : best), null);
      if (!near || Math.hypot(near.x - car.x, near.z - car.z) > 7) return;
      x = (car.x + near.x) / 2; z = (car.z + near.z) / 2;
    }
    sparks.burst(x, car.y + 0.45, z, car.vx, car.vz, count);
  }

  // `real` is the time that has truly passed; `dt` is less than it in the slow motion of the finish.
  function driveStep(dt, real) {
    const controls = input.read();
    let events = [];
    if (race) events = race.session.step(controls, dt);
    else stepCar(car, controls, dt, view.surface);
    const timer = race?.timer ?? view.timer;
    const here = view.surface(car.x, car.z);
    timer.update(here.s, dt);
    strikeSparks(here, dt);
    sparks.update(dt, car.y + 0.08);
    pose(model, car, lean, controls, dt);
    trails(controls, dt);
    chase.update(car, dt, view.world.land.heightAt);
    if (race?.session.race.phase === 'countdown') {
      race.since = (race.since ?? 0) + dt;
      chase.intro(car, race.since / 2.8);
    }
    if (mode === 'results') circle();
    if (race) poseOthers(dt);
    earn(dt);
    if (car.hit > 0.35 && knocked <= 0.35 && mode === 'drive') hurt = 1;
    knocked = car.hit;
    const dial = gearAndRpm(car.forward < 0 ? car.forward : car.speed);
    // Waiting for the start, the throttle still revs the engine.
    const rpm = race?.session.race.phase === 'countdown' && controls.throttle ? 0.65 : dial.rpm;
    const others = !race ? [] : [
      ...race.session.traffic.map((c) => ({ x: c.x, z: c.z, colour: '#77809a', small: true })),
      ...race.session.cars.slice(1).flatMap((c, i) => (race.session.race.out(i + 1) ? [] : [{ x: c.x, z: c.z, colour: race.colours[i][1] }])),
    ];
    hud.update({ kmh: car.speed * 3.6, gear: dial.gear, rpm, nitro: race?.level.noNitro ? 0 : car.nitro, boosting: car.boosting, car, lap: timer.lap, lapTime: timer.lapTime, best: timer.best, wrongWay: timer.wrongWay, race: race && raceFigures(), others, style: stunts.score, drift: stunts.drift });
    if (mode === 'drive') audio.update({ rpm, throttle: controls.throttle, drift: car.drifting ? Math.abs(car.slip) : 0, boosting: car.boosting, speed: car.speed });
    if (race) follow(events, real);
  }

  // The start screen circles the parked car.
  function showroom(dt) {
    pose(model, car, lean, IDLE, dt);
    const a = car.heading + 0.75 + time * 0.22, narrow = innerWidth < innerHeight;
    const radius = (narrow ? 10.5 : 6.6) + Math.sin(time * 0.31) * 0.6;
    camera.position.set(car.x + Math.sin(a) * radius, car.y + (narrow ? 2.6 : 1.75) + Math.sin(time * 0.17) * 0.45, car.z + Math.cos(a) * radius);
    camera.lookAt(car.x, car.y + 0.6, car.z);
    camera.fov = 46;
    camera.setViewOffset(innerWidth, innerHeight, 0, innerHeight * (narrow ? 0.07 : innerHeight < 500 ? 0.15 : 0.14), innerWidth, innerHeight);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const ms = now - last;
    last = now;
    if (mode === 'pause' || busy) return;
    const dt = Math.min(Math.max(ms, 0) / 1000, 0.1);
    time += dt;
    hurt = Math.max(0, hurt - dt / 0.6);
    if (quality.sample(ms)) resize();

    // Behind the results the cars drive on.
    const driving = mode === 'drive' || mode === 'results';
    const slow = driving && race?.over != null ? 0.4 : 1;          // the finish is watched in slow motion
    if (driving) driveStep(dt * slow, dt); else showroom(dt);
    flames.update(driving && car.boosting, time, view.weather ? 0.5 : 1);
    smoke.material.uniforms.scale.value = renderer.domElement.height / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    smoke.update(dt * slow);
    view.world.update(car, time, camera, renderer.domElement.height);
    const sky = view.weather?.update(dt * slow, time, camera, renderer.domElement.height);
    renderer.toneMappingExposure = exposure * (1 + (sky?.flash ?? 0) * 0.65);
    if (sky?.struck) audio.thunder();
    const pace = driving ? Math.max(0, car.speed / car.spec.topSpeed - 0.35) / 0.65 : 0;
    draw(pace, driving ? chase.boost : 0);
  }

  // The figures on the start screen come from the same physics the car drives with.
  const trial = createCar(SUPERCAR), flat = () => ({ y: 0, lateral: 0, rx: -1, rz: 0 });
  let sprint = 0;
  for (; trial.speed < 100 / 3.6 && sprint < 20; sprint += 1 / 120) stepCar(trial, { ...IDLE, throttle: 1 }, 1 / 120, flat);
  $('stat-top').textContent = Math.round(SUPERCAR.topSpeed * 3.6);
  $('stat-sprint').textContent = sprint.toFixed(1);
  $('stat-nitro').textContent = SUPERCAR.nitroSeconds;

  for (const [name, hex] of PAINTS) {
    const swatch = document.createElement('button');
    swatch.style.background = hex;
    swatch.title = name;
    swatch.setAttribute('aria-label', `${name} paint`);
    swatch.setAttribute('aria-pressed', String(hex === PAINTS[0][1]));
    swatch.addEventListener('click', () => {
      paint = PAINTS.findIndex((p) => p[1] === hex);
      model.setPaint(hex);
      for (const other of $('paints').children) other.setAttribute('aria-pressed', String(other === swatch));
    });
    $('paints').append(swatch);
  }

  const pictures = document.createElement('style');
  pictures.textContent = MAPS.map((map) => `.on-${map.id}{--thumb:url(${THUMBS[map.id]})}`).join('');
  document.head.append(pictures);

  for (const map of MAPS) {
    const button = document.createElement('button');
    button.innerHTML = `<small>${CONDITIONS[map.id]}</small><b>${map.name}</b>`;
    button.className = `on-${map.id}`;
    button.setAttribute('aria-pressed', String(map.id === chosen));
    button.addEventListener('click', async () => {
      if (busy) return;
      chosen = map.id;
      for (const other of $('maps').children) other.setAttribute('aria-pressed', String(other === button));
      await use(chosen);
      park();
    });
    $('maps').append(button);
  }

  for (const button of document.querySelectorAll('[data-control]')) {
    const set = (down, e) => {
      input.tap(button.dataset.control, down, `p${e.pointerId}`);
      button.classList.toggle('held', down);
    };
    button.addEventListener('pointerdown', (e) => { e.preventDefault(); button.setPointerCapture?.(e.pointerId); set(true, e); });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(type, (e) => set(false, e));
  }
  addEventListener('contextmenu', (e) => e.preventDefault());
  // Every button answers with a tick. The first press also starts the sound, which browsers allow no earlier.
  addEventListener('click', (e) => {
    if (!e.target.closest?.('button')) return;
    audio.resume();
    setTimeout(() => audio.signal('click'), 0);
  });
  addEventListener('touchstart', () => document.body.classList.add('touch'), { once: true, passive: true });
  document.body.classList.toggle('touch', touch);

  $('drive').addEventListener('click', drive);
  $('race').addEventListener('click', openLevels);
  $('levels-back').addEventListener('click', () => show('menu'));
  $('start').addEventListener('click', () => startRace(LEVELS[picked - 1]));
  $('next').addEventListener('click', () => startRace(LEVELS[race.level.id]));
  $('retry').addEventListener('click', () => startRace(race.level));
  $('to-levels').addEventListener('click', openLevels);
  $('resume').addEventListener('click', drive);
  $('restart').addEventListener('click', () => {
    if (race) return startRace(race.level);
    park();
    drive();
  });
  $('quit').addEventListener('click', () => show('menu'));
  $('pausebtn').addEventListener('click', () => show('pause'));
  $('reset').addEventListener('click', () => { drive(); reset(); });
  $('view-button').addEventListener('click', () => { chase.next(); drive(); });
  $('sound').addEventListener('click', toggleSound);
  $('wrong').addEventListener('click', reset);
  $('reload').addEventListener('click', () => location.reload());
  // Textures built on the graphics card are gone after it resets; starting over is the reliable cure.
  $('view').addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    if (mode === 'drive') show('pause');
    $('lost').hidden = false;
  });
  addEventListener('keydown', (e) => {
    if (e.repeat || busy) return;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (mode === 'drive') show('pause');
      else if (mode === 'pause') drive();
      else if (mode === 'levels') show('menu');
      else if (mode === 'results') openLevels();
    } else if (e.code === 'Enter') {
      // A focused button answers Enter itself, except the level already chosen, which starts.
      if (e.target.closest?.('button') && !(mode === 'levels' && e.target === cells[picked - 1])) return;
      e.preventDefault();
      if (mode === 'menu') openLevels();
      else if (mode === 'levels') startRace(LEVELS[picked - 1]);
      else if (mode === 'results') startRace(LEVELS[$('next').hidden ? race.level.id - 1 : race.level.id]);
    } else if (e.code === 'KeyM') toggleSound();
    else if (mode === 'drive' && e.code === 'KeyC') chase.next();
    else if (mode === 'drive' && e.code === 'KeyR') reset();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'drive') show('pause'); });
  addEventListener('resize', resize);

  // Draw the whole world once behind the loading screen, so shaders and textures are ready
  // and the first seconds of driving do not stutter.
  async function warmUp() {
    flames.update(true, 0);
    camera.clearViewOffset();
    camera.position.set(car.x, 900, car.z - 900);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    view.world.update(car, 0, camera);
    placeOnTrack(car, view.track, GRID_S);
    pose(model, car, lean, IDLE, 0);
    // The other cars stand just ahead for this, so nothing of theirs is left to build when the first race starts.
    copies.forEach((shape, i) => {
      const p = view.track.pointAt(GRID_S + 6 + i * 5);
      shape.group.position.set(p.x, p.y, p.z);
      shape.group.visible = true;
    });
    // Build the shaders side by side first; one at a time, on first use, takes seconds longer. An off-screen target
    // is set because pictures drawn off screen (all of them here) need their own version.
    const offscreen = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    renderer.setRenderTarget(offscreen);
    await renderer.compileAsync(view.scene, camera);
    renderer.setRenderTarget(null);
    offscreen.dispose();
    draw(0, 0);                  // also takes the first all-round picture for the mirror
    chase.snap(car);
    chase.update(car, 1 / 60, view.world.land.heightAt);
    view.world.update(car, 0, camera);
    draw(0.5, 0.5);
    for (const shape of copies) shape.setDistance(999);     // the simple shapes too
    draw(0.5, 0.5);
    for (const shape of copies) {
      shape.setDistance(0);
      shape.group.visible = false;
    }
    flames.update(false, 0);
    // The dial and panels are slow to paint the first time, so let them paint now, behind the loading screen.
    const hudWas = $('hud').hidden;
    $('hud').hidden = false;
    hud.update({ kmh: 888, gear: 6, rpm: 1, nitro: 1, boosting: false, car, lap: 1, lapTime: 0, best: null, wrongWay: false, style: 88888, drift: 8880 });
    for (const kind of ['overtake', 'near', 'speed']) hud.pop({ kind, points: 1250, combo: 5 });
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    hud.clear();
    $('hud').hidden = hudWas;
  }

  resize();
  refreshCareer();
  post.setLook(view.theme, view.world.sunDirection);
  $('map-name').textContent = view.map.name;
  show('menu');
  lock(true);
  await warmUp();
  lock(false);
  $('loading').hidden = true;
  last = performance.now();
  requestAnimationFrame(frame);

  // Lets the automated drive test read the car; only with ?debug in the address.
  if (location.search.includes('debug')) {
    window.apex = {
      car, input, renderer, quality, camera, career, rivals, traffic, use, planar, post,
      get view() { return view; }, get track() { return view.track; }, get world() { return view.world; }, get scene() { return view.scene; }, get timer() { return view.timer; },
      get mode() { return mode; }, get race() { return race; }, get busy() { return busy; }, startRace: (n) => startRace(LEVELS[n - 1]),
    };
  }
}

const renderer = createRenderer();
// One frame's pause lets the loading screen appear before the world is generated.
if (renderer) {
  requestAnimationFrame(() => setTimeout(() => build(renderer).catch((error) => {
    console.error(error);
    $('loading').hidden = true;
    $('lost').querySelector('p').textContent = 'The game could not start on this device. Reload to try again.';
    $('lost').hidden = false;
  }), 0));
}
