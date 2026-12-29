/** How roads and rails join up. */
import { DIRECTIONS, type World } from './world.ts';

/** 0 when a bridge runs east-west, 1 north-south, -1 when there is none. */
export function bridgeAxis(world: World, i: number): -1 | 0 | 1 {
  const b = world.bridge[i];
  return b === 0 ? -1 : (((b - 1) % 2) as 0 | 1);
}

/** Whether traffic can go from a road tile to its neighbour in a direction. */
export function roadJoins(world: World, x: number, y: number, d: number): boolean {
  const nx = x + DIRECTIONS[d].x;
  const ny = y + DIRECTIONS[d].y;
  if (!world.inside(nx, ny)) return false;
  const a = world.index(x, y);
  const b = world.index(nx, ny);
  if (!world.road[a] || !world.road[b]) return false;
  // Bridges join only end to end.
  const along = d % 2 === 1 ? 0 : 1;
  const axisA = bridgeAxis(world, a);
  const axisB = bridgeAxis(world, b);
  return (axisA < 0 || axisA === along) && (axisB < 0 || axisB === along);
}

/** Which sides of a road tile connect: north 1, east 2, south 4, west 8. */
export function roadMask(world: World, i: number): number {
  const x = i % world.width;
  const y = Math.floor(i / world.width);
  let mask = 0;
  for (let d = 0; d < 4; d++) if (roadJoins(world, x, y, d)) mask |= 1 << d;
  return mask;
}

/** Every tile of the bridge that a tile belongs to. */
export function wholeBridge(world: World, i: number): number[] {
  const axis = bridgeAxis(world, i);
  if (axis < 0) return [];
  const step = axis === 0 ? 1 : world.width;
  const same = (a: number, b: number): boolean =>
    b >= 0 && b < world.size && bridgeAxis(world, b) === axis && (axis === 1 || Math.floor(a / world.width) === Math.floor(b / world.width));
  const tiles = [i];
  for (let k = i; same(k, k - step); k -= step) tiles.push(k - step);
  for (let k = i; same(k, k + step); k += step) tiles.push(k + step);
  return tiles;
}
