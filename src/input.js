// Keyboard and on-screen buttons feed the same named controls.
const KEYS = {
  ArrowUp: 'throttle', KeyW: 'throttle', ArrowDown: 'brake', KeyS: 'brake',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  Space: 'handbrake', ShiftLeft: 'nitro', ShiftRight: 'nitro',
};

export function createInput(target) {
  const held = new Map();   // control name -> set of keys/buttons holding it
  const press = (name, down, source = 'touch') => {
    if (!held.has(name)) held.set(name, new Set());
    held.get(name)[down ? 'add' : 'delete'](source);
  };
  const on = (name) => (held.get(name)?.size ?? 0) > 0;
  const key = (down) => (e) => {
    const name = KEYS[e.code];
    if (!name) return;
    e.preventDefault();
    press(name, down, e.code);
  };
  target.addEventListener('keydown', key(true));
  target.addEventListener('keyup', key(false));
  target.addEventListener('blur', () => held.clear());
  // An on-screen button. Nitro and drift also give gas, because the same thumb cannot hold both.
  const tap = (name, down, source) => {
    press(name, down, source);
    if (name === 'nitro' || name === 'handbrake') press('throttle', down, `${source}+${name}`);
  };
  return {
    press,
    tap,
    reset: () => held.clear(),
    read: () => ({
      throttle: Number(on('throttle')), brake: Number(on('brake')), steer: Number(on('right')) - Number(on('left')),
      handbrake: on('handbrake'), nitro: on('nitro'),
    }),
  };
}
