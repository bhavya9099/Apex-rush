// Speedometer, nitro bar, minimap and lap times drawn over the game.
export const clock = (s) => (s == null ? '--:--.--' : `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`);

const STUNTS = { drift: 'DRIFT', near: 'NEAR MISS', overtake: 'OVERTAKE', speed: '300 CLUB' };

// Starts a CSS animation again on an element that has already run it.
export function replay(element, name) {
  element.classList.remove(name);
  void element.offsetWidth;
  element.classList.add(name);
}

export function createHud(track) {
  const $ = (id) => document.getElementById(id);
  const gauge = $('gauge'), g = gauge.getContext('2d');
  const map = $('map'), m = map.getContext('2d');
  gauge.width = gauge.height = 360;
  map.width = map.height = 260;

  const base = document.createElement('canvas');
  base.width = base.height = 260;
  const b = base.getContext('2d');
  let toMap;
  // Draws the road of the map being driven.
  function setTrack(next) {
    const xs = next.samples.map((p) => p.x), zs = next.samples.map((p) => p.z);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
    const scale = 170 / Math.max(maxX - minX, maxZ - minZ);    // fits inside the round map
    // The map is seen from above with the sea side on the left, the way the driver sees it.
    toMap = (x, z) => [130 - (x - (minX + maxX) / 2) * scale, 130 - (z - (minZ + maxZ) / 2) * scale];
    b.clearRect(0, 0, 260, 260);
    b.lineJoin = 'round';
    const path = () => {
      b.beginPath();
      next.samples.forEach((p, i) => (i ? b.lineTo(...toMap(p.x, p.z)) : b.moveTo(...toMap(p.x, p.z))));
      b.closePath();
    };
    path(); b.strokeStyle = 'rgba(0,0,0,.5)'; b.lineWidth = 11; b.stroke();
    path(); b.strokeStyle = '#eef3ff'; b.lineWidth = 4.5; b.stroke();
    const [sx, sz] = toMap(next.samples[8].x, next.samples[8].z);
    b.fillStyle = '#ffbf2f'; b.fillRect(sx - 7, sz - 2.5, 14, 5);
  }
  setTrack(track);

  const START = Math.PI * 0.75, SWEEP = Math.PI * 1.5;
  let needle = 0, shown = '', points = '';

  return {
    setTrack,
    // A stunt that has just been paid for.
    pop({ kind, points: worth, combo }) {
      const pop = document.createElement('div');
      pop.className = `pop ${kind}`;
      pop.innerHTML = `<b>${STUNTS[kind]}</b><span>+${worth}</span>${combo > 1 ? `<em>\u00d7${combo}</em>` : ''}`;
      pop.addEventListener('animationend', () => pop.remove());
      $('pops').append(pop);
      while ($('pops').children.length > 3) $('pops').firstChild.remove();
    },
    // The start lamps: one more red for each count from 3, all green at 0, put away at null.
    lights(count) {
      $('lights').hidden = count == null;
      [...$('lights').children].forEach((lamp, i) => { lamp.className = count == null ? '' : count === 0 ? 'green' : i <= 3 - count ? 'red' : ''; });
    },
    clear() {
      $('pops').replaceChildren();
      $('lights').hidden = $('style').hidden = $('drifting').hidden = true;
      points = '';
    },
    // `race` is null on a free drive; `others` are the rival cars to mark on the map.
    update({ kmh, gear, rpm, nitro, boosting, car, lap, lapTime, best, wrongWay, race = null, others = [], style = 0, drift = 0 }) {
      const figures = `${style}|${drift}`;
      if (figures !== points) {
        points = figures;
        $('style').hidden = !style;
        $('style-points').textContent = style.toLocaleString('en-IN');
        $('drifting').hidden = !drift;
        $('drift-points').textContent = drift.toLocaleString('en-IN');
      }
      needle += (rpm - needle) * 0.3;
      g.clearRect(0, 0, 360, 360);
      g.save();
      g.translate(180, 180);
      const face = g.createRadialGradient(0, -40, 20, 0, 0, 174);
      face.addColorStop(0, 'rgba(34,42,66,.82)'); face.addColorStop(1, 'rgba(6,8,15,.82)');
      g.fillStyle = face;
      g.beginPath(); g.arc(0, 0, 174, 0, Math.PI * 2); g.fill();
      const arc = (r, from, to, colour, width) => {
        g.strokeStyle = colour; g.lineWidth = width;
        g.beginPath(); g.arc(0, 0, r, from, to); g.stroke();
      };
      arc(172, 0, Math.PI * 2, 'rgba(255,255,255,.16)', 2);
      // Rev band with its red zone at the top end.
      arc(150, START, START + SWEEP, 'rgba(255,255,255,.1)', 10);
      arc(150, START + SWEEP * 0.875, START + SWEEP, 'rgba(255,45,85,.55)', 10);
      arc(150, START, START + SWEEP * needle, needle > 0.875 ? '#ff2d55' : '#eef3ff', 10);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = 'italic 700 22px Bahnschrift, system-ui, Arial';
      for (let i = 0; i <= 32; i++) {
        const a = START + (SWEEP * i) / 32, major = i % 4 === 0, c = Math.cos(a), s = Math.sin(a);
        g.strokeStyle = major ? 'rgba(255,255,255,.8)' : 'rgba(255,255,255,.32)'; g.lineWidth = major ? 3 : 1.5;
        g.beginPath(); g.moveTo(c * (major ? 130 : 136), s * (major ? 130 : 136)); g.lineTo(c * 142, s * 142); g.stroke();
        if (major) { g.fillStyle = i >= 28 ? '#ff5d7c' : 'rgba(255,255,255,.66)'; g.fillText(String(i / 4), c * 113, s * 113); }
      }
      // The needle is only its outer half, so the speed in the middle stays clear.
      const turn = START + SWEEP * needle;
      g.lineCap = 'round';
      // A wide faint stroke under a thin bright one reads as a glow, without the cost of a real blur.
      for (const [colour, width] of [['rgba(255,61,110,.28)', 13], ['#ff3d6e', 5]]) {
        g.strokeStyle = colour; g.lineWidth = width;
        g.beginPath(); g.moveTo(Math.cos(turn) * 96, Math.sin(turn) * 96); g.lineTo(Math.cos(turn) * 146, Math.sin(turn) * 146); g.stroke();
      }
      g.lineCap = 'butt';
      // Nitro: a segmented bar round the inside.
      for (let i = 0; i < 20; i++) {
        const a = START + (SWEEP * i) / 20;
        arc(87, a + 0.02, a + SWEEP / 20 - 0.02, i < Math.round(nitro * 20) ? (boosting ? '#e9f6ff' : '#2f9bff') : 'rgba(90,150,255,.16)', 8);
      }
      g.fillStyle = '#fff';
      g.font = 'italic 700 74px Bahnschrift, system-ui, Arial';
      g.fillText(String(Math.round(kmh)), -3, -6);
      g.font = '600 22px Bahnschrift, system-ui, Arial';
      g.fillStyle = 'rgba(255,255,255,.55)';
      g.fillText('KM/H', 0, 40);
      g.fillStyle = '#7fc0ff';
      g.fillText('NITRO', 0, -55);
      g.fillStyle = 'rgba(255,255,255,.1)';
      g.beginPath(); g.roundRect(-30, 103, 60, 50, 10); g.fill();
      g.font = 'italic 700 42px Bahnschrift, system-ui, Arial';
      g.fillStyle = '#ffbf2f';
      g.fillText(String(gear), -2, 130);
      g.restore();

      m.clearRect(0, 0, 260, 260);
      m.drawImage(base, 0, 0);
      for (const other of others) {
        m.fillStyle = other.colour; m.strokeStyle = '#fff'; m.lineWidth = 1.5;
        m.beginPath(); m.arc(...toMap(other.x, other.z), other.small ? 3.5 : 6, 0, Math.PI * 2); m.fill();
        if (!other.small) m.stroke();
      }
      const [cx, cz] = toMap(car.x, car.z);
      m.save();
      m.translate(cx, cz);
      m.rotate(-car.heading);
      m.fillStyle = '#ff3d6e'; m.strokeStyle = '#fff'; m.lineWidth = 2.5;
      m.beginPath(); m.moveTo(0, -11); m.lineTo(7.5, 8); m.lineTo(0, 4); m.lineTo(-7.5, 8); m.closePath(); m.fill(); m.stroke();
      m.restore();

      // Set every time: after a restart nothing in the text below has changed, yet the panel was hidden.
      $('position').hidden = !race;
      const top = race ? `LAP ${race.lap}/${race.laps}` : `LAP ${lap}`;
      const now = clock(race ? race.time : lapTime);
      const under = race ? race.goal : `BEST ${clock(best)}`;
      $('timing').classList.toggle('urgent', Boolean(race?.urgent));
      const text = `${top}|${now}|${under}|${wrongWay}|${race?.place}/${race?.field}`;
      if (text !== shown) {
        shown = text;
        $('lap').textContent = top;
        $('laptime').textContent = now;
        $('best').textContent = under;
        $('wrong').hidden = !wrongWay;
        if (race) {
          $('place').textContent = race.place;
          $('field').textContent = `/${race.field}`;
        }
      }
    },
  };
}
