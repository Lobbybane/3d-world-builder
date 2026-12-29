/** Numbers that shape a new map. */
export const TERRAIN = {
  /** Share of land covered by woods, per terrain type. */
  woods: { flat: 0.2, hills: 0.32, islands: 0.26, river: 0.24 },
  /** Size of the hills, in tiles. */
  featureSize: 17,
  hills: { low: -1.6, high: 9 },
  flat: { ponds: 0.23 },
  islands: { sea: -3, count: 8, main: 0.31, small: 0.15, spread: 0.1, peak: 5.5 },
  river: { width: 3.1, wander: 13, depth: -3 },
} as const;

export const MAP_SIZES = [48, 64, 96, 128] as const;
export const DEFAULT_MAP_SIZE = 64;
