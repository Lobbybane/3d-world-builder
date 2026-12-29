/** Laying railway track. It crosses streets on the level, and never crosses water. */
import { COSTS } from '../../config/costs.ts';
import { isStraight, railAxis, roadMask } from '../network.ts';
import { refuse, type Plan } from '../plan.ts';
import { Road, type World } from '../world.ts';
import { axisBetween, clearDrowned, grade } from './road.ts';

export interface PlaceRail {
  type: 'rail';
  /** Neighbouring tiles in the order they were drawn. */
  path: number[];
}

export function planRail(world: World, { path }: PlaceRail): Plan {
  if (path.length === 0) return refuse('Drag across the land to lay track', []);
  const axesAt = (k: number): Set<number> => {
    const axes = new Set<number>();
    if (k > 0) axes.add(axisBetween(world, path[k - 1], path[k]));
    if (k + 1 < path.length) axes.add(axisBetween(world, path[k], path[k + 1]));
    return axes;
  };
  const wet = path.filter((i) => world.bridge[i] || world.tileCorners(i % world.width, Math.floor(i / world.width)).filter((l) => l < 0).length >= 2);
  if (wet.length) return refuse('Rails need land', path, wet);
  const isStation = (i: number): boolean => world.rail[i] > 0 && world.buildingAt[i] > 0;
  const blocked = path.filter((i, k) => {
    if (world.wall[i]) return true;
    if (!world.buildingAt[i]) return false;
    // Track may run on through a station, but only along its platforms.
    return !isStation(i) || [...axesAt(k)].some((a) => a !== railAxis(world, i));
  });
  if (blocked.length) return refuse('A building is in the way', path, blocked);
  if (path.some((i) => world.road[i] === Road.Motorway)) return refuse('Rails cannot cross a motorway', path, path.filter((i) => world.road[i] === Road.Motorway));
  const crossings = path.filter((i, k) => {
    if (!world.road[i]) return false;
    // Two streets side by side leave no room for the barriers.
    if (world.road[path[k - 1]] || world.road[path[k + 1]]) return true;
    const mask = roadMask(world, i);
    const axes = axesAt(k);
    const over = mask === 5 ? 0 : 1;
    return !isStraight(mask) || axes.size !== 1 || !axes.has(over) || k === 0 || k === path.length - 1;
  });
  if (crossings.length) return refuse('Rails must cross a straight road at a right angle', path, crossings);
  const fresh = path.filter((i) => !world.rail[i]);
  if (fresh.length === 0) return refuse('There is track here already', path);
  const corners = grade(world, path, path.map(() => false), new Map());
  if (!corners) return refuse('The ground is too uneven here', path);
  return {
    ok: true,
    cost: fresh.length * COSTS.rail,
    tiles: path,
    bad: [],
    corners,
    apply(edit) {
      for (const [c, level] of corners) edit.set('corners', c, level);
      for (const i of fresh) {
        edit.set('rail', i, 1);
        for (const layer of ['trees', 'zone', 'wire', 'junction'] as const) edit.set(layer, i, 0);
      }
      clearDrowned(world, corners.keys(), (i) => edit.set('trees', i, 0));
    },
  };
}
