/** How roads and rails join up. */
import { JUNCTIONS } from '../config/roads.ts';
import { DIRECTIONS, Road, type World } from './world.ts';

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
  if (!((axisA < 0 || axisA === along) && (axisB < 0 || axisB === along))) return false;
  if (world.road[a] === world.road[b]) return true;
  // A street joins a motorway only where it runs straight into it, not where it passes alongside.
  return world.road[a] === Road.Street ? headsInto(world, x, y, d) : headsInto(world, nx, ny, (d + 2) % 4);
}

/** Whether a street tile leads on to its neighbour in a direction, judged by the street behind it. */
function headsInto(world: World, x: number, y: number, d: number): boolean {
  const street = (side: number): boolean => {
    const { x: dx, y: dy } = DIRECTIONS[side % 4];
    return world.inside(x + dx, y + dy) && world.road[world.index(x + dx, y + dy)] === Road.Street;
  };
  return street(d + 2) || !(street(d + 1) || street(d + 3));
}

/** Sides of a motorway tile with more motorway beside them. The other sides have crash barriers. */
export function motorwayMask(world: World, i: number): number {
  return sidesWhere(world, i, (n) => world.road[n] === Road.Motorway);
}

export function sidesWhere(world: World, i: number, test: (neighbour: number) => boolean): number {
  const x = i % world.width;
  const y = Math.floor(i / world.width);
  let mask = 0;
  DIRECTIONS.forEach((dir, d) => {
    if (world.inside(x + dir.x, y + dir.y) && test(world.index(x + dir.x, y + dir.y))) mask |= 1 << d;
  });
  return mask;
}

/** 0 when track may only run east-west here, 1 north-south, -1 when it may turn. */
export function railAxis(world: World, i: number): -1 | 0 | 1 {
  if (world.road[i]) return roadMask(world, i) & 5 ? 0 : 1;
  const b = world.buildings.get(world.buildingAt[i]);
  return b ? ((b.turn % 2) as 0 | 1) : -1;
}

/** Which sides of a rail tile connect. */
export function railMask(world: World, i: number): number {
  if (!world.rail[i]) return 0;
  const sides = [5, 10];
  const fits = (axis: -1 | 0 | 1, d: number): boolean => axis < 0 || (sides[1 - axis] & (1 << d)) > 0;
  const own = railAxis(world, i);
  let mask = 0;
  DIRECTIONS.forEach((dir, d) => {
    const x = (i % world.width) + dir.x;
    const y = Math.floor(i / world.width) + dir.y;
    if (!fits(own, d) || !world.inside(x, y)) return;
    const n = world.index(x, y);
    if (world.rail[n] && fits(railAxis(world, n), d)) mask |= 1 << d;
  });
  return mask;
}

export const isStraight = (mask: number): boolean => mask === 5 || mask === 10;
export const ways = (mask: number): number => (mask & 1) + ((mask >> 1) & 1) + ((mask >> 2) & 1) + (mask >> 3);

/** Whether a kind of traffic control suits a street tile. */
export function controlFits(world: World, i: number, style: number): boolean {
  const control = JUNCTIONS[style];
  if (!control || world.road[i] !== Road.Street || world.bridge[i] || world.rail[i]) return false;
  const mask = roadMask(world, i);
  return control.at === 'junction' ? ways(mask) >= 3 : isStraight(mask);
}

/** The traffic control working on a tile, or 0. One left over from an older layout does nothing. */
export function controlAt(world: World, i: number): number {
  return world.junction[i] && controlFits(world, i, world.junction[i]) ? world.junction[i] : 0;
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
