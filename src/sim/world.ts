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

/** What changed since the renderer last looked. The sim only adds; the renderer drains. */
export class Changes {
  /** Tiles whose ground shape changed. */
  terrain = new Set<number>();
  /** Tiles whose contents changed (trees, zones, roads). */
  tiles = new Set<number>();
  /** Everything changed (new or loaded city). */
  all = true;

  clear(): void {
    this.terrain.clear();
    this.tiles.clear();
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
  readonly changes = new Changes();

  constructor(options: WorldOptions) {
    this.width = options.width;
    this.height = options.height;
    this.seed = options.seed;
    this.terrain = options.terrain;
    const tiles = this.width * this.height;
    this.corners = new Int8Array((this.width + 1) * (this.height + 1));
    this.trees = new Uint8Array(tiles);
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

  /** Marks the tiles round a corner as reshaped. */
  touchCorner(cx: number, cy: number): void {
    for (let y = cy - 1; y <= cy; y++)
      for (let x = cx - 1; x <= cx; x++) if (this.inside(x, y)) this.changes.terrain.add(this.index(x, y));
  }

  /** A fingerprint of the city, for tests of determinism and undo. */
  fingerprint(): number {
    let h = hash(this.width, this.height, this.seed);
    for (const layer of [this.corners, this.trees]) for (const v of layer) h = Math.imul(h ^ v, 16777619) >>> 0;
    return h;
  }
}
