/** Laying roads: levels the way, bridges water and joins what is already there. */
import { COSTS } from '../../config/costs.ts';
import { reshape, cornerHeld } from '../grading.ts';
import { bridgeAxis, railAxis, sidesWhere } from '../network.ts';
import { refuse, type Plan } from '../plan.ts';
import { Road, type World } from '../world.ts';

export interface PlaceRoad {
  type: 'placeRoad';
  /** Neighbouring tiles in the order they were drawn. */
  path: number[];
  kind: 1;
  /** Index into BRIDGE_STYLES, for any water the road crosses. */
  bridge: number;
}

/** Travel at each step of a path: 0 east-west, 1 north-south. */
export function axisBetween(world: World, a: number, b: number): 0 | 1 {
  return Math.abs(a - b) === world.width ? 1 : 0;
}

export function planRoad(world: World, command: PlaceRoad): Plan {
  const { path } = command;
  const n = path.length;
  if (n === 0) return refuse('Drag across the land to draw a road', []);
  const row = world.width + 1;
  const xy = (i: number): [number, number] => [i % world.width, Math.floor(i / world.width)];
  for (let k = 1; k < n; k++) {
    const [ax, ay] = xy(path[k - 1]);
    const [bx, by] = xy(path[k]);
    if (Math.abs(ax - bx) + Math.abs(ay - by) !== 1) return refuse('Roads must run in straight steps', path);
  }

  const blocked = path.filter((i) => world.buildingAt[i] || world.wall[i]);
  if (blocked.length) return refuse('A building is in the way', path, blocked);
  const tracks = path.filter((i, k) => world.rail[i] && !crossesRail(world, path, k));
  if (tracks.length) return refuse('Roads must cross straight track at a right angle', path, tracks);

  // Which tiles are over water, and need a bridge.
  const low = (i: number): number => {
    const [x, y] = xy(i);
    return world.tileCorners(x, y).filter((l) => l < 0).length;
  };
  const wet = path.map((i, k) => {
    if (world.bridge[i]) return true;
    if (world.road[i]) return false;
    const count = low(i);
    if (count >= 3) return true;
    if (count < 2) return false;
    // Two low corners ahead or behind means the road runs into the water, not along it.
    const axis = k + 1 < n ? axisBetween(world, i, path[k + 1]) : k > 0 ? axisBetween(world, i, path[k - 1]) : 0;
    const [x, y] = xy(i);
    const [nw, ne, se, sw] = world.tileCorners(x, y);
    return axis === 0 ? (nw < 0 && sw < 0) || (ne < 0 && se < 0) : (nw < 0 && ne < 0) || (sw < 0 && se < 0);
  });

  const targets = new Map<number, number>();
  const bridges = new Map<number, { code: number; deck: number }>();
  for (let k = 0; k < n; k++) {
    if (!wet[k]) continue;
    let end = k;
    while (end + 1 < n && wet[end + 1]) end++;
    const run = path.slice(k, end + 1);
    if (n === 1 && world.bridge[path[0]]) break;
    if (run.every((i) => world.bridge[i])) {
      const axis = bridgeAxis(world, run[0]);
      const steps = path.slice(Math.max(0, k - 1), Math.min(n, end + 2));
      if (steps.some((i, s) => s > 0 && axisBetween(world, steps[s - 1], i) !== axis)) return refuse('Bridges can only be joined at their ends', path, run);
      k = end;
      continue;
    }
    if (run.some((i) => world.bridge[i])) return refuse('Another bridge is in the way', path, run.filter((i) => world.bridge[i]));
    if (k === 0 || end === n - 1) return refuse('A bridge must start and end on land', path, run);
    const axis = axisBetween(world, path[k - 1], path[k]);
    for (let s = k - 1; s <= end; s++) if (axisBetween(world, path[s], path[s + 1]) !== axis) return refuse('Bridges must be straight', path, run);

    // The two corners where each bank meets the bridge.
    const edge = (land: number, water: number): [number, number] => {
      const [lx, ly] = xy(land);
      const [wx, wy] = xy(water);
      const x = Math.max(lx, wx);
      const y = Math.max(ly, wy);
      return axis === 0 ? [y * row + x, (y + 1) * row + x] : [y * row + x, y * row + x + 1];
    };
    const banks = [...edge(path[k - 1], run[0]), ...edge(path[end + 1], run[run.length - 1])];
    const levels = banks.map((c) => world.corners[c]);
    const top = Math.max(0, ...levels);
    const held = banks.filter((c) => cornerHeld(world, c)).map((c) => world.corners[c]);
    const tries = held.length ? [held[0]] : [...new Set([Math.max(1, top), top, Math.max(0, Math.min(...levels))])];
    const deck = tries.find((level) => level >= 0 && reshape(world, new Map(banks.map((c) => [c, level]))) !== null);
    if (deck === undefined) return refuse('The two banks are too uneven for a bridge here', path, run);
    for (const c of banks) targets.set(c, deck);
    for (const i of run) bridges.set(i, { code: command.bridge * 2 + axis, deck });
    k = end;
  }

  const corners = grade(world, path, wet, targets);
  if (!corners) return refuse('The two banks are too uneven for a bridge here', path);

  const fresh = path.filter((i) => !world.road[i]);
  let cost = 0;
  for (const i of fresh) cost += bridges.has(i) ? COSTS.bridge : COSTS.street;
  return {
    ok: true,
    cost,
    tiles: path,
    bad: [],
    corners,
    bridges,
    apply(edit) {
      for (const [c, level] of corners) edit.set('corners', c, level);
      for (const i of path) {
        // A road drawn across a motorway joins it there.
        if (!world.road[i]) edit.set('road', i, Road.Street);
        edit.set('trees', i, 0);
        edit.set('zone', i, 0);
        const bridge = bridges.get(i);
        if (!bridge) continue;
        edit.set('bridge', i, 1 + bridge.code);
        edit.set('deck', i, bridge.deck);
      }
      clearDrowned(world, corners.keys(), (i) => edit.set('trees', i, 0));
    },
  };
}

/** Whether a road drawn over a rail tile would make a proper level crossing. */
function crossesRail(world: World, path: number[], k: number): boolean {
  const i = path[k];
  const steps = [path[k - 1], path[k + 1]].filter((n) => n !== undefined).map((n) => axisBetween(world, i, n));
  if (world.road[i]) return steps.every((along) => along !== railAxis(world, i));
  if (steps.length < 2 || steps[0] !== steps[1] || world.buildingAt[i]) return false;
  const beside = sidesWhere(world, i, (n) => world.rail[n] > 0);
  const roads = sidesWhere(world, i, (n) => world.road[n] > 0);
  return steps[0] === 0 ? !(beside & 10) && !(roads & 5) : !(beside & 5) && !(roads & 10);
}

/** Removes trees from land that a change of level has put under water. */
export function clearDrowned(world: World, corners: Iterable<number>, clear: (tile: number) => void): void {
  for (const c of corners) {
    const cx = c % (world.width + 1);
    const cy = Math.floor(c / (world.width + 1));
    for (let y = cy - 1; y <= cy; y++)
      for (let x = cx - 1; x <= cx; x++)
        if (world.inside(x, y) && world.isWater(x, y) && world.trees[world.index(x, y)]) clear(world.index(x, y));
  }
}

/**
 * Levels a road across its width, so it climbs hills without leaning. Falls back to the land as it
 * is when something nearby is in the way; roads can be laid on any slope.
 */
export function grade(world: World, path: number[], wet: readonly boolean[], fixed: ReadonlyMap<number, number>): Map<number, number> | null {
  const steps = path.map((tile, k) => {
    const axes = new Set<number>();
    if (k > 0) axes.add(axisBetween(world, path[k - 1], tile));
    if (k + 1 < path.length) axes.add(axisBetween(world, tile, path[k + 1]));
    return { tile, axes };
  });
  return gradeSteps(world, steps.filter(({ tile }, k) => !wet[k] && !world.road[tile] && !world.rail[tile]), fixed);
}

/** The same for any tiles, given which ways each is travelled: 0 east-west, 1 north-south. */
export function gradeSteps(world: World, steps: { tile: number; axes: ReadonlySet<number> }[], fixed: ReadonlyMap<number, number>): Map<number, number> | null {
  const row = world.width + 1;
  const group = new Map<number, number>();
  const find = (c: number): number => {
    let g = group.get(c) ?? c;
    while ((group.get(g) ?? g) !== g) g = group.get(g)!;
    return g;
  };
  const held = new Map<number, number>();
  const heldLevel = (c: number): number | undefined => {
    if (!held.has(c)) held.set(c, fixed.has(c) ? fixed.get(c)! : cornerHeld(world, c) ? world.corners[c] : 99);
    const v = held.get(c)!;
    return v === 99 ? undefined : v;
  };
  const members = new Map<number, number[]>();
  const join = (a: number, b: number): void => {
    const ga = find(a);
    const gb = find(b);
    if (!members.has(ga)) members.set(ga, [ga]);
    if (!members.has(gb)) members.set(gb, [gb]);
    if (ga === gb) return;
    const la = members.get(ga)!.map(heldLevel).find((v) => v !== undefined);
    const lb = members.get(gb)!.map(heldLevel).find((v) => v !== undefined);
    if (la !== undefined && lb !== undefined && la !== lb) return;
    group.set(ga, ga);
    group.set(gb, ga);
    members.get(ga)!.push(...members.get(gb)!);
    members.delete(gb);
  };
  for (const { tile: i, axes } of steps) {
    const nw = Math.floor(i / world.width) * row + (i % world.width);
    const [ne, sw, se] = [nw + 1, nw + row, nw + row + 1];
    if (axes.size !== 1 || axes.has(0)) {
      join(nw, sw);
      join(ne, se);
    }
    if (axes.size !== 1 || axes.has(1)) {
      join(nw, ne);
      join(sw, se);
    }
  }
  const targets = new Map(fixed);
  const level = new Map<number, number>();
  for (const [g, list] of members) {
    const firm = list.map(heldLevel).find((v) => v !== undefined);
    level.set(g, Math.max(0, firm ?? Math.floor(list.reduce((sum, c) => sum + world.corners[c], 0) / list.length + 0.5)));
    if (firm !== undefined) level.set(g, firm);
  }
  // Ease the climb: neighbouring edges of the road may differ by one level at most.
  const firmGroup = new Set([...members].filter(([, list]) => list.some((c) => heldLevel(c) !== undefined)).map(([g]) => g));
  for (let pass = 0; pass < 40; pass++) {
    let moved = false;
    for (const [g, list] of members)
      for (const c of list)
        for (const d of [1, row]) {
          const other = c + d;
          if (d === 1 && other % row === 0) continue;
          const h = find(other);
          if (h === g || !level.has(h)) continue;
          const gap = level.get(g)! - level.get(h)!;
          if (Math.abs(gap) <= 1) continue;
          const [high, lower] = gap > 0 ? [g, h] : [h, g];
          if (!firmGroup.has(lower)) level.set(lower, level.get(high)! - 1);
          else if (!firmGroup.has(high)) level.set(high, level.get(lower)! + 1);
          else continue;
          moved = true;
        }
    if (!moved) break;
  }
  for (const [g, list] of members) for (const c of list) if (heldLevel(c) === undefined) targets.set(c, level.get(g)!);
  return reshape(world, targets) ?? reshape(world, fixed);
}
