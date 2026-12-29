// All sound is synthesised: engine, tyres, wind, nitro and the weather. Starts on the first tap or key press.
export function createAudio() {
  let ctx = null, master, engine, muted = false;
  const oscillators = [];
  let filter, engineGain, tyreGain, windGain, windFilter, nitroGain, rainGain, galeGain, galeFilter, weather = null;

  function noiseSource(seconds = 2) {
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.start();
    return src;
  }

  function chain(source, type, frequency, q = 1) {
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = frequency; f.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(f).connect(gain).connect(master);
    return { f, gain };
  }

  function build() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return false;
    ctx = new Audio();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.8;
    const limiter = ctx.createDynamicsCompressor();
    master.connect(limiter).connect(ctx.destination);

    engine = ctx.createGain();
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(((i / 512) - 1) * 2.6);
    shaper.curve = curve;
    filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.Q.value = 2.2;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engine.connect(shaper).connect(filter).connect(engineGain).connect(master);
    // A V8-like stack: firing note, its sub and two slightly detuned overtones.
    for (const [type, ratio, level] of [['sawtooth', 1, 0.5], ['square', 0.5, 0.42], ['sawtooth', 1.503, 0.2], ['triangle', 2.01, 0.16]]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      gain.gain.value = level;
      osc.connect(gain).connect(engine);
      osc.start();
      oscillators.push([osc, ratio]);
    }
    const tyre = chain(noiseSource(), 'bandpass', 1500, 5);
    tyreGain = tyre.gain;
    const wind = chain(noiseSource(), 'lowpass', 500, 0.6);
    windGain = wind.gain; windFilter = wind.f;
    nitroGain = chain(noiseSource(), 'highpass', 2400, 0.8).gain;
    rainGain = chain(noiseSource(3), 'bandpass', 3200, 0.5).gain;
    const gale = chain(noiseSource(3), 'bandpass', 420, 2.5);
    galeGain = gale.gain; galeFilter = gale.f;
    return true;
  }

  const to = (param, value, speed = 0.05) => param.setTargetAtTime(value, ctx.currentTime, speed);

  // One short note, `after` seconds from now.
  function note(frequency, seconds, level, type = 'sine', after = 0) {
    const osc = ctx.createOscillator(), gain = ctx.createGain(), at = ctx.currentTime + after;
    osc.type = type;
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(level, at + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    osc.connect(gain).connect(master);
    osc.start(at);
    osc.stop(at + seconds + 0.02);
  }

  // The signals: the count, the start, a stunt (higher as the combo grows), a star, a button.
  const SIGNALS = {
    count: () => note(440, 0.22, 0.24, 'square'),
    go: () => { note(880, 0.55, 0.26, 'square'); note(1320, 0.55, 0.14, 'triangle'); },
    stunt: (step) => { const base = 620 * (1 + step * 0.13); note(base, 0.12, 0.17, 'triangle'); note(base * 1.5, 0.2, 0.15, 'triangle', 0.06); },
    star: (step) => { const base = 784 * 1.26 ** step; note(base, 0.5, 0.2, 'triangle'); note(base * 2, 0.35, 0.08, 'sine', 0.03); },
    click: () => note(520, 0.07, 0.1, 'triangle'),
  };

  return {
    resume() {
      if (!ctx && !build()) return;
      if (ctx.state === 'suspended') ctx.resume();
    },
    toggle() {
      muted = !muted;
      if (ctx) to(master.gain, muted ? 0 : 0.8);
      return muted;
    },
    // 'rain', 'snow' or null.
    setWeather(kind) { weather = kind; },
    // Thunder rolls in a moment after the flash.
    thunder() {
      if (!ctx || ctx.state !== 'running') return;
      const at = ctx.currentTime + 0.5 + Math.random() * 1.2;
      const src = noiseSource(3), low = ctx.createBiquadFilter(), gain = ctx.createGain();
      low.type = 'lowpass'; low.frequency.setValueAtTime(420, at); low.frequency.exponentialRampToValueAtTime(70, at + 2.4);
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.5, at + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, at + 2.8);
      src.connect(low).connect(gain).connect(master);
      src.stop(at + 3);
    },
    pause(paused) {
      if (!ctx) return;
      if (paused) ctx.suspend(); else ctx.resume();
    },
    signal(kind, step = 0) {
      if (ctx?.state === 'running') SIGNALS[kind](step);
    },
    // Away from the road: engine, tyres, wind and weather fall silent, the signals do not.
    quiet() {
      if (!ctx) return;
      for (const gain of [engineGain, tyreGain, windGain, nitroGain, rainGain, galeGain]) to(gain.gain, 0, 0.12);
    },
    update({ rpm, throttle, drift, boosting, speed }) {
      if (!ctx) return;
      const note = 38 + rpm * 150 + (boosting ? 18 : 0);
      oscillators.forEach(([osc, ratio]) => to(osc.frequency, note * ratio, 0.04));
      to(filter.frequency, 320 + rpm * 1500 + throttle * 900);
      to(engineGain.gain, 0.09 + throttle * 0.11 + rpm * 0.04, 0.08);
      to(tyreGain.gain, Math.min(0.2, drift * 0.5));
      to(windGain.gain, Math.min(0.22, (speed / 90) ** 2 * 0.3), 0.2);
      to(windFilter.frequency, 300 + speed * 14, 0.2);
      to(nitroGain.gain, boosting ? 0.13 : 0, 0.08);
      to(rainGain.gain, weather === 'rain' ? 0.07 + Math.min(0.05, speed / 1600) : 0, 0.3);
      to(galeGain.gain, weather === 'snow' ? 0.09 + Math.sin(ctx.currentTime * 0.7) * 0.035 : 0, 0.3);
      to(galeFilter.frequency, 420 + Math.sin(ctx.currentTime * 0.43) * 160, 0.4);
    },
  };
}
