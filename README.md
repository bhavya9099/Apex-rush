# Apex Rush

A 3D street-racing game that runs in the browser: no download, no install.

![Apex Rush gameplay](media/apex-rush-demo.gif)

**[Play it on itch.io](https://bhavya9099.itch.io/apex-rush)** · [Full-quality gameplay video](media/apex-rush-gameplay.webm)

Drive a supercar through **50 levels** on three maps (Sunset Coast, Frost Pass in the snow, Monsoon Ridge in the rain)
against AI rivals and traffic. Earn stars, chain drift, near-miss and overtake style points, and burn nitro.

| Sunset Coast | Frost Pass | Monsoon Ridge |
| --- | --- | --- |
| ![Coast](media/coast.jpg) | ![Snow](media/snow.jpg) | ![Rain](media/rain.jpg) |

## Features

- 50 levels in four tiers (Rookie, Street, Pro, Elite) with races, knockouts, time limits, crash limits, no-nitro rules and bosses
- AI rivals and live traffic, wet and snowy roads that change how the car grips
- Stunt scoring: drift, near miss, overtake and speed bonuses
- Phone and tablet touch controls, keyboard, and a pause menu
- Rendering with [three.js](https://threejs.org/): PBR materials, HDRI lighting, soft shadows, planar reflections on water and wet road,
  volumetric mist and light shafts, particles, and colour grading
- Adaptive quality: the game lowers its own detail if the frame rate drops
- Ships as one self-contained `index.html` (about 14 MB)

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

## License

The game's own code is released under the [MIT License](LICENSE).
The third-party art listed under Credits keeps its own licence (CC BY 4.0 for the car, CC0 for the Poly Haven files),
so the MIT licence does not cover it.
