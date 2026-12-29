/** Shaping the land by hand: hills, hollows, water and woods. */
import { COSTS } from '../../config/costs.ts';
import { MAX_LEVEL, MIN_LEVEL } from '../../config/scale.ts';
import { cornerHeld } from '../grading.ts';
import { refuse, type Plan } from '../plan.ts';
import { hash01 } from '../rng.ts';
import { TREE_SPECIES, type World } from '../world.ts';
import { clearDrowned } from './road.ts';

export interface Brush {
  /** Middle tile, and how many tiles across the brush is. */
  x: number;
  y: number;
  size: number;
}

export interface ShapeLand extends Brush {
  type: 'land';
  /** Bring the ground up to a level, down to it, or both. */
  way: 'raise' | 'lower' | 'level';
  level: number;
}

export interface PlantTrees extends Brush {
  type: 'trees';
  /** 1 to TREE_SPECIES, 0 for a mix, or -1 to clear them. */
  species: number;
}

/** Tiles under a round brush, cut to the map. */
export function brushTiles(world: World, { x, y, size }: Brush): number[] {
  const tiles: number[] = [];
  const from = -Math.floor((size - 1) / 2);
  const middle = from + (size - 1) / 2;
  const reach = size <= 2 ? size : size / 2 + 0.1;
  for (let dy = from; dy < from + size; dy++)
    for (let dx = from; dx < from + size; dx++)
      if (world.inside(x + dx, y + dy) && Math.hypot(dx - middle, dy - middle) <= reach) tiles.push(world.index(x + dx, y + dy));
  return tiles;
}

/** Spreads values out over a window so that neighbours differ by at most one. */
function spread(values: Int16Array, wide: number, tall: number, sign: 1 | -1): void {
  const near = sign === 1 ? Math.min : Math.max;
  for (let y = 0; y < tall; y++)
    for (let x = 0; x < wide; x++) {
      const i = y * wide + x;
      if (x > 0) values[i] = near(values[i], values[i - 1] + sign);
      if (y > 0) values[i] = near(values[i], values[i - wide] + sign);
    }
  for (let y = tall - 1; y >= 0; y--)
    for (let x = wide - 1; x >= 0; x--) {
      const i = y * wide + x;
      if (x < wide - 1) values[i] = near(values[i], values[i + 1] + sign);
      if (y < tall - 1) values[i] = near(values[i], values[i + wide] + sign);
    }
}

/**
 * New corner levels for a brush stroke. The land round it follows in gentle steps, and ground under
 * roads and buildings never moves: the hill simply starts a little further away.
 */
export function mould(world: World, tiles: readonly number[], way: ShapeLand['way'], level: number): Map<number, number> {
  const reach = MAX_LEVEL - MIN_LEVEL + 1;
  const row = world.width + 1;
  let [x0, y0, x1, y1] = [world.width, world.height, 0, 0];
  const wanted = new Set<number>();
  for (const i of tiles) {
    const x = i % world.width;
    const y = Math.floor(i / world.width);
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x + 1);
    y1 = Math.max(y1, y + 1);
    for (const c of [y * row + x, y * row + x + 1, (y + 1) * row + x, (y + 1) * row + x + 1]) wanted.add(c);
  }
  x0 = Math.max(0, x0 - reach);
  y0 = Math.max(0, y0 - reach);
  x1 = Math.min(world.width, x1 + reach);
  y1 = Math.min(world.height, y1 + reach);
  const wide = x1 - x0 + 1;
  const tall = y1 - y0 + 1;
  const now = new Int16Array(wide * tall);
  const held = new Uint8Array(wide * tall);
  for (let y = 0; y < tall; y++)
    for (let x = 0; x < wide; x++) {
      const c = (y + y0) * row + x + x0;
      now[y * wide + x] = world.corners[c];
      held[y * wide + x] = Number(cornerHeld(world, c));
    }
  const at = (c: number): number => (Math.floor(c / row) - y0) * wide + (c % row) - x0;
  const next = now.slice();
  // Up: nothing rises above the slopes that climb from ground that must stay. The brush reaches as
  // high as those allow, and the land round it follows down from there.
  if (way !== 'lower') {
    const lid = now.map((v, i) => (held[i] ? v : 999));
    spread(lid, wide, tall, 1);
    const hill = new Int16Array(now.length).fill(-999);
    for (const c of wanted) hill[at(c)] = Math.min(level, lid[at(c)]);
    spread(hill, wide, tall, -1);
    for (let i = 0; i < next.length; i++) next[i] = Math.max(next[i], hill[i]);
  }
  // Down: the same, upside down.
  if (way !== 'raise') {
    const floor = now.map((v, i) => (held[i] ? v : -999));
    spread(floor, wide, tall, -1);
    const pit = new Int16Array(now.length).fill(999);
    for (const c of wanted) pit[at(c)] = Math.max(level, floor[at(c)]);
    spread(pit, wide, tall, 1);
    for (let i = 0; i < next.length; i++) next[i] = Math.min(next[i], pit[i]);
  }
  const changed = new Map<number, number>();
  for (let i = 0; i < next.length; i++) if (next[i] !== now[i]) changed.set((Math.floor(i / wide) + y0) * row + (i % wide) + x0, next[i]);
  return changed;
}

export function planLand(world: World, command: ShapeLand): Plan {
  const tiles = brushTiles(world, command);
  const { way } = command;
  if (command.level > MAX_LEVEL) return refuse('The hills go no higher', tiles);
  if (command.level < MIN_LEVEL) return refuse('It goes no deeper', tiles);
  const corners = mould(world, tiles, way, command.level);
  if (corners.size === 0) {
    const stuck = tiles.some((i) => world.road[i] || world.rail[i] || world.buildingAt[i]);
    return refuse(stuck ? 'Roads and buildings hold the ground here' : way === 'raise' ? 'Already this high' : way === 'lower' ? 'Already this low' : 'Already level', tiles, stuck ? tiles : []);
  }
  return {
    ok: true,
    cost: corners.size * COSTS.landPerCorner,
    tiles,
    bad: [],
    corners,
    apply(edit) {
      for (const [c, level] of corners) edit.set('corners', c, level);
      clearDrowned(world, corners.keys(), (i) => edit.set('trees', i, 0));
      for (const c of corners.keys()) {
        const cx = c % (world.width + 1);
        const cy = Math.floor(c / (world.width + 1));
        for (let y = cy - 1; y <= cy; y++) for (let x = cx - 1; x <= cx; x++) if (world.inside(x, y) && world.zone[world.index(x, y)] && world.isWater(x, y)) edit.set('zone', world.index(x, y), 0);
      }
    },
  };
}

export function planTrees(world: World, command: PlantTrees): Plan {
  const tiles = brushTiles(world, command);
  const { species, size } = command;
  const plants = new Map<number, number>();
  let room = 0;
  for (const i of tiles) {
    if (species < 0) {
      if (world.trees[i]) plants.set(i, 0);
      continue;
    }
    if (world.isWater(i % world.width, Math.floor(i / world.width)) || world.road[i] || world.rail[i] || world.buildingAt[i] || world.wall[i] || world.wire[i]) continue;
    room++;
    // A wide brush leaves clearings, so that a painted wood looks grown.
    if (size > 1 && hash01(i, 61, world.seed) > 0.72) continue;
    const kind = species || 1 + Math.floor(hash01(i, 62, world.seed) * TREE_SPECIES);
    if (world.trees[i] !== kind && !(species === 0 && world.trees[i])) plants.set(i, kind);
  }
  if (plants.size === 0) return refuse(species < 0 ? 'No trees here' : room ? 'Trees grow here already' : 'Trees need open ground', tiles, room || species < 0 ? [] : tiles);
  return {
    ok: true,
    cost: species < 0 ? 0 : plants.size * COSTS.tree,
    tiles,
    bad: [],
    apply(edit) {
      for (const [i, kind] of plants) edit.set('trees', i, kind);
    },
  };
}
