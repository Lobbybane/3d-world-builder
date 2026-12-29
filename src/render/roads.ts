/** Draws roads and bridges from the sim's road layers, choosing the piece that fits its neighbours. */
import { Vector4 } from 'three';
import { BRIDGE_STYLES } from '../config/roads.ts';
import { BRIDGE_DECK, LEVEL, ROAD_TOP } from '../config/scale.ts';
import { bridgeAxis, roadMask } from '../sim/network.ts';
import { DIRECTIONS, type World } from '../sim/world.ts';
import type { ModelBatch } from './modelBatch.ts';
import { atHeight, onTile, type Seat } from './place.ts';

export interface Piece extends Seat {
  model: string;
}

export const two = (n: number): string => String(n).padStart(2, '0');

/** Everything that stands on a road tile. */
export function roadPieces(world: World, i: number): Piece[] {
  if (!world.road[i]) return [];
  const x = i % world.width;
  const y = Math.floor(i / world.width);
  const axis = bridgeAxis(world, i);
  if (axis >= 0) {
    const style = BRIDGE_STYLES[(world.bridge[i] - 1) >> 1] ?? BRIDGE_STYLES[0];
    const step = axis === 0 ? DIRECTIONS[1] : DIRECTIONS[2];
    const more = (d: number): boolean =>
      world.inside(x + step.x * d, y + step.y * d) && bridgeAxis(world, world.index(x + step.x * d, y + step.y * d)) === axis;
    const part = !more(-1) ? 's' : more(1) ? 'm' : 'e';
    return [{ model: `bridges/${style.model}_l1_1x1_${axis === 0 ? 'x' : 'y'}${part}`, ...atHeight(x, y, world.deck[i] * LEVEL - BRIDGE_DECK + ROAD_TOP) }];
  }
  return [{ model: `roads/road_l1_1x1_m${two(roadMask(world, i))}`, ...onTile(world, x, y) }];
}

/** A set of pieces per tile, kept in step with the sim. */
export class TilePieces {
  private readonly batch: ModelBatch;
  private readonly pieces: (world: World, tile: number) => Piece[];
  private readonly handles = new Map<number, number[]>();

  constructor(batch: ModelBatch, pieces: (world: World, tile: number) => Piece[]) {
    this.batch = batch;
    this.pieces = pieces;
  }

  rebuild(world: World): void {
    this.batch.removeAll();
    this.handles.clear();
    for (let i = 0; i < world.size; i++) this.put(world, i);
  }

  /** Redraws tiles and the neighbours whose shape depends on them. */
  update(world: World, tiles: Iterable<number>): void {
    const dirty = new Set<number>();
    for (const i of tiles) {
      dirty.add(i);
      const x = i % world.width;
      const y = Math.floor(i / world.width);
      for (const d of DIRECTIONS) if (world.inside(x + d.x, y + d.y)) dirty.add(world.index(x + d.x, y + d.y));
    }
    for (const i of dirty) {
      for (const h of this.handles.get(i) ?? []) this.batch.remove(h);
      this.handles.delete(i);
      this.put(world, i);
    }
  }

  private put(world: World, i: number): void {
    const list = this.pieces(world, i);
    if (list.length) this.handles.set(i, list.map((p) => this.batch.add(p.model, p.matrix, new Vector4(p.twist, 0, 0, 1))));
  }
}
