/** Stands moving things on roads, bridges and rails, tilted with the slope. */
import { Matrix4 } from 'three';
import { BRIDGE_DECK, LEVEL, ROAD_TOP, TILE } from '../config/scale.ts';
import type { World } from '../sim/world.ts';
import { drawnHeight } from './terrain.ts';

/** Height of the base of the road or track at a point: the same bend that tile models get. */
export function wayHeight(world: World, x: number, z: number): number {
  const tx = Math.min(world.width - 1, Math.max(0, Math.floor(x / TILE)));
  const ty = Math.min(world.height - 1, Math.max(0, Math.floor(z / TILE)));
  const i = world.index(tx, ty);
  if (world.bridge[i]) return world.deck[i] * LEVEL;
  const u = x / TILE - tx;
  const v = z / TILE - ty;
  const nw = drawnHeight(world, tx, ty);
  const ne = drawnHeight(world, tx + 1, ty);
  const sw = drawnHeight(world, tx, ty + 1);
  const se = drawnHeight(world, tx + 1, ty + 1);
  return nw + (ne - nw) * u + (sw - nw) * v + (nw + se - ne - sw) * u * v;
}

export const DECK_DROP = BRIDGE_DECK - ROAD_TOP;

/**
 * Puts a vehicle model, which faces east and is centred on its tile, at a point. `dx, dz` is its
 * heading; `reach` is about half its length, to tilt it between its axles.
 */
export function vehicleMatrix(world: World, x: number, z: number, dx: number, dz: number, reach: number, scale: number, out: Matrix4, lift = 0): Matrix4 {
  const front = wayHeight(world, x + dx * reach, z + dz * reach);
  const back = wayHeight(world, x - dx * reach, z - dz * reach);
  const y = (front + back) / 2 + lift;
  const rise = (front - back) / (2 * reach);
  const flat = 1 / Math.sqrt(1 + rise * rise);
  // Columns: forward, up, right.
  const fx = dx * flat;
  const fy = rise * flat;
  const fz = dz * flat;
  const ux = -dx * rise * flat;
  const uy = flat;
  const uz = -dz * rise * flat;
  const s = scale;
  const c = -TILE / 2;
  // Right is forward crossed with up; for level ground that is (-dz, 0, dx).
  const rx = fy * uz - fz * uy;
  const ry = fz * ux - fx * uz;
  const rz = fx * uy - fy * ux;
  return out.set(
    fx * s, ux * s, rx * s, x + (fx * c + rx * c) * s,
    fy * s, uy * s, ry * s, y + (fy * c + ry * c) * s,
    fz * s, uz * s, rz * s, z + (fz * c + rz * c) * s,
    0, 0, 0, 1,
  );
}
