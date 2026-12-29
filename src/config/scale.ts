/** World scale. It comes from the vendored models, which are built in metres on 13 m tiles. */
export const TILE = 13;
/** Height of one terrain level in metres. */
export const LEVEL = 2.6536;
/** Height of a bridge model's running surface above its own origin, in metres. */
export const BRIDGE_DECK = 4.9755;
/** Height of the road surface above the ground it lies on. */
export const ROAD_TOP = 0.332;
/** Still water sits just below level 0, so level 0 land reads as a shore. */
export const WATER_SURFACE = -0.42 * LEVEL;
/** Terrain levels a corner may take. */
export const MIN_LEVEL = -4;
export const MAX_LEVEL = 14;
/** Tiles along one side of a render chunk. */
export const CHUNK = 16;
