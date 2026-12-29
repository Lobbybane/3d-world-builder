/** The road network as the simulation sees it, remembered until a road changes. */
import { TRAFFIC } from '../config/balance.ts';
import { JUNCTIONS } from '../config/roads.ts';
import { controlAt, roadMask, ways as countWays } from './network.ts';
import { DIRECTIONS, Road, type Building, type World } from './world.ts';

export interface Network {
  version: number;
  /** Every road tile, and the ways out of each: north 1, east 2, south 4, west 8. */
  tiles: Int32Array;
  mask: Uint8Array;
  /** The tile each way out leads to, four per tile, or -1. */
  ways: Int32Array;
  /** Trips a day that fill each road tile. */
  capacity: Float32Array;
}

const known = new WeakMap<World, Network>();

export function network(world: World): Network {
  const old = known.get(world);
  if (old && old.version === world.roadVersion) return old;
  const mask = new Uint8Array(world.size);
  const next = new Int32Array(world.size * 4).fill(-1);
  const capacity = new Float32Array(world.size);
  const tiles: number[] = [];
  for (let i = 0; i < world.size; i++) {
    if (!world.road[i]) continue;
    tiles.push(i);
    mask[i] = roadMask(world, i);
    for (let d = 0; d < 4; d++) if (mask[i] & (1 << d)) next[i * 4 + d] = i + DIRECTIONS[d].x + DIRECTIONS[d].y * world.width;
    const motorway = world.road[i] === Road.Motorway;
    const ways = countWays(mask[i]);
    const control = JUNCTIONS[controlAt(world, i)]?.capacity ?? 1;
    capacity[i] = (motorway ? TRAFFIC.motorwayCapacity : TRAFFIC.streetCapacity) * (ways > 2 && !motorway ? TRAFFIC.plainJunction : 1) * control;
  }
  const made = { version: world.roadVersion, tiles: Int32Array.from(tiles), mask, ways: next, capacity };
  known.set(world, made);
  return made;
}

/** The side a building of this turn faces: south, east, north, west. Matches `Building.turn`. */
const SIDES = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
] as const;

/** The street tile nearest the middle of one side of a lot, or -1. Motorways have no front doors. */
export function streetOnSide(world: World, x: number, y: number, w: number, h: number, side: number): number {
  const [dx, dy] = SIDES[side];
  const long = dx === 0 ? w : h;
  for (let k = 0; k < long; k++) {
    // From the middle outwards.
    const along = Math.floor(long / 2) + (k % 2 === 0 ? k / 2 : -(k + 1) / 2);
    if (along < 0 || along >= long) continue;
    const tx = dx === 0 ? x + along : dx > 0 ? x + w : x - 1;
    const ty = dy === 0 ? y + along : dy > 0 ? y + h : y - 1;
    if (!world.inside(tx, ty)) continue;
    const i = world.index(tx, ty);
    if (world.road[i] === Road.Street && !world.bridge[i]) return i;
  }
  return -1;
}

/** The street tile at a building's door: on the side it faces if there is one. */
export function findDoor(world: World, b: Pick<Building, 'x' | 'y' | 'w' | 'h' | 'turn'>): number {
  for (let k = 0; k < 4; k++) {
    const door = streetOnSide(world, b.x, b.y, b.w, b.h, (b.turn + k) % 4);
    if (door >= 0) return door;
  }
  return -1;
}

/** A route of road tiles with the fewest steps, or null. */
export function shortestWay(world: World, from: number, to: number): Int32Array | null {
  const { ways } = network(world);
  const back = new Int32Array(world.size).fill(-2);
  const queue = [from];
  back[from] = -1;
  for (let k = 0; k < queue.length && back[to] === -2; k++)
    for (let d = 0; d < 4; d++) {
      const n = ways[queue[k] * 4 + d];
      if (n < 0 || back[n] !== -2) continue;
      back[n] = queue[k];
      queue.push(n);
    }
  if (back[to] === -2) return null;
  const path: number[] = [];
  for (let i = to; i >= 0; i = back[i]) path.push(i);
  return Int32Array.from(path.reverse());
}
