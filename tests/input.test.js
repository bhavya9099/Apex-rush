import test from 'node:test';
import assert from 'node:assert/strict';
import { createInput } from '../src/input.js';

const fake = () => {
  const on = {};
  const input = createInput({ addEventListener: (type, fn) => (on[type] = fn) });
  const key = (type, code) => on[type]({ code, preventDefault() {} });
  return { input, on, key };
};
const none = { throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false };

test('WASD and arrows drive the same controls', () => {
  const { input, key } = fake();
  key('keydown', 'KeyW'); key('keydown', 'ArrowRight'); key('keydown', 'Space'); key('keydown', 'ShiftLeft');
  assert.deepEqual(input.read(), { throttle: 1, brake: 0, steer: 1, handbrake: true, nitro: true });
});

test('letting one of two keys go keeps the control held', () => {
  const { input, key } = fake();
  key('keydown', 'KeyW'); key('keydown', 'ArrowUp'); key('keyup', 'KeyW');
  assert.equal(input.read().throttle, 1);
});

test('blur releases every control', () => {
  const { input, on, key } = fake();
  key('keydown', 'ArrowUp'); input.press('nitro', true);
  on.blur();
  assert.deepEqual(input.read(), none);
});

test('the on-screen nitro and drift buttons also hold the gas, for two-thumb play', () => {
  const { input } = fake();
  for (const [button, control] of [['nitro', 'nitro'], ['handbrake', 'handbrake']]) {
    input.tap(button, true, 'p1');
    assert.deepEqual(input.read(), { ...none, throttle: 1, [control]: true });
    input.tap(button, false, 'p1');
    assert.deepEqual(input.read(), none);
  }
  input.tap('throttle', true, 'p2');
  input.tap('nitro', true, 'p1');
  input.tap('nitro', false, 'p1');
  assert.equal(input.read().throttle, 1);
});
