// How each map looks: its sky and light, ground, road, water, trees, mountains and weather.
export const THEMES = {
  coast: {
    sun: { elevation: 13, bearing: 68, colour: [1, 0.73, 0.46], intensity: 6 },     // bearing from +z toward +x, where the sea is
    skyGain: 1.3, hazeGain: 0.9, fog: 0.0006, exposure: 0.9, environment: 1, bounce: [0.24, 0.2, 0.17],
    outside: 'sea', lighthouse: true, road: 'dry',
    ground: { grass: 'grass', dry: 'dry', cliff: 'cliff', sand: 'sand', tint: [1, 1, 1], gain: 1.5, macro: [0.62, 2.6], patchy: 1 },
    verge: { texture: 'gravel', colour: 1, roughness: 1 },
    water: { colour: [0.05, 0.2, 0.24], metalness: 0.6, roughness: 0.24, ripple: 0.13 },
    trees: { conifer: 1, broadleaf: 1, bush: 1, snow: 0, glow: 1, tint: [1, 1, 1] },
    tufts: { amount: 1, colour: [3.4, 2.9, 1.8] },
    mountains: { snow: 0, mist: 0.00034 },
    weather: null,
    air: 'leaves',                                            // leaves and pollen adrift
    soft: 3.5,                                                // how far shadow edges are blurred, in shadow-map texels
    mirror: { of: 'water', strength: 0.9, ripple: 0.14, smear: 0.05 },
    // Low haze (thick near road level, thinning upward), lit gold toward the sun, with shafts of light through the trees.
    mist: { density: 0.0015, falloff: 0.1, depth: 2.5, colour: [0.46, 0.53, 0.66], sun: [0.8, 0.5, 0.24], patches: 0.8, rays: 0.4, flare: 0.5 },
    grade: { lift: [-0.004, 0.004, 0.016], gain: [1.05, 1.0, 0.94], grain: 0.022 },
  },
  snow: {
    sun: { elevation: 19, bearing: 40, colour: [1, 0.9, 0.8], intensity: 2.4 },
    skyGain: 1.1, hazeGain: 0.95, fog: 0.0016, exposure: 0.8, environment: 0.9, bounce: [0.5, 0.54, 0.6],
    outside: 'hills', lighthouse: false, road: 'snow',
    ground: { grass: 'snow', dry: 'snow', cliff: 'cliff', sand: 'snow', tint: [0.9, 0.94, 1], gain: 0.9, macro: [0.9, 0.2], patchy: 0.2 },
    verge: { texture: 'snow', colour: 0.85, roughness: 0.8 },
    water: { colour: [0.36, 0.48, 0.6], metalness: 0.3, roughness: 0.2, ripple: 0.025 },     // a frozen lake
    trees: { conifer: 1.25, broadleaf: 0, bush: 0.3, snow: 1, glow: 0, tint: [0.75, 0.85, 0.9] },
    tufts: { amount: 0.16, colour: [2.6, 2.3, 1.8] },
    mountains: { snow: 1, mist: 0.0005 },
    weather: 'snow',
    soft: 4.5,
    mirror: { of: 'road', strength: 0.55, ripple: 0.1, smear: 0.06 },
    mist: { density: 0.0022, falloff: 0.14, depth: 2, colour: [0.5, 0.59, 0.76], sun: [0.4, 0.33, 0.26], patches: 1, rays: 0.25, flare: 0.25 },
    grade: { lift: [-0.006, 0.002, 0.018], gain: [0.98, 1.0, 1.04], grain: 0.02 },
  },
  rain: {
    sun: { elevation: 34, bearing: -30, colour: [0.8, 0.85, 0.96], intensity: 1.2 },
    skyGain: 0.8, hazeGain: 0.72, fog: 0.0021, exposure: 0.86, environment: 1.1, bounce: [0.11, 0.12, 0.12],
    outside: 'sea', lighthouse: false, road: 'wet',
    ground: { grass: 'grass', dry: 'grass', cliff: 'cliff', sand: 'sand', tint: [0.55, 0.74, 0.55], gain: 1.35, macro: [0.62, 2.6], patchy: 1 },
    verge: { texture: 'gravel', colour: 0.45, roughness: 0.45 },
    water: { colour: [0.05, 0.09, 0.1], metalness: 0.6, roughness: 0.16, ripple: 0.09 },
    trees: { conifer: 0.7, broadleaf: 1.5, bush: 1.4, snow: 0, glow: 0.1, tint: [0.52, 0.7, 0.66] },
    tufts: { amount: 1.2, colour: [1.4, 2.0, 1.1] },
    mountains: { snow: 0, mist: 0.0008 },
    weather: 'rain',
    soft: 7,
    mirror: { of: 'road', strength: 1, ripple: 0.09, smear: 0.09 },
    mist: { density: 0.0046, falloff: 0.075, depth: 2, colour: [0.19, 0.235, 0.27], sun: [0.06, 0.07, 0.09], patches: 1.1, rays: 0, flare: 0 },
    grade: { lift: [-0.01, 0.006, 0.014], gain: [0.96, 1.0, 1.02], grain: 0.028 },
  },
};
