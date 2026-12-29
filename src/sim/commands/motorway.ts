/** Laying motorways: two tiles wide, fast, and joined only by streets that run straight into them. */
import { COSTS } from '../../config/costs.ts';
import { refuse, type Plan } from '../plan.ts';
import { Road, type World } from '../world.ts';
import { axisBetween, clearDrowned, gradeSteps } from './road.ts';

export interface PlaceMotorway {
  type: 'motorway';
  /** Neighbouring tiles along the north or west carriageway; the other one is laid beside it. */
  path: number[];
}

export function planMotorway(world: World, { path }: PlaceMotorway): Plan {
  if (path.length === 0) return refuse('Drag across the land to draw a motorway', []);
  // Every step covers a square of two by two, which makes straights and corners alike.
  const steps = new Map<number, Set<number>>();
  let outside = false;
  path.forEach((i, k) => {
    const x = i % world.width;
    const y = Math.floor(i / world.width);
    const axes = [k > 0 ? axisBetween(world, path[k - 1], i) : -1, k + 1 < path.length ? axisBetween(world, i, path[k + 1]) : -1].filter((a) => a >= 0);
    for (const [tx, ty] of [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]]) {
      if (!world.inside(tx, ty)) {
        outside = true;
        continue;
      }
      const t = world.index(tx, ty);
      if (!steps.has(t)) steps.set(t, new Set());
      for (const a of axes) steps.get(t)!.add(a);
    }
  });
  const tiles = [...steps.keys()];
  if (outside) return refuse('A motorway is two tiles wide and must stay on the map', tiles);
  const wet = tiles.filter((i) => world.bridge[i] || world.tileCorners(i % world.width, Math.floor(i / world.width)).filter((l) => l < 0).length >= 2);
  if (wet.length) return refuse('Motorways need land. Use a road to bridge the water', tiles, wet);
  const blocked = tiles.filter((i) => world.buildingAt[i] || world.wall[i] || world.rail[i]);
  if (blocked.length) return refuse(blocked.some((i) => world.buildingAt[i]) ? 'A building is in the way' : 'Motorways cannot cross this', tiles, blocked);
  const fresh = tiles.filter((i) => world.road[i] !== Road.Motorway);
  const corners = gradeSteps(world, [...steps].filter(([i]) => !world.road[i]).map(([tile, axes]) => ({ tile, axes })), new Map());
  if (!corners) return refuse('The ground is too uneven here', tiles);
  return {
    ok: true,
    cost: fresh.length * COSTS.motorway,
    tiles,
    bad: [],
    corners,
    apply(edit) {
      for (const [c, level] of corners) edit.set('corners', c, level);
      for (const i of tiles) {
        edit.set('road', i, Road.Motorway);
        for (const layer of ['trees', 'zone', 'wire', 'junction'] as const) edit.set(layer, i, 0);
      }
      clearDrowned(world, corners.keys(), (i) => edit.set('trees', i, 0));
    },
  };
}
