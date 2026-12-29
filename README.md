# Apex Rush

A 3D street-racing game that runs in the browser. Drive a supercar through 50 levels on three maps
(Sunset Coast, Frost Pass in the snow, Monsoon Ridge in the rain) against AI rivals and traffic,
with drift, near-miss and overtake style points, nitro and paint choices.

Built with [three.js](https://threejs.org/) and bundled by esbuild into one self-contained `dist/index.html`.
Rendering: PBR materials, HDRI lighting, soft shadows, planar reflections on water and wet road,
volumetric mist, particles and colour grading.

## Controls

| Key | Action |
| --- | --- |
| W A S D / arrows | Drive |
| Space | Drift |
| Shift | Nitro |
| C | Change camera |
| R | Reset car |
| M | Sound |
| P / Esc | Pause |

Phones and tablets get on-screen buttons.

## Build and test

```
npm install
npm test          # unit tests (node --test)
npm run build     # writes dist/index.html
```

Open `dist/index.html` in Chrome, Edge or Firefox. Add `?debug` to the address to expose `window.apex` for testing.

`tools/` holds the scripts that prepared the art in `assets/` (`npm run` is not needed for these; the baked files are committed).
Project notes are in `docs/`.

## Credits

- Car model "Car Concept" by Eric Chadwick, © 2024 Darmstadt Graphics Group GmbH, licensed
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (from a CC0 model by Unity Fan), modified.
- Textures, HDRIs and rock models: [Poly Haven](https://polyhaven.com/) (CC0).
