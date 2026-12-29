/** Marking land for homes, shops or industry. */
import { buildingType } from '../../config/buildings.ts';
import { refuse, type Plan } from '../plan.ts';
import type { World } from '../world.ts';
import { areaTiles, type Area } from './bulldoze.ts';

export interface PaintZone extends Area {
  type: 'zone';
  /** Zone kind, plus 3 to keep it low; 0 clears it. */
  zone: number;
}

export function planZone(world: World, command: PaintZone): Plan {
  const area = areaTiles(world, command);
  const tiles: number[] = [];
  let free = 0;
  for (const i of area) {
    const x = i % world.width;
    const y = Math.floor(i / world.width);
    const b = world.buildings.get(world.buildingAt[i]);
    if (world.isWater(x, y) || world.road[i] || world.rail[i] || world.wall[i] || (b && (b.placed || !buildingType(b.type).zone))) continue;
    free++;
    if (world.zone[i] !== command.zone) tiles.push(i);
  }
  if (tiles.length === 0) return refuse(free ? (command.zone ? 'Already zoned' : 'No zone here') : 'Nothing here can be zoned', area);
  return {
    ok: true,
    cost: 0,
    tiles,
    bad: [],
    apply(edit) {
      for (const i of tiles) edit.set('zone', i, command.zone);
    },
  };
}
