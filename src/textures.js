// Noise for the landscape, and the few simple pictures (water ripples, signs) drawn by code.
import * as THREE from 'three';

let seed = 7;
export const reseed = () => { seed = 7; };          // so each map is built the same way every time
export const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

const hash = (x, y) => {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
const smooth = (t) => t * t * (3 - 2 * t);

// Value noise; `period` makes it tile.
export function noise(x, y, period = 1 << 20) {
  const x0 = Math.floor(x), y0 = Math.floor(y), tx = smooth(x - x0), ty = smooth(y - y0);
  const w = (v) => ((v % period) + period) % period;
  const a = hash(w(x0), w(y0)), b = hash(w(x0 + 1), w(y0)), c = hash(w(x0), w(y0 + 1)), d = hash(w(x0 + 1), w(y0 + 1));
  return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
}
export const fbm = (x, y, octaves = 4, period = 1 << 20) => {
  let v = 0, amp = 0.5, f = 1;
  for (let i = 0; i < octaves; i++) { v += amp * noise(x * f, y * f, period * f); amp *= 0.5; f *= 2; }
  return v / (1 - 0.5 ** octaves);
};

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function toTexture(c, { srgb = true, repeat = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  return t;
}

function pixels(w, h, fn) {
  const [c, g] = canvas(w, h);
  const img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, [r, gr, b, a = 255] = fn(x, y);
      img.data[i] = r; img.data[i + 1] = gr; img.data[i + 2] = b; img.data[i + 3] = a;
    }
  }
  g.putImageData(img, 0, 0);
  return [c, g];
}

export function waterNormal() {
  const S = 256, waves = [[3, 1, 1], [-2, 5, 0.6], [7, 4, 0.35], [5, -9, 0.22], [13, 7, 0.12], [-11, 15, 0.09]];
  // Mostly noise (so the eye finds no pattern) with a few gentle swells.
  const height = (x, y) => waves.reduce((s, [fx, fy, a]) => s + a * 0.3 * Math.sin(((fx * x + fy * y) / S) * Math.PI * 2 + fx), 0)
    + fbm(x / 32, y / 32, 5, 8) * 4.2;
  const [c] = pixels(S, S, (x, y) => {
    const dx = height(x + 1, y) - height(x - 1, y), dy = height(x, y + 1) - height(x, y - 1);
    const n = new THREE.Vector3(-dx * 2.6, -dy * 2.6, 1).normalize();
    return [(n.x * 0.5 + 0.5) * 255, (n.y * 0.5 + 0.5) * 255, (n.z * 0.5 + 0.5) * 255];
  });
  return toTexture(c, { srgb: false });
}

export function banner(text) {
  const [c, g] = canvas(1024, 128);
  const grad = g.createLinearGradient(0, 0, 1024, 0);
  grad.addColorStop(0, '#ff3d6e'); grad.addColorStop(0.5, '#ff7a1f'); grad.addColorStop(1, '#ffbf2f');
  g.fillStyle = grad; g.fillRect(0, 0, 1024, 128);
  g.fillStyle = '#fff';
  g.font = 'italic 900 84px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 512, 68);
  for (let i = 0; i < 16; i++) for (const x of [0, 960]) if ((i + Math.floor(i / 4)) % 2 === 0) g.fillRect(x + (i % 4) * 16, Math.floor(i / 4) * 32, 16, 32);
  return toTexture(c, { repeat: false });
}

export function checker(cols, rows) {
  const [c, g] = canvas(cols * 16, rows * 16);
  for (let x = 0; x < cols; x++) for (let y = 0; y < rows; y++) {
    g.fillStyle = (x + y) % 2 ? '#111' : '#f4f4f4';
    g.fillRect(x * 16, y * 16, 16, 16);
  }
  return toTexture(c, { repeat: false });
}

export function chevron() {
  const [c, g] = canvas(128, 128);
  g.fillStyle = '#e8392b'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#fff';
  g.beginPath();
  [[28, 14], [78, 14], [112, 64], [78, 114], [28, 114], [62, 64]].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath(); g.fill();
  return toTexture(c, { repeat: false });
}
