/** The whole state of a city. Plain data: no Three.js, no DOM. */
import { BUDGET, DEMAND, WELLBEING } from '../config/balance.ts';
import { hash, Rng } from './rng.ts';
import { DEFAULT_SETTINGS, type Settings } from './settings.ts';

export const TERRAIN_TYPES = ['flat', 'hills', 'islands', 'river'] as const;
export type TerrainType = (typeof TERRAIN_TYPES)[number];

export const TREE_SPECIES = 8;

/** Compass order used for every neighbour mask: bit 0 north (-y), 1 east (+x), 2 south, 3 west. */
export const DIRECTIONS = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
] as const;

/** What is on a tile's road layer. */
export const Road = { None: 0, Street: 1, Motorway: 2 } as const;

/** Layers a player's edit can write to, one value per tile (corners: one per tile corner). */
export const EDIT_LAYERS = ['corners', 'trees', 'road', 'bridge', 'deck', 'rail', 'junction', 'zone', 'wire', 'wall'] as const;
export type EditLayer = (typeof EDIT_LAYERS)[number];

/** Layers the simulation works out for itself, one value per tile. */
export const RESULT_LAYERS = [
  'power', 'water', 'fire', 'police', 'health', 'education', 'parks', 'pollution', 'noise', 'crime', 'landValue', 'traffic', 'transit',
] as const;
export type ResultLayer = (typeof RESULT_LAYERS)[number];

/** How many people and jobs can be reached from each road tile; trips being added up. */
export const REACH_LAYERS = ['reachHomes', 'reachJobs', 'reachShops', 'reachIndustry', 'flow'] as const;

/** Zone kinds. A zone layer value of kind + 3 is the same zone kept low. */
export const Zone = { None: 0, Homes: 1, Shops: 2, Industry: 3 } as const;
export function zoneKind(value: number): number {
  return value > 3 ? value - 3 : value;
}

export interface Loan {
  left: number;
  monthly: number;
}

export interface MonthRecord {
  population: number;
  jobs: number;
  money: number;
  income: number;
  spending: number;
}

/** Where a month's money went. Income is positive, spending negative. */
export interface Ledger {
  grant: number;
  homes: number;
  shops: number;
  industry: number;
  roads: number;
  services: number;
  parks: number;
  transport: number;
  loans: number;
  building: number;
}
export const emptyLedger = (): Ledger => ({ grant: 0, homes: 0, shops: 0, industry: 0, roads: 0, services: 0, parks: 0, transport: 0, loans: 0, building: 0 });

export interface Stats {
  population: number;
  jobs: number;
  shopJobs: number;
  industryJobs: number;
  abandoned: number;
  burning: number;
  /** 0 to 100. */
  happiness: number;
  /** Average fill of busy roads, 0 to 100 and beyond. */
  congestion: number;
  powerMade: number;
  powerUsed: number;
  waterMade: number;
  waterUsed: number;
  riders: number;
}

export interface Trip {
  path: Int32Array;
  kind: 'work' | 'shop' | 'goods' | 'visit';
}

export interface Building {
  id: number;
  /** Key in the building catalogue. */
  type: string;
  /** North-west tile, and the size it covers after turning. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Quarter turns, anticlockwise seen from above. */
  turn: number;
  /** Picks its paint. */
  seed: number;
  /** Placed by the player, so it ignores zoning and demand. */
  placed: boolean;
  /** Never changes, grows or empties. */
  locked: boolean;
  /** Tick it was built. */
  born: number;
  /** Residents or workers now. */
  people: number;
  /** 0 to 100. Falls when it is missing something, and it empties at the bottom. */
  health: number;
  abandoned: boolean;
  /** Days its fire has left, or 0. */
  burning: number;
  /** The street tile at its door, or -1. */
  door: number;
}

/** What changed since the renderer last looked. The sim only adds; the renderer drains. */
export class Changes {
  /** Tiles whose ground shape changed. */
  terrain = new Set<number>();
  /** Tiles whose contents changed (trees, zones, roads). */
  tiles = new Set<number>();
  /** Buildings added, removed or altered. */
  buildings = new Set<number>();
  /** Everything changed (new or loaded city). */
  all = true;

  clear(): void {
    this.terrain.clear();
    this.tiles.clear();
    this.buildings.clear();
    this.all = false;
  }
}

export interface WorldOptions {
  width: number;
  height: number;
  seed: number;
  terrain: TerrainType;
}

export class World {
  readonly width: number;
  readonly height: number;
  readonly seed: number;
  readonly terrain: TerrainType;
  /** Ground level at tile corners, (width + 1) x (height + 1). Below 0 is under water. */
  readonly corners: Int8Array;
  /** Tree species on a tile, 1 to TREE_SPECIES, or 0 for none. */
  readonly trees: Uint8Array;
  readonly road: Uint8Array;
  /** 0 for none, else 1 + style * 2 + axis (0 east-west, 1 north-south). */
  readonly bridge: Uint8Array;
  /** Level of the running surface where there is a bridge. */
  readonly deck: Int8Array;
  readonly rail: Uint8Array;
  /** Traffic control the player chose for a road tile, 0 for none. */
  readonly junction: Uint8Array;
  readonly zone: Uint8Array;
  /** Decorative power lines and flood walls. */
  readonly wire: Uint8Array;
  readonly wall: Uint8Array;
  /** Id of the building on a tile, or 0. */
  readonly buildingAt: Int32Array;
  readonly buildings = new Map<number, Building>();
  nextBuilding = 1;
  tick = 0;
  money = BUDGET.start;
  settings: Settings = { ...DEFAULT_SETTINGS };
  readonly rng: Rng;
  /** Tax in percent for each zone kind. */
  readonly taxes: [number, number, number, number] = [0, DEMAND.usualTax, DEMAND.usualTax, DEMAND.usualTax];
  loans: Loan[] = [];
  /** Money moved so far this month, and in the whole of last month. */
  ledger: Ledger = emptyLedger();
  lastLedger: Ledger = emptyLedger();
  history: MonthRecord[] = [];
  /** What services get of what they need, in percent. Falls only in debt. */
  funding = 100;
  /** From -100 to 100 for each zone kind. */
  readonly demand: [number, number, number, number] = [0, 0, 0, 0];
  stats: Stats = {
    population: 0, jobs: 0, shopJobs: 0, industryJobs: 0, abandoned: 0, burning: 0, happiness: WELLBEING.start, congestion: 0,
    powerMade: 0, powerUsed: 0, waterMade: 0, waterUsed: 0, riders: 0,
  };
  /** 0 to 100 unless noted. Power and water: 0 not reached, 1 reached but running short, 2 supplied. */
  readonly power: Uint8Array;
  readonly water: Uint8Array;
  readonly fire: Uint8Array;
  readonly police: Uint8Array;
  readonly health: Uint8Array;
  readonly education: Uint8Array;
  readonly parks: Uint8Array;
  readonly pollution: Uint8Array;
  readonly noise: Uint8Array;
  readonly crime: Uint8Array;
  readonly landValue: Uint8Array;
  /** How full a road tile is; 100 is full, up to 250. */
  readonly traffic: Uint8Array;
  /** Share of trips that take public transport from here, in percent. */
  readonly transit: Uint8Array;
  readonly reachHomes: Float32Array;
  readonly reachJobs: Float32Array;
  readonly reachShops: Float32Array;
  readonly reachIndustry: Float32Array;
  readonly flow: Float32Array;
  /** Next road tile whose trips will be worked out. */
  tripCursor = 0;
  /** A sample of recent trips, for the cars on screen. Not part of a saved city. */
  readonly trips: Trip[] = [];
  /** Counts changes to roads, so that anything remembered about them can be worked out again. */
  roadVersion = 1;
  readonly changes = new Changes();

  constructor(options: WorldOptions) {
    this.width = options.width;
    this.height = options.height;
    this.seed = options.seed;
    this.terrain = options.terrain;
    const tiles = this.width * this.height;
    this.corners = new Int8Array((this.width + 1) * (this.height + 1));
    this.trees = new Uint8Array(tiles);
    this.road = new Uint8Array(tiles);
    this.bridge = new Uint8Array(tiles);
    this.deck = new Int8Array(tiles);
    this.rail = new Uint8Array(tiles);
    this.junction = new Uint8Array(tiles);
    this.zone = new Uint8Array(tiles);
    this.wire = new Uint8Array(tiles);
    this.wall = new Uint8Array(tiles);
    this.buildingAt = new Int32Array(tiles);
    this.rng = new Rng(hash(options.seed, 4711));
    const bytes = (): Uint8Array => new Uint8Array(tiles);
    const floats = (): Float32Array => new Float32Array(tiles);
    [this.power, this.water, this.fire, this.police, this.health, this.education, this.parks] = [bytes(), bytes(), bytes(), bytes(), bytes(), bytes(), bytes()];
    [this.pollution, this.noise, this.crime, this.landValue, this.traffic, this.transit] = [bytes(), bytes(), bytes(), bytes(), bytes(), bytes()];
    [this.reachHomes, this.reachJobs, this.reachShops, this.reachIndustry, this.flow] = [floats(), floats(), floats(), floats(), floats()];
  }

  get size(): number {
    return this.width * this.height;
  }

  inside(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  index(x: number, y: number): number {
    return y * this.width + x;
  }

  cornerIndex(x: number, y: number): number {
    return y * (this.width + 1) + x;
  }

  cornerLevel(x: number, y: number): number {
    return this.corners[y * (this.width + 1) + x];
  }

  /** The four corner levels of a tile: north-west, north-east, south-east, south-west. */
  tileCorners(x: number, y: number): [number, number, number, number] {
    const i = this.cornerIndex(x, y);
    const below = i + this.width + 1;
    return [this.corners[i], this.corners[i + 1], this.corners[below + 1], this.corners[below]];
  }

  isFlat(x: number, y: number): boolean {
    const [a, b, c, d] = this.tileCorners(x, y);
    return a === b && b === c && c === d;
  }

  /** Whether any of the tile is under water. */
  isWater(x: number, y: number): boolean {
    const [a, b, c, d] = this.tileCorners(x, y);
    return Math.min(a, b, c, d) < 0;
  }

  /** Every tile a building covers. */
  *tilesOf(b: Pick<Building, 'x' | 'y' | 'w' | 'h'>): Generator<number> {
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) yield this.index(x, y);
  }

  addBuilding(b: Building): void {
    this.buildings.set(b.id, b);
    for (const i of this.tilesOf(b)) this.buildingAt[i] = b.id;
    this.changes.buildings.add(b.id);
  }

  removeBuilding(id: number): void {
    const b = this.buildings.get(id);
    if (!b) return;
    this.buildings.delete(id);
    for (const i of this.tilesOf(b)) this.buildingAt[i] = 0;
    this.changes.buildings.add(id);
  }

  /** Marks the tiles round a corner as reshaped. */
  touchCorner(cx: number, cy: number): void {
    for (let y = cy - 1; y <= cy; y++)
      for (let x = cx - 1; x <= cx; x++) if (this.inside(x, y)) this.changes.terrain.add(this.index(x, y));
  }

  /** A fingerprint of the city, for tests of determinism and undo. */
  fingerprint(): number {
    let h = hash(this.width, this.height, this.seed);
    const mix = (v: number): void => {
      h = Math.imul(h ^ v, 16777619) >>> 0;
    };
    for (const layer of [...EDIT_LAYERS, ...RESULT_LAYERS]) for (const v of this[layer]) mix(v);
    for (const layer of REACH_LAYERS) for (const v of this[layer]) mix(Math.round(v * 8));
    mix(this.tick);
    mix(this.rng.state);
    mix(Math.round(this.money));
    for (const b of [...this.buildings.values()].sort((p, q) => p.y - q.y || p.x - q.x)) {
      for (const v of [b.x, b.y, b.w, b.h, b.turn, b.seed, b.born, b.people, b.health, b.burning, Number(b.placed), Number(b.locked), Number(b.abandoned)]) mix(v);
      for (let i = 0; i < b.type.length; i++) mix(b.type.charCodeAt(i));
    }
    return h;
  }
}
