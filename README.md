# Desert Drive

A browser driving game: a 4x4 on a procedurally built desert coast, seen from a high angle. Pick Mountains in the lobby, or open `?world=snow`, for a snowy valley with a frozen lake. Pick Forest, or open `?world=forest`, for a muddy track through misty woods with a river and a treehouse.

    npm install
    npm run dev      # http://localhost:5199
    npm run build    # type-check and production build

**Controls:** WASD or arrows to drive, Space handbrake, R reset (Shift+R back to the start), T sandstorm, N next time of day, L lights, C camera, O settings, M mute, drag to turn the camera, scroll to zoom, P frame rate.
On a phone or tablet: left thumb steers, pedals on the right, drag to look, pinch to zoom.

## Where things are

| File | What it does |
|---|---|
| `src/world/snow.ts`, `src/world/snowland.ts` | The mountains: snow, ice and road shader, and the shape of the valley |
| `src/world/forest.ts`, `src/world/forestland.ts` | The forest: puts it all together, and the shape of the land, track and river |
| `src/world/trees.ts`, `under.ts`, `forestfloor.ts` | Trees, undergrowth and logs, and the ground shader |
| `src/world/river.ts`, `treehouse.ts`, `woodlife.ts` | Water and waterfall; treehouse and bridges; fireflies, butterflies, small birds and the owl |
| `src/fx/rain.ts`, `mist.ts` | Rain, mist and sunbeams (forest only) |
| `src/world/road.ts` | Cable poles, steel towers, cables, marker poles and signs |
| `src/world/terrain.ts` | Dune and beach heights, sand shader (ripples, damp sand, tracks, underwater colour) |
| `src/world/surf.ts` | The wave model, in GLSL for drawing and in TypeScript for the car. Change both together |
| `src/world/ocean.ts` | Water surface and foam |
| `src/world/scatter.ts` | Rocks, grass, shrubs, palms |
| `src/world/shared.ts` | Shader inputs that everything shares: light, sky, haze, wind, the car's lamps |
| `src/world/daylight.ts` | The clock: sun, moon and all sky and light colours by hour. Edit the table there to change a look |
| `src/world/sky.ts` | Draws the sky, stars and moon, and the shadows and ambient light that follow them |
| `src/car/lights.ts` | Headlights, tail and brake lights |
| `src/car/vehicle.ts` | Physics and grip tuning |
| `src/car/model.ts` | Loads a car model, paints it and adds dust |
| `src/car/cars.ts` | One entry per car: size, power, grip, lamps and credit |
| `src/world/wind.ts` | Gusts and sandstorms; everything that moves in the air reads from here |
| `src/world/birds.ts`, `tumbleweeds.ts` | Gulls, kites and tumbleweeds |
| `src/world/crabs.ts`, `dolphins.ts` | The animals: how they look, move and react to the car |
| `src/world/shape.ts` | Builds animal bodies and draws a whole group as one mesh |
| `src/world/camp.ts` | The campfire camp: tent, fire, string lights, and what the car can hit |
| `src/style.css`, `src/ui.ts` | The look of every screen; the loading sun, lobby, toolbar and controls list |
| `src/world/nightlife.ts` | Fireflies and shooting stars |
| `src/rest.ts` | The quiet view when you stop by the camp fire |
| `src/camera.ts` | The chase and bonnet cameras |
| `src/settings.ts` | The settings panel and what it remembers. What each quality level means is `LOOKS` in `src/main.ts` |
| `src/music.ts` | The quiet music, composed as it plays |
| `src/map.ts` | The small round map and the way to the camp |
| `src/touch.ts` | On-screen steering, pedals and buttons for phones and tablets |
| `src/audio.ts` | Every sound, synthesised: engine, tyres, surf, wind, fire, crickets and animals |
| `src/engine.ts` | The simulated six-cylinder engine sound |
| `tools/shrink-car.mjs` | Makes `public/models/car.glb` from the original download (kept in the git history as `patrol.glb`) |
| `src/fx/` | Tyre tracks, sand/water spray, dust devils |

## Credits

Uses [three.js](https://github.com/mrdoob/three.js) (MIT) and [Rapier](https://github.com/dimforge/rapier) (Apache-2.0).
[folio-2025](https://github.com/brunosimon/folio-2025) (MIT) was read as a reference for vehicle setup; no code or assets were copied.
The Patrol is [Nissan Patrol Y60](https://sketchfab.com/3d-models/nissan-patrol-y60-2443ad8459e144edb02b063510b1a6be) by [シRuletăシ](https://sketchfab.com/romanian_guy_0069), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changes: repainted, dust added, number plates and maker's marks removed, simplified and compressed. Keep this credit, and the one in the game, wherever the game is shared.

The other cars, both [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): [Mersedes-Benz G63 AMG](https://sketchfab.com/3d-models/mersedes-benz-g63-amg-e5e2a1d2238048a1a494b3df983c16bb) by [Black Snow](https://sketchfab.com/BlackSnow02) and [Tesla Cybertruck](https://sketchfab.com/3d-models/tesla-cybertruck-587a0833e60f465090145b139f6c1bfc) by [Sketcher](https://sketchfab.com/jnanbr07). Changes: recoloured, number plates removed, simplified and compressed.
Everything else, geometry and textures, is generated in code.

## Publishing

Every push to `main` builds the game and publishes it through `.github/workflows/publish.yml` to https://sandyhedrick.github.io/desert-drive/

## Adding a car

1. Put the downloaded model in `models-original/` (Git ignores it) and add its material rules to `tools/pack-car.mjs`.
2. Run `node tools/pack-car.mjs <name> models-original/<file>.glb public/models/<name>.glb`. This sorts the parts, cuts out the wheels and shrinks the file.
3. Describe the car in `src/car/cars.ts`: size, wheels, lamps, power, grip and credit.

The car picker lists every car in that file. Only add models whose licence allows sharing them, and credit each one here and in `cars.ts`.
