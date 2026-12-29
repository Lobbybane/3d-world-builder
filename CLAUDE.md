# 3D City Builder

Cozy low-poly sandbox city builder for the browser. TypeScript, Vite, Three.js. The full plan and
the milestone checklist are in `PLAN.md`.

## Commands
- `npm run dev` / `build` / `preview`
- `npm run typecheck`, `npm test` (Vitest), `npm run e2e -- --trace off` (Playwright, uses port 5173)
- `npm run sim:20y` plays 20 in-game years headless in both money modes
- `npm run assets:vendor` copies models from the pinned source commit, `npm run assets:lods` rebuilds the far copies
- `node scripts/shot.ts out.png "terrain=hills" 32,32,900,40` takes a screenshot (dev server must run)

## The playable link
- **End every message to the user with the link to play the game: https://claude.ai/artifact/Ya4JRVUFY6UozZzdVgGXmf** (they asked for this; the page is private to them).
- When the game changes, refresh that same page, so the link stays: `npm run build`, `node scripts/pack-page.ts <empty folder>`,
  look at it, then publish the changed files with the artifact tools and remove the old files in `assets/`.
- The page host serves no binary files and no downloads by link; `scripts/page/host.js` handles both.

## Architecture rules (do not break; `tests/architecture.test.ts` checks them)
1. `src/sim` is pure logic: no Three.js, no DOM, no clock, no `Math.random`. Fixed timestep, seeded, runs headless.
2. `src/render` reads sim state and never changes it.
3. `src/assets` holds the model library, materials and sound synthesis.
4. `src/ui` changes the city only by sending commands. Every player action is a command.
5. `src/save` turns a city into versioned JSON. When the format changes, raise `SAVE_VERSION` and add a step to `UPGRADES`.
6. `src/config` holds every balance number, and `src/config/palette.ts` every colour.

Never hardcode the map size: read it from the world.

## Assets
- Models come from adrianeyre/city-builder at the commit pinned in `scripts/vendor-assets.ts` (art CC0, code MIT). Keep `CREDITS.md` and the licence files.
- No links to other sites at runtime, no placeholders.
- 1 tile = 13 m. Model origin is the tile's north-west corner, x east, z south.
- `far.bin` and `people.bin` are gzipped; `fetchPacked` unpacks them.
- Neighbour masks: north 1, east 2, south 4, west 8.

## Working
- Strict TypeScript, no `any`, small modules, `.ts` in import paths.
- Milestones run in order without waiting for approval. Verify each one first: type check, tests, real
  player actions in Playwright, and near, mid and far screenshots that are actually looked at.
- The test browser renders in software: judge draw calls (< 300), triangles (< 1.5 M) and tick time (< 5 ms), not fps.
- Ask before adding a dependency. If something fails after two attempts, stop and explain the options.
