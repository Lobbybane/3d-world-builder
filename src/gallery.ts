/** Every model on a turntable, for judging the art. Open /gallery. */
import { Color, Matrix4, OrthographicCamera, Vector3 } from 'three';
import { ModelLibrary, type Detail } from './assets/library.ts';
import { sceneUniforms } from './assets/material.ts';
import { SKY } from './config/palette.ts';
import { LEVEL, TILE } from './config/scale.ts';
import { CityView } from './render/cityView.ts';
import { CameraInput } from './render/input.ts';
import type { ModelBatch } from './render/modelBatch.ts';
import { paintFor } from './render/paint.ts';
import { World } from './sim/world.ts';
import { button, el } from './ui/dom.ts';

const query = new URLSearchParams(location.search);
const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const ui = document.querySelector<HTMLElement>('#ui')!;
const library = new ModelLibrary();
await library.open();

function table(size: number): World {
  const world = new World({ width: size, height: size, seed: 1, terrain: 'flat' });
  world.corners.fill(1);
  return world;
}

const view = new CityView(canvas, library, table(8), { alpha: query.has('icons') });
const ids = Object.keys(library.entries).sort();
const families = [...new Set(ids.map((id) => id.split('/')[0]))];

const state = { id: query.get('model') ?? 'buildings/house_l1_1x1_a', seed: 1, detail: -1 as Detail | -1, night: query.has('night'), spin: !query.has('still'), sheet: query.get('sheet') ?? '' };
let shown: { batch: ModelBatch; handle: number; x: number; z: number; w: number; h: number }[] = [];
let angle = 0;
const batches = ([0, 1, 2] as Detail[]).map((d) =>
  view.addBatch({ name: `detail-${d}`, full: d === 0 ? 0 : 1e9, mid: d === 1 ? 0 : 1e9, budget: 1e9 }),
);
const auto = view.addBatch({ name: 'auto', full: 330, mid: 120, budget: 1e9 });

const title = el('h1');
const facts = el('p', { class: 'facts' });

function show(): void {
  for (const batch of [...batches, auto]) batch.removeAll();
  shown = [];
  const list = state.sheet ? ids.filter((id) => new RegExp(state.sheet).test(id)) : [state.id];
  const cell = Math.max(...list.map((id) => Math.max(...library.entry(id).footprint))) + (state.sheet ? 0.4 : 4);
  const columns = Math.min(list.length, Math.ceil(Math.sqrt(list.length * 1.6)));
  const size = Math.max(6, Math.ceil(Math.max(columns, Math.ceil(list.length / columns)) * cell));
  view.setWorld(table(size));
  const rows = Math.ceil(list.length / columns);
  list.forEach((id, k) => {
    const [w, h] = library.entry(id).footprint;
    const x = (size / 2 + ((k % columns) - (columns - 1) / 2) * cell) * TILE;
    const z = (size / 2 + (Math.floor(k / columns) - (rows - 1) / 2) * cell) * TILE;
    const batch = state.detail < 0 ? auto : batches[state.detail];
    shown.push({ batch, handle: batch.add(id, new Matrix4(), paintFor(state.seed)), x, z, w: w * TILE, h: h * TILE });
  });
  const entry = library.entry(list[0]);
  title.textContent = state.sheet ? `${list.length} models` : state.id.split('/')[1].replace(/_l\d.*$/, '').replace(/[-_]/g, ' ');
  facts.textContent = state.sheet
    ? list.map((id) => id.split('/')[1]).join(', ')
    : `${entry.footprint.join(' × ')} tiles, ${(entry.bounds[1][1] - entry.bounds[0][1]).toFixed(1)} m tall. Triangles: ${entry.triangles.toLocaleString('en')} full, ${(entry.lodTriangles ?? entry.triangles).toLocaleString('en')} mid, ${library.getFar(state.id).triangles.toLocaleString('en')} far`;
  const tall = entry.bounds[1][1] - entry.bounds[0][1];
  view.rig.lookAt((size * TILE) / 2, (size * TILE) / 2, state.sheet ? size * TILE * 1.75 : Math.max(60, Math.max(...entry.footprint) * TILE * 3.4, tall * 4.2), 0);
  view.rig.settle();
}

function light(): void {
  view.backdrop.apply(state.night ? SKY.night : SKY.day, state.night ? 1 : 0);
  view.backdrop.refreshReflections();
  sceneUniforms.uNight.value = state.night ? 1 : 0;
}

const filter = el('input', { attr: { type: 'search', placeholder: 'Find a model', 'aria-label': 'Find a model' } });
const list = el('div', { class: 'model-list' });
function drawList(): void {
  const words = filter.value.toLowerCase().split(/\s+/).filter(Boolean);
  list.replaceChildren(
    ...families.flatMap((family) => {
      const found = ids.filter((id) => id.startsWith(`${family}/`) && words.every((w) => id.includes(w)));
      if (!found.length) return [];
      return [
        el(
          'details',
          { attr: words.length || state.id.startsWith(`${family}/`) ? { open: '' } : {} },
          el('summary', { text: `${family} (${found.length})` }),
          ...found.map((id) =>
            button({ text: id.split('/')[1], attr: { 'aria-pressed': String(id === state.id) }, on: { click: () => { state.id = id; state.sheet = ''; show(); drawList(); } } }),
          ),
        ),
      ];
    }),
  );
}
filter.addEventListener('input', drawList);

const seed = el('input', { attr: { type: 'range', min: '1', max: '40', value: '1', id: 'seed' }, data: { testid: 'seed' } });
const seedOut = el('output', { text: '1' });
seed.addEventListener('input', () => {
  state.seed = Number(seed.value);
  seedOut.textContent = seed.value;
  for (const s of shown) s.batch.setTint(s.handle, paintFor(state.seed));
});
const detail = el('select', { attr: { id: 'detail' }, data: { testid: 'detail' } }, ...['By distance', 'Full', 'Mid', 'Far'].map((t, k) => el('option', { text: t, attr: { value: String(k - 1) } })));
detail.addEventListener('change', () => {
  state.detail = Number(detail.value) as Detail | -1;
  show();
});
const check = (label: string, on: boolean, change: (on: boolean) => void): HTMLElement => {
  const box = el('input', { attr: { type: 'checkbox', ...(on ? { checked: '' } : {}) } });
  box.addEventListener('change', () => change(box.checked));
  return el('label', { class: 'check' }, box, label);
};
ui.append(
  el('aside', { class: 'panel gallery-list' }, el('a', { text: 'Back to the city', attr: { href: '../' } }), filter, list),
  el(
    'section',
    { class: 'panel gallery-info' },
    title,
    facts,
    el('label', { attr: { for: 'seed' } }, 'Seed ', seedOut),
    seed,
    el('label', { text: 'Detail', attr: { for: 'detail' } }),
    detail,
    check('Night', state.night, (on) => { state.night = on; light(); }),
    check('Turn', state.spin, (on) => (state.spin = on)),
  ),
);
if (query.has('bare')) ui.hidden = true;

const input = new CameraInput(canvas, view, { active: () => false, down() {}, move() {}, up() {}, click() {}, leave() {} });
window.addEventListener('resize', () => view.resize());
light();
show();
drawList();

let before = performance.now();
view.renderer.setAnimationLoop((now: number) => {
  const dt = Math.max(0, Math.min(0.1, (now - before) / 1000));
  before = now;
  if (state.spin) angle += dt * 0.5;
  const turn = new Matrix4().makeRotationY(angle);
  for (const s of shown)
    s.batch.move(s.handle, new Matrix4().makeTranslation(s.x, LEVEL + 0.02, s.z).multiply(turn).multiply(new Matrix4().makeTranslation(-s.w / 2, 0, -s.h / 2)));
  input.update(dt);
  view.render(dt);
});

/** A toolbar icon of a model, seen from the south-east like the rest of the set. */
async function drawIcon(id: string, size: number): Promise<string> {
  view.renderer.setAnimationLoop(null);
  state.id = id;
  state.seed = 1;
  show();
  await library.load(id, 0);
  const { w, h, x, z } = shown[0];
  shown[0].batch.move(shown[0].handle, new Matrix4().makeTranslation(x - w / 2, LEVEL, z - h / 2));
  view.updateDetail();
  view.terrain.group.visible = false;
  view.backdrop.hide();
  const bounds = library.bounds(id);
  const tall = bounds.max.y;
  const camera = new OrthographicCamera();
  camera.position.set(x + 200, LEVEL + tall / 2 + 163, z + 200);
  camera.lookAt(x, LEVEL + tall / 2, z);
  const across = ((w + h) / 2) * Math.SQRT2;
  const high = across * 0.5 + tall * 0.866;
  const half = (Math.max(across, high) / 2) * 1.06;
  Object.assign(camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 800 });
  camera.updateProjectionMatrix();
  view.renderer.setPixelRatio(1);
  view.renderer.setSize(size, size, false);
  view.backdrop.follow(camera.position, new Vector3(x, 0, z), 120);
  view.renderer.setClearColor(new Color(0), 0);
  view.renderer.render(view.scene, camera);
  return canvas.toDataURL('image/png');
}
Object.assign(window, { game: { view, library, state, show, drawIcon } });
