import { ModelLibrary } from './assets/library.ts';
import { DEFAULT_MAP_SIZE } from './config/terrain.ts';
import { CityView } from './render/cityView.ts';
import { CameraInput, type ToolPointer } from './render/input.ts';
import { buildShowcase, flatten } from './render/showcase.ts';
import { seedFromText } from './sim/rng.ts';
import { createWorld } from './sim/terrain.ts';
import { TERRAIN_TYPES, type TerrainType } from './sim/world.ts';
import { DebugPanel } from './ui/debugPanel.ts';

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
let shown = 0;
if (scene === 'stress') shown = buildShowcase(view, 3, 3, 8);
if (scene === 'beauty') shown = buildShowcase(view, 20, 30, 3);

let selected: { x: number; y: number } | null = null;
const pointer: ToolPointer = {
  active: () => false,
  down: () => {},
  move: (x, y, dragging) => {
    if (!dragging) view.setHover(view.tileUnder(x, y));
  },
  up: () => {},
  click: (x, y) => {
    selected = view.tileUnder(x, y);
  },
  leave: () => view.setHover(null),
};
const input = new CameraInput(canvas, view, pointer);
const debug = new DebugPanel(ui);
window.addEventListener('resize', () => view.resize());

let before = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.1, (now - before) / 1000);
  before = now;
  input.update(dt);
  view.sync();
  view.render(dt);
  debug.frame(dt, { ...view.stats, tickMs: 0, extra: shown ? `shown      ${shown}` : undefined });
}
view.renderer.setAnimationLoop(frame);
loading.classList.add('done');
setTimeout(() => loading.remove(), 700);

/** Handles for browser tests. */
Object.assign(window, { game: { view, world, library, selected: () => selected } });
