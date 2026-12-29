/** Power lines, flood walls and trees: simple things drawn over tiles. */
import { COSTS } from '../../config/costs.ts';
import { refuse, type Plan } from '../plan.ts';
import type { World } from '../world.ts';

export interface PlaceWire {
  type: 'wire';
  path: number[];
}
export interface PlaceWall {
  type: 'wall';
  path: number[];
}

export function planLine(world: World, command: PlaceWire | PlaceWall): Plan {
  const layer = command.type;
  const name = layer === 'wire' ? 'Power lines' : 'Flood walls';
  const taken = command.path.filter((i) => world.road[i] || world.rail[i] || world.buildingAt[i] || (layer === 'wire' ? world.wall[i] : world.wire[i]));
  const wet = command.path.filter((i) => world.isWater(i % world.width, Math.floor(i / world.width)));
  const fresh = command.path.filter((i) => !world[layer][i] && !taken.includes(i) && (layer === 'wire' || !wet.includes(i)));
  if (layer === 'wall' && wet.length === command.path.length) return refuse(`${name} stand on land`, command.path);
  if (fresh.length === 0) return refuse(taken.length ? 'Something is in the way' : 'Already there', command.path, taken);
  return {
    ok: true,
    cost: fresh.length * COSTS[layer],
    tiles: fresh,
    bad: [],
    apply(edit) {
      for (const i of fresh) {
        edit.set('trees', i, 0);
        edit.set('zone', i, 0);
        edit.set(layer, i, 1);
      }
    },
  };
}
