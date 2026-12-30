import { ModelLibrary } from './assets/library.ts';
import { HOST } from './assets/root.ts';
import { DEFAULT_MAP_SIZE } from './config/terrain.ts';
import { CityView } from './render/cityView.ts';
import { buildShowcase, flatten } from './render/showcase.ts';
import { Game } from './sim/game.ts';
import { seedFromText } from './sim/rng.ts';
import { createWorld } from './sim/terrain.ts';
import { TERRAIN_TYPES, type TerrainType } from './sim/world.ts';
import { cityName } from './ui/names.ts';
import { App, savedGraphics } from './ui/app.ts';

const query = new URLSearchParams(location.search);
const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const ui = document.querySelector<HTMLElement>('#ui')!;

const loading = document.createElement('div');
loading.className = 'loading';
loading.textContent = 'Unpacking the city…';
ui.append(loading);

const library = new ModelLibrary();
await library.open();

const asked = query.get('terrain') as TerrainType | null;
const world = createWorld({
  width: Number(query.get('size')) || DEFAULT_MAP_SIZE,
  height: Number(query.get('size')) || DEFAULT_MAP_SIZE,
  seed: seedFromText(query.get('seed') ?? '7'),
  terrain: asked && TERRAIN_TYPES.includes(asked) ? asked : 'river',
});
const scene = query.get('scene');
if (scene === 'stress') flatten(world, 3, 3, 57, 57);
if (scene === 'beauty') flatten(world, 20, 30, 22, 22);
const view = new CityView(canvas, library, world);
void view.people.open();
// The address decides, then the player's own choice, then what the browser can do.
const graphics = query.get('quality') ?? savedGraphics() ?? (view.drawsInBulk ? 'high' : 'low');
if (graphics === 'low') view.setQuality('low');
let shown = 0;
if (scene === 'stress') shown = buildShowcase(view, 3, 3, 8);
if (scene === 'beauty') shown = buildShowcase(view, 20, 30, 3);

const app = new App(ui, canvas, view, new Game(world), cityName(world.seed));
if (shown) app.clock.set(0);
// A plain visit starts at the menu, with the last city on the table. Links with options go straight in.
if (HOST || !location.search) {
  app.cities.autosave = true;
  await app.cities.openFrom('auto').catch(() => {});
  app.menu.show(true);
}

let before = performance.now();
view.renderer.setAnimationLoop((now: number) => {
  const dt = Math.max(0, Math.min(0.1, (now - before) / 1000));
  before = now;
  app.frame(dt);
});
loading.classList.add('done');
setTimeout(() => loading.remove(), 700);

/** Handles for browser tests. */
Object.assign(window, {
  game: {
    view, library, app, tools: app.tools, clock: app.clock,
    get world() { return app.game.world; },
    get game() { return app.game; },
    selected: () => app.selected,
  },
});
