/** Traffic lights, roundabouts, crossings and other things put on a stretch of street. */
import { JUNCTIONS } from '../../config/roads.ts';
import { controlAt, controlFits } from '../network.ts';
import { refuse, type Plan } from '../plan.ts';
import { Road, type World } from '../world.ts';

export interface PlaceJunction {
  type: 'junction';
  tile: number;
  /** Index into JUNCTIONS; 0 takes it away. */
  style: number;
}

export function planJunction(world: World, { tile, style }: PlaceJunction): Plan {
  const tiles = [tile];
  if (world.road[tile] !== Road.Street) return refuse('Point at a street', tiles);
  if (style === 0 && !controlAt(world, tile)) return refuse('Nothing to take away here', tiles);
  const control = JUNCTIONS[style];
  if (control && !controlFits(world, tile, style))
    return refuse(world.rail[tile] ? 'Not on a level crossing' : world.bridge[tile] ? 'Not on a bridge' : control.at === 'junction' ? 'This goes where three or four streets meet' : 'This goes on a straight stretch of street', tiles);
  if (control && world.junction[tile] === style) return refuse('Already there', tiles);
  return { ok: true, cost: control?.cost ?? 0, tiles, bad: [], apply: (edit) => edit.set('junction', tile, style) };
}
