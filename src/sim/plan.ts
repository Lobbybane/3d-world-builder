/** What a command would do: shown to the player as a preview, then carried out. */
import { Edit } from './edit.ts';
import { EDIT_LAYERS, World } from './world.ts';

export interface Plan {
  ok: boolean;
  /** Why it cannot be done, in the player's words. */
  reason?: string;
  cost: number;
  /** Tiles it works on, and the ones standing in the way. */
  tiles: number[];
  bad: number[];
  /** New ground levels by corner, when the land is reshaped to fit. */
  corners?: ReadonlyMap<number, number>;
  /** Bridge tiles by tile index: style * 2 + axis, and deck level. */
  bridges?: ReadonlyMap<number, { code: number; deck: number }>;
  apply(edit: Edit): void;
}

export function refuse(reason: string, tiles: number[], bad: number[] = tiles): Plan {
  return { ok: false, reason, cost: 0, tiles, bad, apply: () => {} };
}

/** A copy of the city with a plan carried out, for drawing previews. The real city is untouched. */
export function imagine(world: World, plan: Plan): World {
  const copy = new World({ width: world.width, height: world.height, seed: world.seed, terrain: world.terrain });
  for (const layer of EDIT_LAYERS) copy[layer].set(world[layer]);
  copy.buildingAt.set(world.buildingAt);
  for (const [id, b] of world.buildings) copy.buildings.set(id, b);
  copy.nextBuilding = world.nextBuilding;
  copy.tick = world.tick;
  copy.changes.clear();
  plan.apply(new Edit(copy));
  return copy;
}
