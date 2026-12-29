// What CrazyGames asks of a game that can be read from its files: text legible on an 800x450 screen,
// and no key hint that fights the portal (Escape closes its fullscreen).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (name) => readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8');

test('no text in the page is set smaller than 11 px', () => {
  const small = [...read('style.css').matchAll(/font(?:-size)?:[^;}]*?(?<![\d.])(\d+(?:\.\d+)?)px/g)]
    .filter(([, px]) => Number(px) < 11).map(([rule]) => rule);
  assert.deepEqual(small, []);
});

// The dial is 360 units across and drawn 40vh wide: 180 px on a 450 px screen, so 22 units make 11 px.
test('the dial labels reach 11 px on an 800x450 screen', () => {
  const units = [...read('hud.js').matchAll(/g\.font = '[^']*?(\d+)px/g)].map((m) => Number(m[1]));
  assert.ok(units.length > 0, 'no dial fonts found');
  assert.deepEqual(units.filter((u) => (u * 180) / 360 < 11), []);
});

test('the key hint offers P to pause, not Escape', () => {
  const hint = read('index.html').match(/<p class="keys">(.*?)<\/p>/)[1];
  assert.match(hint, /\bP pause\b/);
  assert.doesNotMatch(hint, /Esc/);
});
