/** Everything a player can do to a city. Commands are plain data. */
import { refuse, type Plan } from '../plan.ts';
import type { World } from '../world.ts';
import { planBuilding, planChange, type ChangeBuilding, type PlaceBuilding } from './building.ts';
import { planBulldoze, type Bulldoze } from './bulldoze.ts';
import { planLoan, planRepay, planSettings, planTax, type ChangeSettings, type RepayLoan, type SetTax, type TakeLoan } from './city.ts';
import { planLand, planTrees, type PlantTrees, type ShapeLand } from './land.ts';
import { planLine, type PlaceWall, type PlaceWire } from './lines.ts';
import { planJunction, type PlaceJunction } from './junction.ts';
import { planMotorway, type PlaceMotorway } from './motorway.ts';
import { planRail, type PlaceRail } from './rail.ts';
import { planRoad, type PlaceRoad } from './road.ts';
import { planZone, type PaintZone } from './zone.ts';

export type Command = PlaceRoad | PlaceMotorway | PlaceRail | PlaceJunction | Bulldoze | PlaceBuilding | ChangeBuilding | PaintZone | ChangeSettings | SetTax | TakeLoan | RepayLoan | PlaceWire | PlaceWall | ShapeLand | PlantTrees;

/** Works out what a command would do, without doing it. */
export function plan(world: World, command: Command): Plan {
  const made = planOf(world, command);
  if (made.ok && made.cost > 0 && world.settings.money === 'budget' && command.type !== 'bulldoze' && made.cost > world.money)
    return refuse(`Not enough money: this costs $${made.cost.toLocaleString('en')}`, made.tiles);
  return made;
}

function planOf(world: World, command: Command): Plan {
  switch (command.type) {
    case 'placeRoad':
      return planRoad(world, command);
    case 'motorway':
      return planMotorway(world, command);
    case 'rail':
      return planRail(world, command);
    case 'junction':
      return planJunction(world, command);
    case 'bulldoze':
      return planBulldoze(world, command);
    case 'placeBuilding':
      return planBuilding(world, command);
    case 'changeBuilding':
      return planChange(world, command);
    case 'zone':
      return planZone(world, command);
    case 'wire':
    case 'wall':
      return planLine(world, command);
    case 'land':
      return planLand(world, command);
    case 'trees':
      return planTrees(world, command);
    case 'settings':
      return planSettings(world, command);
    case 'tax':
      return planTax(world, command);
    case 'loan':
      return planLoan(world, command);
    case 'repay':
      return planRepay(world, command);
  }
}
