/** Builds a new map from a seed, and keeps the ground gentle when it is reshaped. */
import { MAX_LEVEL, MIN_LEVEL } from '../config/scale.ts';
import { TERRAIN } from '../config/terrain.ts';
import { Rng, fractalNoise, hash, hash01, noise } from './rng.ts';
import { TREE_SPECIES, World, type WorldOptions } from './world.ts';

export function createWorld(options: WorldOptions): World {
  const world = new World(options);
  shapeLand(world);
  settle(world);
  plantWoods(world);
  return world;
}

function smooth(edge0: number, edge1: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function shapeLand(world: World): void {
  const { width, height, seed } = world;
  const rng = new Rng(hash(seed, 1));
  const f = TERRAIN.featureSize;
  let level: (x: number, y: number) => number;

  switch (world.terrain) {
    case 'flat':
      level = (x, y) => {
        const n = fractalNoise(x / (f * 1.1), y / (f * 1.1), seed, 3);
        const pond = smooth(TERRAIN.flat.ponds + 0.05, TERRAIN.flat.ponds - 0.04, n);
        const rise = smooth(0.66, 0.86, n) * 2.4;
        return 0.6 + rise - pond * 3.4;
      };
      break;
    case 'hills':
      level = (x, y) => {
        const n = fractalNoise(x / (f * 1.35), y / (f * 1.35), seed, 3);
        // Ease the middle out into broad shelves, so there is always flat land to build on.
        const shelf = smooth(0.42, 0.92, n);
        const dip = smooth(0.34, 0.2, n);
        return 0.7 + shelf * TERRAIN.hills.high * 1.25 + dip * (TERRAIN.hills.low * 2);
      };
      break;
    case 'islands': {
      const span = Math.min(width, height);
      const centres = [{ x: width * (0.42 + rng.float() * 0.16), y: height * (0.42 + rng.float() * 0.16), r: span * TERRAIN.islands.main }];
      const wanted = TERRAIN.islands.count + Math.floor(width / 64);
      for (let tries = 0; tries < 400 && centres.length < wanted; tries++) {
        const next = {
          x: width * (0.08 + rng.float() * 0.84),
          y: height * (0.08 + rng.float() * 0.84),
          r: span * (TERRAIN.islands.small + rng.float() * TERRAIN.islands.spread),
        };
        if (centres.every((c) => Math.hypot(c.x - next.x, c.y - next.y) > (c.r + next.r) * 0.86)) centres.push(next);
      }
      level = (x, y) => {
        const wx = x + (fractalNoise(x / 9, y / 9, seed + 5, 3) - 0.5) * 11;
        const wy = y + (fractalNoise(x / 9, y / 9, seed + 9, 3) - 0.5) * 11;
        // The nearest island wins; where two are equally near, a channel runs between them.
        let land = 0;
        let next = 0;
        for (const c of centres) {
          const near = 1 - Math.hypot(wx - c.x, wy - c.y) / c.r;
          if (near > land) {
            next = land;
            land = near;
          } else next = Math.max(next, near);
        }
        if (next > 0) land = Math.min(land, (land - next) * 1.1 - 0.05);
        if (land <= 0) return TERRAIN.islands.sea;
        const hill = smooth(0.5, 0.85, noise(x / 12, y / 12, seed + 31)) * smooth(0.25, 0.7, land);
        return land < 0.12 ? -1 + land * 8 : 0.6 + hill * TERRAIN.islands.peak;
      };
      break;
    }
    case 'river': {
      const across = rng.chance(0.5);
      const phase = rng.float() * 100;
      const length = across ? width : height;
      const middle = (across ? height : width) * (0.4 + rng.float() * 0.2);
      const line = new Float64Array(length + 1).map(
        (_, i) => middle + (fractalNoise(phase + i / 15, 3.5, seed + 77, 2) - 0.5) * TERRAIN.river.wander * 2.6,
      );
      level = (x, y) => {
        const along = across ? x : y;
        const side = Math.abs((across ? y : x) - line[along]);
        const w = TERRAIN.river.width + (noise(along / 7, 9.5, seed + 78) - 0.5) * 2;
        if (side < w) return TERRAIN.river.depth + smooth(w * 0.3, w, side) * 2.2;
        const away = smooth(w + 3, w + 17, side);
        const n = fractalNoise(x / f, y / f, seed, 3);
        return 0.6 + away * smooth(0.5, 0.85, n) * 5.5;
      };
      break;
    }
  }

  for (let y = 0; y <= height; y++)
    for (let x = 0; x <= width; x++)
      world.corners[world.cornerIndex(x, y)] = Math.max(MIN_LEVEL, Math.min(MAX_LEVEL, Math.round(level(x, y))));
}

/** Lowers corners until no two neighbours differ by more than one level. */
function settle(world: World): void {
  const { width, height, corners } = world;
  const row = width + 1;
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y <= height; y++)
      for (let x = 0; x <= width; x++) {
        const i = y * row + x;
        if (x > 0) corners[i] = Math.min(corners[i], corners[i - 1] + 1);
        if (y > 0) corners[i] = Math.min(corners[i], corners[i - row] + 1);
      }
    for (let y = height; y >= 0; y--)
      for (let x = width; x >= 0; x--) {
        const i = y * row + x;
        if (x < width) corners[i] = Math.min(corners[i], corners[i + 1] + 1);
        if (y < height) corners[i] = Math.min(corners[i], corners[i + row] + 1);
      }
  }
}

/** Grows woods in clumps, each clump leaning towards a few species. */
function plantWoods(world: World): void {
  const { width, height, seed } = world;
  const share = TERRAIN.woods[world.terrain];
  const values: number[] = [];
  const density = new Float64Array(width * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = world.index(x, y);
      density[i] = fractalNoise(x / 8, y / 8, seed + 200, 3) + hash01(x, y, seed + 201) * 0.16;
      if (!world.isWater(x, y)) values.push(density[i]);
    }
  values.sort((a, b) => a - b);
  const cut = values[Math.floor(values.length * (1 - share))] ?? 2;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = world.index(x, y);
      if (world.isWater(x, y) || density[i] < cut) continue;
      world.trees[i] = woodSpecies(x, y, seed);
    }
}

/** The kind of tree that suits a spot: neighbours tend to match. */
export function woodSpecies(x: number, y: number, seed: number): number {
  const stand = noise(x / 6, y / 6, seed + 300) * 0.75 + hash01(x, y, seed + 301) * 0.25;
  return 1 + Math.min(TREE_SPECIES - 1, Math.floor(stand * 1.18 * TREE_SPECIES) % TREE_SPECIES);
}
