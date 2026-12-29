/** Everything a player can do to a city. Commands are plain data. */
import type { Plan } from '../plan.ts';
import type { World } from '../world.ts';
import { planBulldoze, type Bulldoze } from './bulldoze.ts';
import { planRoad, type PlaceRoad } from './road.ts';

export type Command = PlaceRoad | Bulldoze;

/** Works out what a command would do, without doing it. */
export function plan(world: World, command: Command): Plan {
  switch (command.type) {
    case 'placeRoad':
      return planRoad(world, command);
    case 'bulldoze':
      return planBulldoze(world, command);
  }
}
