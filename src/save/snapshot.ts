/**
 * Turns a city into plain JSON and back. Every save carries a version number; when the format
 * changes, add a step to UPGRADES so that old cities keep opening.
 */
import { MAX_LEVEL, MIN_LEVEL } from '../config/scale.ts';
import { BRIDGE_STYLES, JUNCTIONS } from '../config/roads.ts';
import { BUILDINGS } from '../config/buildings.ts';
import { DEFAULT_SETTINGS, SEASONS, TIMES, WEATHERS, type Settings } from '../sim/settings.ts';
import { EDIT_LAYERS, REACH_LAYERS, RESULT_LAYERS, TERRAIN_TYPES, TREE_SPECIES, World, type Building, type Ledger, type Loan, type MonthRecord, type Stats, type TerrainType } from '../sim/world.ts';

export const SAVE_VERSION = 1;
const FORMAT = 'cosy-city';
const LIMITS = { least: 16, most: 256 };

export interface Snapshot {
  format: typeof FORMAT;
  version: number;
  name: string;
  savedAt: string;
  width: number;
  height: number;
  seed: number;
  terrain: TerrainType;
  tick: number;
  money: number;
  rng: number;
  nextBuilding: number;
  tripCursor: number;
  funding: number;
  settings: Settings;
  taxes: number[];
  demand: number[];
  loans: Loan[];
  ledger: Ledger;
  lastLedger: Ledger;
  history: MonthRecord[];
  stats: Stats;
  buildings: Building[];
  /** Tile layers as base64. */
  layers: Record<string, string>;
}

/** A problem with a file, worded for the player. */
export class SaveError extends Error {}

/** The highest value each tile layer can hold, so that a damaged file cannot upset the picture. */
const MOST = { trees: TREE_SPECIES, road: 2, bridge: BRIDGE_STYLES.length * 2, rail: 1, junction: JUNCTIONS.length - 1, zone: 6, wire: 1, wall: 1 } as const;

const LAYERS = [...EDIT_LAYERS, ...RESULT_LAYERS, ...REACH_LAYERS] as const;

function encode(array: Uint8Array | Int8Array | Float32Array): string {
  const bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
  let text = '';
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(text);
}

function decode(text: string, into: Uint8Array | Int8Array | Float32Array): void {
  const raw = atob(text);
  if (raw.length !== into.byteLength) throw new SaveError('This city file is damaged');
  const bytes = new Uint8Array(into.buffer, into.byteOffset, into.byteLength);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
}

export function takeSnapshot(world: World, name: string, savedAt = new Date()): Snapshot {
  return structuredClone({
    format: FORMAT, version: SAVE_VERSION, name, savedAt: savedAt.toISOString(),
    width: world.width, height: world.height, seed: world.seed, terrain: world.terrain,
    tick: world.tick, money: world.money, rng: world.rng.state, nextBuilding: world.nextBuilding, tripCursor: world.tripCursor, funding: world.funding,
    settings: world.settings, taxes: [...world.taxes], demand: [...world.demand], loans: world.loans, ledger: world.ledger, lastLedger: world.lastLedger,
    history: world.history, stats: world.stats, buildings: [...world.buildings.values()],
    layers: Object.fromEntries(LAYERS.map((layer) => [layer, encode(world[layer])])),
  } satisfies Snapshot);
}

/** Each step turns a save of that version into the next one. */
export const UPGRADES: Record<number, (old: Record<string, unknown>) => Record<string, unknown>> = {};

export function upgrade(data: Record<string, unknown>, steps = UPGRADES, latest = SAVE_VERSION): Record<string, unknown> {
  let version = Number(data['version']);
  if (!Number.isInteger(version) || version < 1) throw new SaveError('This city file is damaged');
  if (version > latest) throw new SaveError('This city was saved by a newer version of the game');
  let now = data;
  for (; version < latest; version++) {
    const step = steps[version];
    if (!step) throw new SaveError('This city file is too old to open');
    now = { ...step(now), version: version + 1 };
  }
  return now;
}

const num = (v: unknown, low: number, high: number, otherwise: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(high, Math.max(low, v)) : otherwise);
const whole = (v: unknown, low: number, high: number, otherwise: number): number => Math.round(num(v, low, high, otherwise));

/** Settings from a file, with today's defaults for anything missing or unknown. */
function readSettings(raw: unknown): Settings {
  const given = (raw ?? {}) as Partial<Record<keyof Settings, unknown>>;
  const pick = <T>(key: keyof Settings, allowed: readonly T[], otherwise: T): T => (allowed.includes(given[key] as T) ? (given[key] as T) : otherwise);
  const d = DEFAULT_SETTINGS;
  const flag = [true, false] as const;
  return {
    money: pick('money', ['unlimited', 'budget'], d.money), demand: pick('demand', ['real', 'high'], d.demand),
    utilities: pick('utilities', flag, d.utilities), pollution: pick('pollution', flag, d.pollution), crime: pick('crime', flag, d.crime), fire: pick('fire', flag, d.fire),
    time: pick('time', TIMES, d.time), weather: pick('weather', WEATHERS, d.weather), season: pick('season', SEASONS, d.season),
  };
}

/** Copies the numbers a record should have; anything else in the file is ignored. */
function readNumbers<T extends object>(raw: unknown, into: T): T {
  const given = (raw ?? {}) as Record<string, unknown>;
  for (const key of Object.keys(into)) (into as Record<string, number>)[key] = num(given[key], -1e12, 1e12, (into as Record<string, number>)[key]);
  return into;
}

/** Rebuilds a city. Throws SaveError with a plain explanation if the data cannot be trusted. */
export function openSnapshot(raw: unknown): { world: World; name: string } {
  if (typeof raw !== 'object' || raw === null || (raw as Snapshot).format !== FORMAT) throw new SaveError('This is not a city file');
  const s = upgrade(raw as Record<string, unknown>) as unknown as Snapshot;
  for (const side of [s.width, s.height]) if (!Number.isInteger(side) || side < LIMITS.least || side > LIMITS.most) throw new SaveError('This city file is damaged');
  if (!TERRAIN_TYPES.includes(s.terrain) || typeof s.layers !== 'object' || !Array.isArray(s.buildings)) throw new SaveError('This city file is damaged');
  const world = new World({ width: s.width, height: s.height, seed: whole(s.seed, 0, 2 ** 32 - 1, 1), terrain: s.terrain });
  try {
    for (const layer of LAYERS) if (typeof s.layers[layer] === 'string') decode(s.layers[layer], world[layer]);
  } catch {
    throw new SaveError('This city file is damaged');
  }
  for (let i = 0; i < world.corners.length; i++) world.corners[i] = Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, world.corners[i]));
  for (const [layer, most] of Object.entries(MOST) as [keyof typeof MOST, number][]) for (let i = 0; i < world.size; i++) if (world[layer][i] > most) world[layer][i] = 0;
  world.tick = whole(s.tick, 0, 1e9, 0);
  world.money = num(s.money, -1e12, 1e12, 0);
  world.rng.state = whole(s.rng, 0, 2 ** 32 - 1, 1);
  world.tripCursor = whole(s.tripCursor, 0, world.size - 1, 0);
  world.funding = num(s.funding, 0, 100, 100);
  world.settings = readSettings(s.settings);
  for (let k = 1; k <= 3; k++) {
    world.taxes[k] = num(s.taxes?.[k], 0, 100, world.taxes[k]);
    world.demand[k] = num(s.demand?.[k], -100, 100, 0);
  }
  world.loans = (Array.isArray(s.loans) ? s.loans : []).slice(0, 50).map((l) => readNumbers(l, { left: 0, monthly: 0 }));
  readNumbers(s.ledger, world.ledger);
  readNumbers(s.lastLedger, world.lastLedger);
  world.history = (Array.isArray(s.history) ? s.history : []).slice(-1200).map((m) => readNumbers(m, { population: 0, jobs: 0, money: 0, income: 0, spending: 0 }));
  readNumbers(s.stats, world.stats);
  let next = 1;
  for (const b of s.buildings) {
    // A building this version does not know, or that overlaps another, is left out.
    if (!b || !BUILDINGS.has(b.type) || ![b.id, b.x, b.y, b.w, b.h].every(Number.isInteger) || b.id < 1 || b.w < 1 || b.h < 1 || world.buildings.has(b.id)) continue;
    if (!world.inside(b.x, b.y) || !world.inside(b.x + b.w - 1, b.y + b.h - 1)) continue;
    const type = BUILDINGS.get(b.type)!;
    const turn = whole(b.turn, 0, 3, 0);
    if ((turn % 2 ? type.h : type.w) !== b.w || (turn % 2 ? type.w : type.h) !== b.h || [...world.tilesOf(b)].some((i) => world.buildingAt[i])) continue;
    world.addBuilding({
      id: b.id, type: b.type, x: b.x, y: b.y, w: b.w, h: b.h, turn, seed: whole(b.seed, 0, 2 ** 32 - 1, 1), placed: b.placed === true, locked: b.locked === true,
      born: whole(b.born, 0, 1e9, 0), people: num(b.people, 0, 1e5, 0), health: num(b.health, 0, 100, 50), abandoned: b.abandoned === true, burning: whole(b.burning, 0, 1000, 0),
      door: whole(b.door, -1, world.size - 1, -1),
    });
    next = Math.max(next, b.id + 1);
  }
  world.nextBuilding = Math.max(next, whole(s.nextBuilding, 1, 1e9, 1));
  return { world, name: typeof s.name === 'string' && s.name.trim() ? s.name.trim().slice(0, 40) : 'My city' };
}
