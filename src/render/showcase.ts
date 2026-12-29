/** Fixed scenes for judging the art and the frame cost. Opened with ?scene=beauty or ?scene=stress. */
import { Matrix4 } from 'three';
import { TILE } from '../config/scale.ts';
import { hash } from '../sim/rng.ts';
import type { World } from '../sim/world.ts';
import type { CityView } from './cityView.ts';
import { groundHeight } from './ground.ts';

function put(view: CityView, batch: ReturnType<CityView['addBatch']>, id: string, x: number, y: number, quarter = 0): void {
  const [w, h] = view.library.entry(id).footprint;
  const middle = new Matrix4().makeTranslation((x + w / 2) * TILE, groundHeight(view.world, (x + w / 2) * TILE, (y + h / 2) * TILE), (y + h / 2) * TILE);
  const matrix = middle.multiply(new Matrix4().makeRotationY((quarter * Math.PI) / 2)).multiply(new Matrix4().makeTranslation((-w * TILE) / 2, 0, (-h * TILE) / 2));
  batch.add(id, matrix);
}

/** Levels the ground and clears trees over a block. */
export function flatten(world: World, x0: number, y0: number, w: number, h: number, level = 1): void {
  for (let y = y0; y <= y0 + h; y++) for (let x = x0; x <= x0 + w; x++) world.corners[world.cornerIndex(x, y)] = level;
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) world.trees[world.index(x, y)] = 0;
}

/** A street grid filled with the vendored buildings: blocks of 6 x 6 tiles between roads. */
export function buildShowcase(view: CityView, x0: number, y0: number, blocks: number): number {
  const { library } = view;
  const zoned = Object.keys(library.entries).filter((id) => /^buildings\/(house|apartments|flats|shop|office|offices|mall|tower|workshop|factory|works)_/.test(id));
  const bySize = (s: number): string[] => zoned.filter((id) => library.entry(id).footprint[0] === s);
  const sizes = { 1: bySize(1), 2: bySize(2), 3: bySize(3) } as const;
  const buildings = view.addBatch({ name: 'show-buildings', full: 330, mid: 120, budget: 700_000 });
  const roads = view.addBatch({ name: 'show-roads', full: 150, mid: 1e9, budget: 200_000, castShadow: false });
  const span = blocks * 7;
  let count = 0;
  for (let y = 0; y <= span; y++)
    for (let x = 0; x <= span; x++) {
      const alongX = y % 7 === 0;
      const alongY = x % 7 === 0;
      if (!alongX && !alongY) continue;
      let mask = 0;
      if (alongY && y > 0) mask |= 1;
      if (alongX && x < span) mask |= 2;
      if (alongY && y < span) mask |= 4;
      if (alongX && x > 0) mask |= 8;
      put(view, roads, `roads/road_l1_1x1_m${String(mask).padStart(2, '0')}`, x0 + x, y0 + y);
    }
  for (let by = 0; by < blocks; by++)
    for (let bx = 0; bx < blocks; bx++) {
      const size = ([1, 2, 3, 1, 2] as const)[hash(bx, by, 5) % 5];
      for (let y = 0; y < 6; y += size)
        for (let x = 0; x < 6; x += size) {
          if (size === 1 && x > 0 && x < 5 && y > 0 && y < 5) continue;
          const list = sizes[size];
          put(view, buildings, list[hash(bx * 6 + x, by * 6 + y, 9) % list.length], x0 + bx * 7 + 1 + x, y0 + by * 7 + 1 + y);
          count++;
        }
    }
  return count;
}
