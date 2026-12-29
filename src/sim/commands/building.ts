/** Placing buildings by hand, and changing ones that stand. */
import { buildingType } from '../../config/buildings.ts';
import { cornerHeld, reshape } from '../grading.ts';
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

/** The level a lot can be flattened to with the least digging, and the land that has to move. */
export function levelLot(world: World, x: number, y: number, w: number, h: number): Map<number, number> | null {
  const corners: number[] = [];
  for (let cy = y; cy <= y + h; cy++) for (let cx = x; cx <= x + w; cx++) corners.push(world.cornerIndex(cx, cy));
  const levels = corners.map((c) => world.corners[c]);
  if (levels.every((l) => l === levels[0]) && levels[0] >= 0) return new Map();
  const held = corners.filter((c) => cornerHeld(world, c)).map((c) => world.corners[c]);
  if (held.some((l) => l !== held[0])) return null;
  const mean = Math.max(0, Math.round(levels.reduce((a, b) => a + b, 0) / levels.length));
  const tries = held.length ? [held[0]] : [mean, mean + 1, Math.max(0, mean - 1)];
  for (const level of tries) {
    if (level < 0) continue;
    const result = reshape(world, new Map(corners.map((c) => [c, level])));
    if (result) return result;
  }
  return null;
}

function nearWater(world: World, x: number, y: number, w: number, h: number): boolean {
  for (let ty = y - 1; ty <= y + h; ty++)
    for (let tx = x - 1; tx <= x + w; tx++) if (world.inside(tx, ty) && world.isWater(tx, ty)) return true;
  return false;
}

export function planBuilding(world: World, command: PlaceBuilding): Plan {
  const type = buildingType(command.id);
  const { w, h } = turnedSize(command.id, command.turn);
  const { x, y } = command;
  const tiles: number[] = [];
  for (let ty = y; ty < y + h; ty++) for (let tx = x; tx < x + w; tx++) if (world.inside(tx, ty)) tiles.push(world.index(tx, ty));
  if (tiles.length < w * h) return refuse('It does not fit on the map', tiles);
  const taken = tiles.filter((i) => world.road[i] || world.rail[i] || world.buildingAt[i] || world.wall[i] || world.wire[i]);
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
      }
      edit.addBuilding(newBuilding(edit.world, { type: command.id, x, y, w, h, turn: command.turn, seed: command.seed, placed: true }));
    },
  };
}

export function newBuilding(world: World, b: Pick<Building, 'type' | 'x' | 'y' | 'w' | 'h' | 'turn' | 'seed' | 'placed'>): Building {
  return { id: world.nextBuilding++, ...b, locked: false, born: world.tick };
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
