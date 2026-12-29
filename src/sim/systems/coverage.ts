/** Services reach out along the roads, weaker with distance and when they serve too many. */
import { TRAFFIC } from '../../config/balance.ts';
import { buildingType, type ServiceKind } from '../../config/buildings.ts';
import { network } from '../roads.ts';
import { DIRECTIONS, type Building, type World } from '../world.ts';

export const SERVICES: readonly ServiceKind[] = ['fire', 'police', 'health', 'education'];

const walks = new WeakMap<World, { steps: Int32Array; queue: Int32Array }>();

/** Walks outwards along the roads, nearest first, up to `range` tiles. */
export function alongRoads(world: World, from: number, range: number, visit: (tile: number, steps: number) => void): void {
  const { ways } = network(world);
  let w = walks.get(world);
  if (!w) walks.set(world, (w = { steps: new Int32Array(world.size).fill(-1), queue: new Int32Array(world.size) }));
  const { steps, queue } = w;
  let end = 1;
  queue[0] = from;
  steps[from] = 0;
  for (let k = 0; k < end; k++) {
    const i = queue[k];
    const s = steps[i];
    visit(i, s);
    if (s >= range) continue;
    for (let d = i * 4; d < i * 4 + 4; d++) {
      const n = ways[d];
      if (n < 0 || steps[n] >= 0) continue;
      steps[n] = s + 1;
      queue[end++] = n;
    }
  }
  for (let k = 0; k < end; k++) steps[queue[k]] = -1;
}

/** Everyone whose front door is on each road tile. */
export function peopleAtDoors(world: World): Float32Array {
  const people = new Float32Array(world.size);
  for (const b of world.buildings.values()) if (b.door >= 0 && !b.abandoned) people[b.door] += buildingType(b.type).zone === 1 ? b.people : b.people * 0.4;
  return people;
}

export function updateCoverage(world: World, kind: ServiceKind): void {
  const layer = world[kind];
  const missing = new Float32Array(world.size).fill(1);
  const people = peopleAtDoors(world);
  for (const b of world.buildings.values()) {
    const t = buildingType(b.type);
    if (t.service !== kind || b.door < 0 || b.burning || !working(world, b)) continue;
    const range = t.range ?? 10;
    let load = 0;
    alongRoads(world, b.door, range, (i) => (load += people[i]));
    const strength = Math.min(1, (t.capacity ?? 1000) / Math.max(1, load)) * (world.funding / 100);
    alongRoads(world, b.door, range, (i, steps) => (missing[i] *= 1 - strength * (1 - 0.65 * (steps / (range + 1)))));
  }
  for (const i of network(world).tiles) layer[i] = Math.round((1 - missing[i]) * 100);
  offRoads(world, layer);
}

/** Whether a placed building has the power and water it needs to open. */
export function working(world: World, b: Building): boolean {
  if (!world.settings.utilities) return true;
  const i = world.index(b.x, b.y);
  return world.power[i] === 2 && world.water[i] === 2;
}

/** Buildings take the value at their door; open land the best value next to it. */
export function offRoads(world: World, layer: Uint8Array): void {
  const { width } = world;
  for (let i = 0; i < world.size; i++) {
    if (world.road[i]) continue;
    const b = world.buildings.get(world.buildingAt[i]);
    if (b) {
      layer[i] = b.door >= 0 ? layer[b.door] : 0;
      continue;
    }
    let best = 0;
    const x = i % width;
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++) {
        const n = i + dy * width + dx;
        if (x + dx >= 0 && x + dx < width && n >= 0 && n < world.size && world.road[n]) best = Math.max(best, layer[n]);
      }
    layer[i] = best;
  }
}

/**
 * Bus stops help on their own; stations need another station down the line. The layer holds the
 * share of trips that leave the road.
 */
export function updateTransit(world: World): void {
  const { transit } = world;
  const share = new Float32Array(world.size);
  const people = peopleAtDoors(world);
  const line = railLines(world);
  const stations = new Map<number, number>();
  const stops: { b: Building; line: number }[] = [];
  for (const b of world.buildings.values()) {
    if (buildingType(b.type).group !== 'transport' || b.type === 'airport') continue;
    const l = b.type === 'station' ? stationLine(world, b, line) : -1;
    if (l > 0) stations.set(l, (stations.get(l) ?? 0) + 1);
    stops.push({ b, line: l });
  }
  let riders = 0;
  for (const { b, line: l } of stops) {
    const train = b.type === 'station';
    if (b.door < 0 || b.burning || (train && (l <= 0 || stations.get(l)! < 2)) || (!train && stops.length < 2)) continue;
    let near = 0;
    alongRoads(world, b.door, TRAFFIC.stopRange, (i) => (near += people[i]));
    const wanted = near * (train ? TRAFFIC.train : TRAFFIC.bus);
    const carried = Math.min(wanted, buildingType(b.type).capacity ?? 0) * (world.funding / 100);
    riders += carried;
    const part = near > 0 ? carried / near : train ? TRAFFIC.train : TRAFFIC.bus;
    alongRoads(world, b.door, TRAFFIC.stopRange, (i) => (share[i] = 1 - (1 - share[i]) * (1 - part)));
  }
  transit.fill(0);
  for (const i of network(world).tiles) transit[i] = Math.round(share[i] * 100);
  offRoads(world, transit);
  world.stats.riders = Math.round(riders);
}

/** Numbers every joined-up stretch of rail. */
export function railLines(world: World): Int32Array {
  const line = new Int32Array(world.size);
  let count = 0;
  for (let i = 0; i < world.size; i++) {
    if (!world.rail[i] || line[i]) continue;
    line[i] = ++count;
    const queue = [i];
    for (let k = 0; k < queue.length; k++) {
      const x = queue[k] % world.width;
      const y = Math.floor(queue[k] / world.width);
      for (const d of DIRECTIONS) {
        if (!world.inside(x + d.x, y + d.y)) continue;
        const n = world.index(x + d.x, y + d.y);
        if (!world.rail[n] || line[n]) continue;
        line[n] = count;
        queue.push(n);
      }
    }
  }
  return line;
}

export function stationLine(world: World, b: Building, lines: Int32Array): number {
  for (const d of DIRECTIONS) {
    if (!world.inside(b.x + d.x, b.y + d.y)) continue;
    const l = lines[world.index(b.x + d.x, b.y + d.y)];
    if (l) return l;
  }
  return 0;
}
