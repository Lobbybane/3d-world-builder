/** The whole state of a city. Plain data: no Three.js, no DOM. */
import { hash } from './rng.ts';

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
  money = 0;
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
    for (const layer of EDIT_LAYERS) for (const v of this[layer]) mix(v);
    mix(this.tick);
    mix(Math.round(this.money));
    for (const b of [...this.buildings.values()].sort((p, q) => p.y - q.y || p.x - q.x)) {
      for (const v of [b.x, b.y, b.w, b.h, b.turn, b.seed, b.born, Number(b.placed), Number(b.locked)]) mix(v);
      for (let i = 0; i < b.type.length; i++) mix(b.type.charCodeAt(i));
    }
    return h;
  }
}
