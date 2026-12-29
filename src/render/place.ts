/** Where models go: matrices that turn, raise and bend tile-based models onto the land. */
import { Matrix4 } from 'three';
import { TILE } from '../config/scale.ts';
import type { World } from '../sim/world.ts';
import { drawnHeight } from './terrain.ts';

export interface Seat {
  matrix: Matrix4;
  /** How far the tile is from being a flat plane; see WARP_VERTEX in material.ts. */
  twist: number;
}

/** Lays a one-tile model on a tile, following its slope. */
export function onTile(world: World, x: number, y: number, lift = 0): Seat {
  const nw = drawnHeight(world, x, y);
  const ne = drawnHeight(world, x + 1, y);
  const sw = drawnHeight(world, x, y + 1);
  const se = drawnHeight(world, x + 1, y + 1);
  const matrix = new Matrix4().set(
    1, 0, 0, x * TILE,
    (ne - nw) / TILE, 1, (sw - nw) / TILE, nw + lift,
    0, 0, 1, y * TILE,
    0, 0, 0, 1,
  );
  return { matrix, twist: (nw + se - ne - sw) / (TILE * TILE) };
}

/** Lays a model flat with its north-west corner on a tile corner, at a height in metres. */
export function atHeight(x: number, y: number, height: number): Seat {
  return { matrix: new Matrix4().makeTranslation(x * TILE, height, y * TILE), twist: 0 };
}

/** Stands a building model of `w` by `h` tiles, turned by quarter turns, with its lot's corner at x, y. */
export function onLot(x: number, y: number, w: number, h: number, turn: number, height: number): Matrix4 {
  const [across, down] = turn % 2 === 0 ? [w, h] : [h, w];
  return new Matrix4()
    .makeTranslation((x + across / 2) * TILE, height, (y + down / 2) * TILE)
    .multiply(new Matrix4().makeRotationY((turn * Math.PI) / 2))
    .multiply(new Matrix4().makeTranslation((-w * TILE) / 2, 0, (-h * TILE) / 2));
}
