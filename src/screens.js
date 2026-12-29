// The showy parts of the results screen: figures that count up and confetti for a win.
const $ = (id) => document.getElementById(id);

// Runs `draw` with the seconds gone by, until it returns false or the results are left.
function animate(draw) {
  const started = performance.now();
  const step = (now) => { if (!$('results').hidden && draw((now - started) / 1000) !== false) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

export function showFigures({ style, top, overtakes, near, drifts }) {
  const figures = [['r-style', style], ['r-top', top], ['r-over', overtakes], ['r-near', near], ['r-drift', drifts]];
  for (const [id] of figures) $(id).textContent = '0';
  animate((t) => {
    const k = Math.min(1, t / 1.1), ease = 1 - (1 - k) ** 3;
    for (const [id, value] of figures) $(id).textContent = Math.round(value * ease).toLocaleString('en-IN');
    return k < 1;
  });
}

const COLOURS = ['#ff3d6e', '#ff7a1f', '#ffbf2f', '#55ef8f', '#7fe3ff', '#ffffff'];

export function confetti() {
  const canvas = $('confetti'), g = canvas.getContext('2d');
  canvas.width = innerWidth;
  canvas.height = innerHeight;
  const bits = Array.from({ length: Math.min(180, Math.round(innerWidth / 6)) }, (_, i) => ({
    x: Math.random() * canvas.width, y: -Math.random() * canvas.height * 0.7, vx: (Math.random() - 0.5) * 80, vy: 130 + Math.random() * 220,
    turn: Math.random() * 6.3, spin: (Math.random() - 0.5) * 12, size: 5 + Math.random() * 6, colour: COLOURS[i % COLOURS.length],
  }));
  let was = 0;
  animate((t) => {
    const dt = Math.min(0.05, t - was);
    was = t;
    g.clearRect(0, 0, canvas.width, canvas.height);
    if (t > 4.5) return false;
    g.globalAlpha = Math.min(1, (4.5 - t) / 1.2);
    for (const b of bits) {
      b.x += (b.vx + Math.sin(b.turn) * 40) * dt;
      b.y += b.vy * dt;
      b.turn += b.spin * dt;
      g.save();
      g.translate(b.x, b.y);
      g.rotate(b.turn);
      g.fillStyle = b.colour;
      g.fillRect(-b.size / 2, -b.size / 4, b.size, (b.size / 2) * (0.4 + Math.abs(Math.cos(b.turn * 1.7))));
      g.restore();
    }
    return true;
  });
}
