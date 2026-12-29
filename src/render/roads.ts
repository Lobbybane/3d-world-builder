/** Draws roads and bridges from the sim's road layers, choosing the piece that fits its neighbours. */
import { Vector4 } from 'three';
import { BRIDGE_STYLES, JUNCTIONS } from '../config/roads.ts';
import { BRIDGE_DECK, LEVEL, ROAD_TOP } from '../config/scale.ts';
import { bridgeAxis, controlAt, isStraight, motorwayMask, railMask, roadMask, sidesWhere } from '../sim/network.ts';
import { DIRECTIONS, Road, type World } from '../sim/world.ts';
import type { ModelBatch } from './modelBatch.ts';
import { atHeight, onTile, type Seat } from './place.ts';

export interface Piece extends Seat {
  model: string;
}

export const two = (n: number): string => String(n).padStart(2, '0');

/** Side of a straight street that has a lamp: every other tile, changing sides. */
export function lampSide(x: number, y: number, mask: number): number {
  const [run, across] = mask === 10 ? [x, y] : [y, x];
  if (!isStraight(mask) || run % 2) return -1;
  const flip = (run / 2 + across) % 2 === 1;
  return mask === 10 ? (flip ? 2 : 0) : flip ? 1 : 3;
}

/** Everything that runs over a tile: roads, rails, crossings, power lines and flood walls. */
export function roadPieces(world: World, i: number): Piece[] {
  const pieces: Piece[] = [];
  const seat = (lift = 0): Seat => onTile(world, i % world.width, Math.floor(i / world.width), lift);
  const add = (model: string, lift = 0): void => void pieces.push({ model, ...seat(lift) });
  if (world.wire[i]) add(`utilities/powerline_l1_1x1_m${two(sidesWhere(world, i, (n) => world.wire[n] > 0))}`);
  if (world.wall[i]) add(`utilities/floodwall_l1_1x1_m${two(sidesWhere(world, i, (n) => world.wall[n] > 0))}`);
  if (world.road[i]) pieces.push(...streetPieces(world, i));
  if (world.rail[i]) add(`rail/${world.road[i] ? 'crossing' : 'rail'}_l1_1x1_m${two(railMask(world, i))}`, RAIL_LIFT);
  return pieces;
}

/** Track lies on a bed of stones; see ballast.ts. */
const RAIL_LIFT = 0.12;

function streetPieces(world: World, i: number): Piece[] {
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
  const seat = onTile(world, x, y);
  if (world.road[i] === Road.Motorway) return [{ model: `motorway/motorway_l1_1x1_m${two(motorwayMask(world, i) | roadMask(world, i))}`, ...onTile(world, x, y, 0.05) }];
  const mask = roadMask(world, i);
  const way = mask === 10 ? 'x' : 'y';
  const style = JUNCTIONS[controlAt(world, i)];
  const plain = `roads/road_l1_1x1_m${two(mask)}`;
  if (style) {
    if (style.id === 'roundabout') return [{ model: `roads/roundabout_l1_1x1_m${two(mask)}`, ...seat }];
    if (style.id === 'trafficlights') return [`roads/signals_l1_1x1_m${two(mask)}`, `roads/trafficlights_l1_1x1_m${two(mask)}`].map((model) => ({ model, ...seat }));
    const camera = style.id.startsWith('speedcamera');
    return [camera ? plain : `roads/${style.id}road_l1_1x1_${way}`, `roads/${style.id}_l1_1x1_${way}`].map((model) => ({ model, ...seat }));
  }
  const pieces: Piece[] = [{ model: plain, ...seat }];
  const onto = sidesWhere(world, i, (n) => world.road[n] === Road.Motorway) & mask;
  if (onto) pieces.push({ model: `motorway/junction_l1_1x1_m${two(onto)}`, ...onTile(world, x, y, 0.06) });
  else if (!world.rail[i]) {
    const side = lampSide(x, y, mask);
    if (side >= 0) pieces.push({ model: `roads/streetlight_l1_1x1_${'nesw'[side]}`, ...seat });
  }
  return pieces;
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
