// The three places to race. Each is its own road; `hold` is how well tyres grip it (1 is dry tarmac);
// `par` is a very good driver's flying lap in seconds, which the time limits are set from.
import { COAST_POINTS } from './track.js';

export const MAPS = [
  { id: 'coast', name: 'Sunset Coast', hold: 1, par: 46.3, points: COAST_POINTS },
  // A mountain pass with hairpins: [x, z, height].
  { id: 'snow', name: 'Frost Pass', hold: 0.76, par: 66.3, points: [
    [430, -330, 6], [432, -80, 7], [430, 170, 10], [370, 340, 14], [225, 385, 18], [140, 285, 20], [50, 235, 22], [-55, 300, 25],
    [-70, 425, 28], [-190, 505, 30], [-365, 465, 28], [-475, 330, 24], [-405, 190, 20], [-255, 130, 16], [-260, -10, 14],
    [-420, -65, 14], [-520, -205, 16], [-440, -355, 14], [-285, -335, 12], [-150, -230, 10], [-15, -265, 9], [50, -405, 8],
    [190, -500, 7], [355, -470, 6],
  ] },
  // Long sweeps and a chicane round a lake.
  { id: 'rain', name: 'Monsoon Ridge', hold: 0.87, par: 56.4, points: [
    [-460, -360, 5], [-462, -110, 6], [-458, 140, 8], [-420, 345, 10], [-290, 465, 13], [-95, 470, 15], [40, 385, 16],
    [180, 420, 18], [325, 500, 17], [465, 425, 14], [505, 260, 12], [405, 125, 11], [255, 120, 10], [165, 0, 9],
    [235, -130, 8], [420, -135, 8], [520, -270, 7], [445, -440, 6], [265, -505, 6], [85, -405, 6], [-80, -400, 5],
    [-215, -495, 5], [-380, -500, 5],
  ] },
];

export const mapById = (id) => MAPS.find((m) => m.id === id) ?? MAPS[0];
