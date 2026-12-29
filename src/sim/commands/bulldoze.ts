/** Clearing land. */
import { COSTS } from '../../config/costs.ts';
import { wholeBridge } from '../network.ts';
import { refuse, type Plan } from '../plan.ts';
import type { World } from '../world.ts';

export interface Area {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface Bulldoze extends Area {
  type: 'bulldoze';
}

/** The tiles of a dragged rectangle, whichever way it was dragged, cut to the map. */
export function areaTiles(world: World, a: Area): number[] {
  const tiles: number[] = [];
  const x1 = Math.min(world.width - 1, Math.max(a.x0, a.x1));
  const y1 = Math.min(world.height - 1, Math.max(a.y0, a.y1));
  for (let y = Math.max(0, Math.min(a.y0, a.y1)); y <= y1; y++)
    for (let x = Math.max(0, Math.min(a.x0, a.x1)); x <= x1; x++) tiles.push(world.index(x, y));
  return tiles;
}

export function planBulldoze(world: World, command: Bulldoze): Plan {
  const area = areaTiles(world, command);
  const tiles = new Set<number>();
  const buildings = new Set<number>();
  const kept: number[] = [];
  for (const i of area) {
    if (world.bridge[i]) for (const t of wholeBridge(world, i)) tiles.add(t);
    const id = world.buildingAt[i];
    if (id && world.buildings.get(id)!.locked) kept.push(i);
    else if (id) {
      if (!buildings.has(id)) for (const t of world.tilesOf(world.buildings.get(id)!)) tiles.add(t);
      buildings.add(id);
    } else if (world.road[i] || world.rail[i] || world.trees[i] || world.zone[i] || world.wire[i] || world.wall[i]) tiles.add(i);
  }
  if (tiles.size === 0) return refuse(kept.length ? 'Locked buildings stay. Unlock them first' : 'Nothing to clear here', area, kept);
  const list = [...tiles];
  return {
    ok: true,
    cost: list.filter((i) => world.road[i] || world.rail[i] || world.buildingAt[i]).length * COSTS.bulldoze,
    tiles: list,
    bad: kept,
    apply(edit) {
      for (const id of buildings) edit.removeBuilding(id);
      for (const i of list) for (const layer of ['road', 'bridge', 'deck', 'rail', 'junction', 'trees', 'zone', 'wire', 'wall'] as const) edit.set(layer, i, 0);
    },
  };
}
