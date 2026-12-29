/**
 * Trips between homes, jobs and shops. Each tick a few road tiles are taken as starting points: the
 * quickest routes from there show what is within reach, and the people living there set off along
 * them. When every tile has had its turn, the trips become the new traffic.
 */
import { DEMAND, TRAFFIC } from '../../config/balance.ts';
import { buildingType } from '../../config/buildings.ts';
import { hash01 } from '../rng.ts';
import { network } from '../roads.ts';
import { Road, type Trip, type World } from '../world.ts';

const SPAN = 64;

/** What is at the doors along each road tile. */
interface Doors {
  homes: Float32Array;
  jobs: Float32Array;
  shops: Float32Array;
  industry: Float32Array;
  visits: Float32Array;
}

interface Scratch {
  time: Int32Array;
  from: Int32Array;
  next: Int32Array;
  order: Int32Array;
  heads: Int32Array;
  cost: Int32Array;
  /** Road version the costs belong to. */
  version: number;
  doors: Doors;
}
const scratch = new WeakMap<World, Scratch>();

function workspace(world: World): Scratch {
  let s = scratch.get(world);
  if (!s) {
    const ints = (): Int32Array => new Int32Array(world.size);
    s = { time: ints().fill(-1), from: ints(), next: ints(), order: ints(), heads: new Int32Array(TRAFFIC.furthest + SPAN * 2), cost: ints(), version: -1, doors: gather(world) };
    scratch.set(world, s);
  }
  return s;
}

function gather(world: World): Doors {
  const floats = (): Float32Array => new Float32Array(world.size);
  const doors: Doors = { homes: floats(), jobs: floats(), shops: floats(), industry: floats(), visits: floats() };
  for (const b of world.buildings.values()) {
    if (b.door < 0 || b.abandoned) continue;
    const t = buildingType(b.type);
    if (t.zone === 1) doors.homes[b.door] += b.people;
    else if (t.zone) {
      doors.jobs[b.door] += b.people;
      (t.zone === 2 ? doors.shops : doors.industry)[b.door] += b.people;
    } else if (t.visitors) doors.visits[b.door] += t.visitors;
  }
  return doors;
}

/** Time to cross each road tile at today's traffic. */
function updateCosts(world: World, s: Scratch): void {
  const { tiles, capacity, version } = network(world);
  s.version = version;
  for (const i of tiles) {
    const full = Math.min(2, world.traffic[i] / 100);
    const time = (world.road[i] === Road.Motorway ? TRAFFIC.motorway : TRAFFIC.street) + (full * full * TRAFFIC.slow * TRAFFIC.streetCapacity) / capacity[i];
    s.cost[i] = Math.min(SPAN, Math.round(time));
  }
}

/** Quickest routes from one tile. Returns how many tiles were reached; they are in `order`, nearest first. */
function route(world: World, start: number, s: Scratch): number {
  const { ways } = network(world);
  const { time, from, next, order, heads, cost } = s;
  heads.fill(-1);
  let count = 0;
  time[start] = 0;
  from[start] = -1;
  next[start] = -1;
  heads[0] = start;
  // `time` holds -1 for unseen tiles; tiles are filed by time and settled in order.
  for (let t = 0; t <= TRAFFIC.furthest; t++) {
    for (let i = heads[t]; i >= 0; ) {
      const after = next[i];
      order[count++] = i;
      for (let d = i * 4; d < i * 4 + 4; d++) {
        const n = ways[d];
        if (n < 0) continue;
        const when = t + cost[n];
        const was = time[n];
        if (was >= 0 && was <= when) continue;
        if (was >= 0) unfile(heads, next, was, n);
        time[n] = when;
        from[n] = i;
        next[n] = heads[when];
        heads[when] = n;
      }
      i = after;
    }
  }
  // Tiles seen but too far to reach are forgotten again.
  for (let t = TRAFFIC.furthest + 1; t < heads.length; t++) for (let i = heads[t]; i >= 0; i = next[i]) time[i] = -1;
  return count;
}

function unfile(heads: Int32Array, next: Int32Array, t: number, tile: number): void {
  if (heads[t] === tile) {
    heads[t] = next[tile];
    return;
  }
  let i = heads[t];
  while (i >= 0 && next[i] !== tile) i = next[i];
  if (i >= 0) next[i] = next[tile];
}

/** Nearer places count for more. */
const pull = (time: number): number => 1 / (1 + time / 160);

export function updateTraffic(world: World): void {
  const { tiles, capacity } = network(world);
  if (tiles.length === 0) return;
  const s = workspace(world);
  if (s.version !== network(world).version) updateCosts(world, s);
  const turns = Math.min(TRAFFIC.most, Math.ceil(tiles.length / TRAFFIC.cycle));
  for (let k = 0; k < turns; k++) {
    if (world.tripCursor >= tiles.length) {
      finish(world, tiles, capacity);
      s.doors = gather(world);
      updateCosts(world, s);
      world.tripCursor = 0;
      return;
    }
    const start = tiles[world.tripCursor++];
    if (world.road[start] === Road.Street) setOff(world, start, s);
  }
}

function setOff(world: World, start: number, s: Scratch): void {
  const count = route(world, start, s);
  const { doors, order, time } = s;
  let homes = 0;
  let jobs = 0;
  let shops = 0;
  let industry = 0;
  let visits = 0;
  for (let k = 0; k < count; k++) {
    const i = order[k];
    const near = pull(time[i]);
    homes += doors.homes[i] * near;
    jobs += doors.jobs[i] * near;
    shops += doors.shops[i] * near;
    industry += doors.industry[i] * near;
    visits += doors.visits[i] * near;
  }
  world.reachHomes[start] = homes;
  world.reachJobs[start] = jobs;
  world.reachShops[start] = shops;
  world.reachIndustry[start] = industry;
  const byRoad = 1 - world.transit[start] / 100;
  const people = doors.homes[start] * byRoad;
  const go = (kind: Trip['kind'], to: Float32Array, total: number, trips: number, picks: number): void => {
    if (trips <= 0 || total <= 0) return;
    for (let p = 0; p < picks; p++) {
      let left = hash01(start, world.tick, p * 7 + kind.length) * total;
      let goal = -1;
      for (let k = 0; k < count && goal < 0; k++) {
        const i = order[k];
        if (to[i] === 0) continue;
        left -= to[i] * pull(time[i]);
        if (left <= 0) goal = i;
      }
      if (goal >= 0 && goal !== start) drive(world, s, start, goal, (trips / picks) * (1 - world.transit[goal] / 200), kind);
    }
  };
  go('work', doors.jobs, jobs, people * DEMAND.workers, people > 60 ? 4 : 2);
  go('shop', doors.shops, shops, people * TRAFFIC.shopTrips, 2);
  go('visit', doors.visits, visits, Math.min(people * 0.1, visits * 0.02 * TRAFFIC.visitorTrips), 1);
  go('goods', doors.shops, shops, doors.industry[start] * TRAFFIC.goodsTrips, 2);
  for (let k = 0; k < count; k++) time[order[k]] = -1;
}

function drive(world: World, s: Scratch, start: number, goal: number, trips: number, kind: Trip['kind']): void {
  let steps = 1;
  for (let i = goal; i !== start; i = s.from[i]) {
    // There and back again.
    world.flow[i] += trips * 2;
    steps++;
  }
  world.flow[start] += trips * 2;
  // Keep a sample of routes, busier ones more often, for the cars on screen.
  if (hash01(start, goal, world.tick) > Math.min(1, trips / 9)) return;
  const path = new Int32Array(steps);
  for (let i = goal, k = steps - 1; k >= 0; i = s.from[i], k--) path[k] = i;
  const slot = Math.floor(hash01(goal, start, world.tick) * TRAFFIC.samples);
  world.trips[slot < world.trips.length ? slot : world.trips.length] = { path, kind };
}

function finish(world: World, tiles: Int32Array, capacity: Float32Array): void {
  let busy = 0;
  let weight = 0;
  for (const i of tiles) {
    const full = Math.min(250, (world.flow[i] / capacity[i]) * 100);
    // Half old, half new, so that traffic does not swing from one road to another and back.
    world.traffic[i] = Math.round((world.traffic[i] + full) / 2);
    busy += world.traffic[i] * world.flow[i];
    weight += world.flow[i];
  }
  for (let i = 0; i < world.size; i++) if (!world.road[i]) world.traffic[i] = 0;
  world.flow.fill(0);
  world.stats.congestion = weight > 0 ? Math.round(busy / weight) : 0;
}

/** Forgets trips along roads that are gone. */
export function forgetLostTrips(world: World): void {
  for (let k = world.trips.length - 1; k >= 0; k--)
    if (!world.trips[k].path.every((i) => world.road[i] > 0)) {
      world.trips[k] = world.trips[world.trips.length - 1];
      world.trips.pop();
    }
}
