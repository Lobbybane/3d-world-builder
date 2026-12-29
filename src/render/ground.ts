/** Heights and positions in the drawn world. North is -z, east is +x, one tile is TILE metres. */
import { Vector3, type Ray } from 'three';
import { LEVEL, MIN_LEVEL, TILE } from '../config/scale.ts';
import type { World } from '../sim/world.ts';

/** Whether a tile's two triangles meet along the north-west to south-east diagonal. */
export function diagonalFromNorthWest(nw: number, ne: number, se: number, sw: number): boolean {
  return Math.abs(nw - se) <= Math.abs(ne - sw);
}

/** Ground height in metres at a point in metres. Outside the map, the nearest edge. */
export function groundHeight(world: World, x: number, z: number): number {
  const gx = Math.min(world.width - 1e-6, Math.max(0, x / TILE));
  const gz = Math.min(world.height - 1e-6, Math.max(0, z / TILE));
  const tx = Math.floor(gx);
  const ty = Math.floor(gz);
  const u = gx - tx;
  const v = gz - ty;
  const [nw, ne, se, sw] = world.tileCorners(tx, ty);
  let level: number;
  if (diagonalFromNorthWest(nw, ne, se, sw))
    level = u > v ? nw + (ne - nw) * u + (se - ne) * v : nw + (se - sw) * u + (sw - nw) * v;
  else level = u + v < 1 ? nw + (ne - nw) * u + (sw - nw) * v : se + (sw - se) * (1 - u) + (ne - se) * (1 - v);
  return level * LEVEL;
}

/** The point where a ray first meets the ground, or null. */
export function pickGround(world: World, ray: Ray, out = new Vector3()): Vector3 | null {
  const { origin, direction } = ray;
  if (direction.y >= -1e-4) return null;
  const top = 15 * LEVEL;
  const bottom = MIN_LEVEL * LEVEL - 1;
  let t = Math.max(0, (top - origin.y) / direction.y);
  const end = (bottom - origin.y) / direction.y;
  const step = 3;
  const w = world.width * TILE;
  const h = world.height * TILE;
  const at = (s: number): number => {
    out.copy(direction).multiplyScalar(s).add(origin);
    if (out.x < 0 || out.z < 0 || out.x >= w || out.z >= h) return Infinity;
    return out.y - Math.max(groundHeight(world, out.x, out.z), 0 - LEVEL * 0.42);
  };
  let before = t;
  for (; t <= end; t += step) {
    if (at(t) <= 0) {
      let lo = before;
      let hi = t;
      for (let i = 0; i < 12; i++) {
        const mid = (lo + hi) / 2;
        if (at(mid) <= 0) hi = mid;
        else lo = mid;
      }
      return at(hi) === Infinity ? null : out;
    }
    before = t;
  }
  return null;
}
