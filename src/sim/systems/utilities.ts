/** Doors, and power and water flowing out along roads, wires and through buildings. */
import { UTILITIES } from '../../config/balance.ts';
import { buildingType } from '../../config/buildings.ts';
import { findDoor } from '../roads.ts';
import type { Building, World } from '../world.ts';

/** What a building uses. New and empty homes ask for a little, so that people can move in. */
export function usage(b: Building, kind: 'power' | 'water'): number {
  const t = buildingType(b.type);
  if (t.zone) return Math.max(0.5, (b.abandoned ? 0 : b.people) * UTILITIES[kind][t.zone]);
  if (t.power || t.water || t.group === 'parks') return 0;
  return b.w * b.h * (kind === 'power' ? UTILITIES.servicePower : UTILITIES.serviceWater);
}

export function updateDoors(world: World): void {
  for (const b of world.buildings.values()) b.door = findDoor(world, b);
}

export function updateUtilities(world: World): void {
  const power = spread(world, 'power');
  const water = spread(world, 'water');
  Object.assign(world.stats, { powerMade: power.made, powerUsed: power.used, waterMade: water.made, waterUsed: water.used });
}

/**
 * Finds each joined-up area, adds up what its plants make, and hands it out to the nearest
 * buildings first. Writes 0 not reached, 1 running short, 2 supplied.
 */
function spread(world: World, kind: 'power' | 'water'): { made: number; used: number } {
  const { width, size, buildingAt, road, wire } = world;
  const layer = world[kind];
  layer.fill(0);
  let made = 0;
  let used = 0;
  const plants: { b: Building; amount: number }[] = [];
  for (const b of world.buildings.values()) {
    const makes = buildingType(b.type)[kind];
    if (!makes) continue;
    // An underfunded or burning plant makes less.
    const amount = b.burning ? 0 : (makes * world.funding) / 100;
    made += amount;
    plants.push({ b, amount });
  }
  if (plants.length === 0) return { made, used };

  /** 1 where it can flow, 2 once numbered, 3 once handed out. */
  const state = new Uint8Array(size);
  for (let i = 0; i < size; i++) if (road[i] || buildingAt[i] || (kind === 'power' && wire[i])) state[i] = 1;
  const queue = new Int32Array(size);
  const flood = (from: number, mark: number, visit: ((i: number) => void) | null): number => {
    let end = from;
    for (let k = 0; k < end; k++) {
      const i = queue[k];
      visit?.(i);
      const x = i % width;
      for (let d = 0; d < 4; d++) {
        const n = d === 0 ? i - width : d === 1 ? (x < width - 1 ? i + 1 : -1) : d === 2 ? (i + width < size ? i + width : -1) : x > 0 ? i - 1 : -1;
        if (n >= 0 && state[n] > 0 && state[n] < mark) {
          state[n] = mark;
          queue[end++] = n;
        }
      }
    }
    return end;
  };
  const area = new Int32Array(size);
  let areas = 0;
  const start = (b: Building, at: number, mark: number): number => {
    for (const i of world.tilesOf(b))
      if (state[i] < mark) {
        state[i] = mark;
        queue[at++] = i;
      }
    return at;
  };
  for (const { b } of plants) {
    if (state[world.index(b.x, b.y)] >= 2) continue;
    areas++;
    const end = flood(start(b, 0, 2), 2, null);
    for (let k = 0; k < end; k++) area[queue[k]] = areas;
  }
  const served = new Set<number>();
  for (let a = 1; a <= areas; a++) {
    let left = 0;
    let at = 0;
    for (const { b, amount } of plants) {
      if (area[world.index(b.x, b.y)] !== a) continue;
      left += amount;
      at = start(b, at, 3);
    }
    flood(at, 3, (i) => {
      const id = buildingAt[i];
      if (!id) {
        layer[i] = left > 2 ? 2 : 1;
        return;
      }
      if (served.has(id)) return;
      served.add(id);
      const b = world.buildings.get(id)!;
      const needs = usage(b, kind);
      used += needs;
      const ok = left >= needs;
      if (ok) left -= needs;
      for (const t of world.tilesOf(b)) layer[t] = ok ? 2 : 1;
    });
  }
  return { made, used };
}
