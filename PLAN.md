# 3D City Builder: plan

## Status
Milestones run in order without waiting for approval. Work resumes from the first unticked box.

- [x] M1 World
- [x] M2 Roads
- [x] M3 Buildings
- [x] M4 Growth
- [x] M5 Services
- [ ] M6 Traffic
- [ ] M7 Atmosphere
- [ ] M8 Sandbox

## Context
You want a cozy, low-poly sandbox city builder in the browser (TypeScript, Vite, Three.js), built in 8 approved milestones. `lobbybane/3d-world-builder` is empty apart from a README.

**Change to the original brief:** you asked to use all the assets from [`adrianeyre/city-builder`](https://github.com/adrianeyre/city-builder/blob/main/docs/ASSETS.md). This replaces the rule "everything generated in code, no external assets". Everything else in the brief stands.

**What approving this does**
1. I write `PLAN.md` (this document plus the full checklists) and `CLAUDE.md`, and commit them.
2. I build **M1 to M8 in order without waiting for approval**, as you asked. This replaces "don't start the next one until I say so". Each milestone is still tested, inspected in screenshots, fixed, committed and pushed to `claude/nifty-hamilton-pw09sz` (draft pull request) before the next begins.
3. I stop to ask only if something fails after two attempts, needs a new dependency, or would change a decision below. If the work runs past one session, it resumes from the last pushed milestone, tracked by the checklist in `PLAN.md`.

## Decisions to check
You didn't pick answers to my earlier questions, so these are my defaults. Changing one now is cheap; after M3 it isn't.

| Topic | Plan |
|---|---|
| Lot sizes | 1x1, 2x2 and 3x3, because the repo's zoned models come in those sizes |
| World edge | A thick diorama slab on a soft plain backdrop, not an endless landscape |
| Power and water | Carried by roads, limited by plant capacity. Power line models are decorative |
| Devices | Desktop mouse and keyboard. No touch layout |
| Colours | The models keep their original colours. Our palette file is built from the repo's materials, and terrain, water and UI use it too |
| Simulation | Written to your spec. Not taken from the repo, which has unlocks, bankruptcy and disasters |

## The asset library
Pinned to commit `3141c8f`. Art is CC0, code is MIT. Files are copied into our repo; nothing is linked or fetched from another site at runtime.

Measured: 1,942 manifest entries, of which only 10 use textures. The rest are flat-coloured with named materials, so each model can become one vertex-coloured mesh sharing one material, as your architecture asks. Names also tell us what glows at night (`glass*`, `custom_glow_*`).

**"At least 4 variants per size" is met by the repo's models alone:**

| Zone | Small | Medium | Tall / large |
|---|---|---|---|
| Residential | 4 (1x1 houses) | 6 (large houses, apartments) | 9 (flats, 21-38 m) |
| Commercial | 4 (shops) | 6 (mall, stores, office) | 10 (offices and tower, 26-58 m) |
| Industrial | 6 (workshops) | 5 (2x2 factories) | 7 (3x3 works, chimneys) |

**Where everything goes**

| Assets | Used for | Milestone |
|---|---|---|
| 8 trees in 4 seasons, grass colours | Terrain, tree painting, seasons | M1, M7 |
| 16 road shapes, 10 bridge types | Auto-connecting roads. Dragging a road over water makes a bridge | M2 |
| 57 zoned buildings, zone tints | Growth and hand placement | M3, M4 |
| 380 tool icon files | Toolbar | M3 |
| 151 other buildings (power, water, police, fire, health, education, parks, leisure, landmarks, transport) | All placeable by hand from the first second. Simulation effects arrive in M5 | M3, M5 |
| Signals, roundabouts, crossings, street lights, motorways, rail, stations, level crossings | Roads and transport | M6 |
| 356 vehicles, including trains, aircraft and emergency vehicles | Traffic, parked cars, airport, services | M6 |
| Moving ride parts, smoke, flame and glint effects, power lines, flood walls | Animation, fires, decoration | M7, M8 |
| Its Web Audio sound code (MIT) | Adapted, with the licence notice kept | M7 |

**Not used, and why**
- 333 MB of isometric sprites: flat pictures of these same 3D models.
- Most of the 158 MB people library: about 28,000 triangles per dressed person, made for street-level close-ups. I bake about 36 dressed pedestrians from all 12 figures instead.
- 37 tunnel and rock-face pieces: they need underground roads, which your brief doesn't include.

**Still made in code:** terrain, water, sky, clouds, rain and snow, ghosts, overlays and construction animation. The parts kit (walls, roofs, windows) is dropped because the models replace it. In `/gallery`, the seed slider picks the model, mirroring, and wall and roof paint chosen from the repo's own colours.

**Cost:** about 205 MB of model files added to your git repo, in stages. The game loads the common models first and fetches the others on first use.

## Stack (checked today)
- three 0.188.0, @types/three 0.188.0, Vite 8.4.6, TypeScript 7.1.2, Vitest 5.1.2.
- @playwright/test **1.63.0**, not the latest 1.66.1, because it matches the browser installed here.
- No other dependencies. Three.js already includes the GLB loader, mesh decompressor and mesh simplifier.
- `WebGLRenderer`, not WebGPU: WebGPU isn't available in the test browser or in Firefox. Release 188 also removed its WebGL ambient-occlusion passes, so soft contact shading is baked into vertex colours.
- `PCFShadowMap`, which is now the soft one (`PCFSoftShadowMap` is gone), and `Timer` instead of the deprecated `Clock`.

## Architecture
```
src/config/   balance numbers, building catalogue, palette
src/sim/      world, commands, tick, rng, systems/   (no Three.js, no DOM)
src/assets/   model library, material, gallery catalogue, sound synthesis
src/render/   terrain, water, sky, batches, camera, traffic view, overlays
src/ui/       HTML/CSS: top bar, toolbar, panels; sends commands only
src/save/     versioned snapshots, IndexedDB slots, export/import
scripts/      vendor-assets, build-far-lods, simulate-20-years
tests/ e2e/   Vitest, Playwright
gallery.html
```
An automated test fails if `src/sim` imports Three.js or the DOM, or if `src/render` imports sim commands.

### Data structures
- **World:** `width`, `height`, `seed`, `tick`, `settings`, `money`, RNG state. Map size is always read from here.
- **Tile layers:** one typed array per property (water, trees, zone, road type, building id, land value, pollution, noise, crime, traffic, coverage per service). Heights are whole-number levels at tile **corners**, with neighbours at most 1 apart.
- **Building:** id, model id, origin, size, rotation, paint seed, level, residents or jobs, condition, flags (`placedByHand`, `locked`, `abandoned`), and the reasons it is thriving or struggling. The info panel shows those same reasons.
- **Command:** plain data such as `{type:'placeRoad', path}`. `validate()` returns ok, cost or a reason (this feeds the ghost preview). `apply()` returns a patch of before and after values.
- **Undo:** reverses the player's edits, not time. It skips tiles that have since changed for another reason, refunds money, and removes buildings that grew on a zone being undone.
- **Render sync:** the sim marks changed tiles and buildings, and the renderer updates only those.

### Simulation
- 1 tick = 1 day. At 1x that is 2.5 ticks a second: a month is 12 s, and 20 years at 4x take about 12 minutes. The visual day/night cycle runs on its own clock (about 6 minutes), so the city doesn't flicker.
- Whole-number state and seeded random numbers only, so the same seed and commands always give the same city.
- Slow systems are spread across the month to stay under 5 ms per tick.
- **Growth:** a lot needs a zone, a connected road on one edge, demand, and power and water if those are on. Neighbouring lots merge into 2x2 and 3x3 as land value rises. Neglect leads to abandonment, which recovers when the cause is fixed.
- **Services:** coverage spreads along roads and fades with distance.
- **Traffic:** shortest paths from homes to jobs and shops, slowed by congestion, added up per road tile. A few origins are processed per tick. Visible cars are a sample, capped at about 250.
- **Budget mode:** loans are always available, and debt reduces services gradually, so the city can always recover.

### Rendering and performance
- **Batching:** `BatchedMesh` per asset group (buildings, trees, roads, vehicles). It skips off-screen objects in both the main and shadow passes, and counts as one draw call where `WEBGL_multi_draw` exists.
- **Three detail levels:** full model close up, the repo's lighter copy at mid distance, and a very light far copy (about 500 triangles) that we generate. This is essential: an estimated 800 buildings at the repo's lighter level is about 3 million triangles, doubled by shadows. Target: at most 1.5 million on screen.
- **Slopes:** roads tilt with the ground through their placement matrix. Buildings level their lot automatically.
- **Look:** warm key light, cool sky fill, baked contact shading, soft shadows, slight long-lens perspective for the miniature feel.

### Backdrop and weather, matched to the models
The goal is that sky, water, ground and weather look made by the same hand as the buildings. The repo's art guide describes the models as a "stylised diorama" with one warm key light and a cool sky fill, so we start from its own settings and tune by eye.

- **Same light:** `NeutralToneMapping` at about 0.82 exposure (keeps the models' colours true), warm sun `#fff1dc` at 45 degrees, cool sky fill, and reflections of our own sky on glass and water.
- **Same colours:** grass, soil, sand, stone, water and snow use the repo's material colours, so model lawns blend into the terrain with no visible square around each building.
- **Same shapes:** clouds, rocks, waves and the slab's soil layers are chunky and smooth-shaded like the repo's trees. No photographic textures, noisy grain or thin wispy clouds.
- **Backdrop:** a soft gradient dome with a gentle horizon glow. The slab rests on a matching surface with a soft contact shadow. Colours move smoothly through dawn, day, dusk and night, and are never flat grey or pure black.
- **Weather affects the whole scene, not just particles:**

| Weather | What changes |
|---|---|
| Clear | Warm sun, crisp soft shadows, a few chunky clouds with drifting shadows |
| Cloudy | More cloud, softer and cooler light, weaker shadows |
| Rain | Short chunky streaks over the slab, darker shinier roads and roofs, ripples on water, lit windows |
| Snow | Slow round flakes; snow builds up on roofs, lawns, trees and ground together. The repo's own winter leaves model lawns green, which we fix by snow-tinting upward faces in the shared material |
| Fog | Tinted to match the backdrop, thicker low down, never hiding the city |

- **Built early:** backdrop, light and colour matching are done in M1 with real models in the scene, not left to M7. M7 adds the weather and time of day.
- **Check:** a fixed "beauty" scene with buildings, trees, roads and water is captured at every weather, time of day and season, at near, mid and far zoom. I compare it side by side with the repo's own renders and fix mismatches in colour, contrast or shadow before moving on.

## Risks
| Risk | Response |
|---|---|
| Models too heavy for normal laptops | Prove the detail levels in M1 with trees and a stress scene of 800 buildings, before anything depends on them |
| Firefox lacks `WEBGL_multi_draw`, so batches become many draw calls there | Keep batching behind one interface with an instanced fallback. I can only test Chromium here, so I'll need you to check Firefox and Safari |
| Generated far copies look broken | Check each in `/gallery`; use the repo's lighter copy for any that fail |
| Too many colours for a "tight palette" (the library has about 1,400, mostly on vehicles) | Judge it in `/gallery` at M3. Remapping by material name is possible if you want it tighter |
| Model lawns flicker against our terrain | Lower the terrain slightly under lots and roads |
| 151 special buildings unbalance the game | Group them into classes with shared effects, all in `src/config` |
| Repo size | Vendor in stages, never the sprites or the full wardrobe |

## Milestones
Every milestone also needs: type checks and tests passing, real player actions run in Playwright, near/mid/far screenshots that I inspect and fix, draw calls and tick time reported, and a commit. I then report what works, what doesn't, how to try it, and three ideas.

- **M1 World:** project setup; asset vendoring script with licence and credits; model loader; far-copy generator; stress scene. Seeded terrain (flat, hills, islands, river), water, trees, backdrop, lighting and diorama edge, colour-matched against real models in the beauty scene. Camera (pan, zoom to cursor, rotate, WASD, Q/E, limits). Tile selection. F3 panel.
- **M2 Roads:** command system and undo; drag-to-draw with ghost and reasons; automatic straight, corner, T, cross and end pieces; slopes; bridges; bulldoze.
- **M3 Buildings:** vendor all buildings; `/gallery` with turntable, seed slider, detail level and night switches; catalogue with icons; place, rotate and pick a variant for all 208 models; construction animation.
- **M4 Growth:** zoning, lot merging, demand, population, abandonment, unlimited and budget money, loans, speed controls. The 20-year headless script starts here.
- **M5 Services:** power, water, police, fire, health, education, parks, pollution, crime, land value, overlays, building info panel.
- **M6 Traffic:** trips and congestion, cars, pedestrians, junction pieces, motorways with higher capacity, rail with moving trains, stations that take some trips off the road.
- **M7 Atmosphere:** day/night, glowing windows and street lights, all five weather types and four seasons checked in the beauty scene, smoke and fire, rides that move, sound.
- **M8 Sandbox:** New City screen, settings panel, raise/lower land, paint water and trees, lock buildings, photo mode, autosave, 3 slots, export/import with a save version, main menu, optional help, budget balance pass.

Rail, motorways, leisure venues and landmarks go beyond the original brief. They're included because you asked for all the assets, and they're kept simple so they don't delay the core loop.

## CLAUDE.md will contain
- Commands: `dev`, `build`, `typecheck`, `test`, `e2e`, `sim:20y`, `assets:vendor`, `assets:lods`.
- The five architecture rules; no hardcoded map size; no `Math.random`, dates or DOM in `src/sim`; balance numbers only in `src/config`.
- Asset rules: only vendored files from the pinned commit, no runtime links, no placeholders, keep the credits and licence files.
- Style: strict TypeScript, no `any`, small modules, colours only from the palette file.
- Milestones run in order without waiting for approval, each verified and pushed first. Ask before adding a dependency, and stop after two failed attempts.

## Verification
- **Vitest:** same seed and commands give an identical world hash; undo restores the exact state; saves survive a round trip and old versions load; road shapes for all 16 neighbour cases; growth and abandonment rules; every catalogue entry has a file and matching footprint; tick time at 64x64 and 128x128.
- **Playwright:** drives the real UI with mouse and keyboard, fails on console errors, and takes near, mid and far screenshots. The test browser renders in software, so I judge draw calls, triangles and tick time, not fps.
- **20-year script:** reports population, money and abandoned buildings in both money modes and fails outside agreed limits.
- **M1 pass mark:** all four terrain types look right, the camera can't get lost, and the 800-building stress scene stays under 300 draw calls and 1.5 million triangles.
