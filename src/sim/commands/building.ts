/** Placing buildings by hand, and changing ones that stand. */
import { WELLBEING } from '../../config/balance.ts';
import { buildingType } from '../../config/buildings.ts';
import { cornerHeld, reshape } from '../grading.ts';
import { railMask } from '../network.ts';
import { refuse, type Plan } from '../plan.ts';
import type { Building, World } from '../world.ts';
import { clearDrowned } from './road.ts';

export interface PlaceBuilding {
  type: 'placeBuilding';
  id: string;
  x: number;
  y: number;
  /** Quarter turns: 0 faces south, 1 east, 2 north, 3 west. */
  turn: number;
  seed: number;
}

export interface ChangeBuilding {
  type: 'changeBuilding';
  building: number;
  /** New looks: another building of the same size, a quarter turn, or fresh paint. */
  id?: string;
  turn?: number;
  seed?: number;
  locked?: boolean;
}

/** Size on the map after turning. */
export function turnedSize(id: string, turn: number): { w: number; h: number } {
  const { w, h } = buildingType(id);
  return turn % 2 === 0 ? { w, h } : { w: h, h: w };
}

/**
 * The land that has to move for a building to stand on a lot. Ground held by roads or neighbours
 * stays put; it may be one level lower, and then the building gets a foundation. Null if it cannot stand.
 */
export function levelLot(world: World, x: number, y: number, w: number, h: number): Map<number, number> | null {
  const corners: number[] = [];
  let sum = 0;
  let same = true;
  for (let cy = y; cy <= y + h; cy++)
    for (let cx = x; cx <= x + w; cx++) {
      const c = world.cornerIndex(cx, cy);
      corners.push(c);
      sum += world.corners[c];
      same &&= world.corners[c] === world.corners[corners[0]];
    }
  if (same && world.corners[corners[0]] >= 0) return new Map();
  const free: number[] = [];
  let low = Infinity;
  let high = -Infinity;
  for (const c of corners) {
    if (!cornerHeld(world, c)) free.push(c);
    else {
      low = Math.min(low, world.corners[c]);
      high = Math.max(high, world.corners[c]);
    }
  }
  if (high - low > 1 || low < 0) return null;
  const mean = Math.max(0, Math.round(sum / corners.length));
  const tries = free.length === corners.length ? [mean, mean + 1, Math.max(0, mean - 1)] : high > low ? [high] : [high, high + 1, Math.max(0, high - 1)];
  for (const level of tries) {
    const result = reshape(world, new Map(free.map((c) => [c, level])));
    if (result) return result;
  }
  // The land cannot move, but one step of slope is fine on a foundation.
  const levels = corners.map((c) => world.corners[c]);
  return Math.max(...levels) - Math.min(...levels) <= 1 && Math.min(...levels) >= 0 ? new Map() : null;
}

function nearWater(world: World, x: number, y: number, w: number, h: number): boolean {
  for (let ty = y - 1; ty <= y + h; ty++)
    for (let tx = x - 1; tx <= x + w; tx++) if (world.inside(tx, ty) && world.isWater(tx, ty)) return true;
  return false;
}

/** A station stands astride straight track, so it turns to suit whatever track is there. */
function alongTrack(world: World, command: PlaceBuilding): PlaceBuilding {
  if (command.id !== 'station' || !world.inside(command.x, command.y)) return command;
  const mask = railMask(world, world.index(command.x, command.y));
  const axis = mask & 5 ? 1 : mask & 10 ? 0 : command.turn % 2;
  return { ...command, turn: command.turn % 2 === axis ? command.turn : (command.turn + 1) % 4 };
}

export function planBuilding(world: World, given: PlaceBuilding): Plan {
  const command = alongTrack(world, given);
  const station = command.id === 'station';
  const type = buildingType(command.id);
  const { w, h } = turnedSize(command.id, command.turn);
  const { x, y } = command;
  const tiles: number[] = [];
  for (let ty = y; ty < y + h; ty++) for (let tx = x; tx < x + w; tx++) if (world.inside(tx, ty)) tiles.push(world.index(tx, ty));
  if (tiles.length < w * h) return refuse('It does not fit on the map', tiles);
  if (station && tiles.some((i) => world.rail[i] && !world.road[i] && !world.buildingAt[i] && railMask(world, i) & 5 && railMask(world, i) & 10)) return refuse('A station needs straight track', tiles);
  const taken = tiles.filter((i) => world.road[i] || (world.rail[i] && !station) || world.buildingAt[i] || world.wall[i] || world.wire[i]);
  if (taken.length) return refuse(taken.some((i) => world.buildingAt[i]) ? 'Another building is in the way' : 'A road is in the way', tiles, taken);
  const wet = tiles.filter((i) => world.tileCorners(i % world.width, Math.floor(i / world.width)).filter((l) => l < 0).length >= 3);
  if (wet.length * 3 > tiles.length) return refuse('It must stand on land', tiles, wet);
  if (type.nearWater && !nearWater(world, x, y, w, h)) return refuse('It must stand beside water', tiles);
  const corners = levelLot(world, x, y, w, h);
  if (!corners) return refuse('The ground is too uneven here', tiles);
  return {
    ok: true,
    cost: type.cost,
    tiles,
    bad: [],
    corners,
    apply(edit) {
      for (const [c, level] of corners) edit.set('corners', c, level);
      clearDrowned(world, corners.keys(), (i) => edit.set('trees', i, 0));
      for (const i of tiles) {
        edit.set('trees', i, 0);
        edit.set('zone', i, 0);
        if (station) edit.set('rail', i, 1);
      }
      edit.addBuilding(newBuilding(edit.world, { type: command.id, x, y, w, h, turn: command.turn, seed: command.seed, placed: true }));
    },
  };
}

export function newBuilding(world: World, b: Pick<Building, 'type' | 'x' | 'y' | 'w' | 'h' | 'turn' | 'seed' | 'placed'>): Building {
  return { id: world.nextBuilding++, ...b, locked: false, born: world.tick, people: 0, health: WELLBEING.start, abandoned: false, burning: 0, door: -1 };
}

export function planChange(world: World, command: ChangeBuilding): Plan {
  const b = world.buildings.get(command.building);
  if (!b) return refuse('That building is gone', []);
  const tiles = [...world.tilesOf(b)];
  const id = command.id ?? b.type;
  const turn = command.turn ?? b.turn;
  const size = turnedSize(id, turn);
  if (size.w !== b.w || size.h !== b.h) return refuse('That does not fit on its plot', tiles);
  return {
    ok: true,
    cost: 0,
    tiles,
    bad: [],
    apply: (edit) => edit.alter(b.id, { type: id, turn, seed: command.seed ?? b.seed, locked: command.locked ?? b.locked }),
  };
}
