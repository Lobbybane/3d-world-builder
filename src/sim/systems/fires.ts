/** Fires start by chance and are put out sooner where fire crews are close. */
import { FIRE } from '../../config/balance.ts';
import { buildingType } from '../../config/buildings.ts';
import type { Building, World } from '../world.ts';
import { setAbandoned } from './wellbeing.ts';

export function updateFires(world: World): void {
  const { rng } = world;
  if (!world.settings.fire) {
    if (world.stats.burning) for (const b of world.buildings.values()) if (b.burning) putOut(world, b);
    return;
  }
  for (const b of world.buildings.values()) {
    if (b.burning) burn(world, b);
    else if (b.born < world.tick - 60 && !b.abandoned && rng.chance(FIRE.chance[buildingType(b.type).zone ?? 0])) ignite(world, b);
  }
}

export function ignite(world: World, b: Building): void {
  b.burning = FIRE.burns;
  world.stats.burning++;
  world.changes.buildings.add(b.id);
}

function putOut(world: World, b: Building): void {
  b.burning = 0;
  world.changes.buildings.add(b.id);
}

function burn(world: World, b: Building): void {
  const cover = world.fire[world.index(b.x, b.y)] / 100;
  b.burning = Math.max(0, b.burning - 1);
  // Crews put a fire out early. Otherwise it burns through, and the building stands empty for a while.
  if (b.burning > 0 && world.rng.chance((cover * FIRE.cover) / FIRE.burns)) return putOut(world, b);
  if (b.burning === 0) {
    putOut(world, b);
    if (buildingType(b.type).zone && !b.locked) {
      setAbandoned(world, b, true);
      b.health = 10;
    }
    return;
  }
  if (!world.rng.chance(FIRE.spread * (1 - cover))) return;
  const x = b.x - 1 + world.rng.int(b.w + 2);
  const y = b.y - 1 + world.rng.int(b.h + 2);
  const next = world.inside(x, y) ? world.buildings.get(world.buildingAt[world.index(x, y)]) : undefined;
  if (next && next !== b && !next.burning && !next.abandoned) ignite(world, next);
}
