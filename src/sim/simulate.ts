/** Moves a city on by one day. Slow work is spread out, so no single day takes long. */
import { MONTH } from '../config/balance.ts';
import { updateCoverage, updateTransit } from './systems/coverage.ts';
import { endMonth } from './systems/budget.ts';
import { updateFires } from './systems/fires.ts';
import { updateDemand, updateGrowth, updateStats } from './systems/growth.ts';
import { updateCrime, updateLandValue, updateNoise, updateParks, updatePollution } from './systems/surroundings.ts';
import { forgetLostTrips, updateTraffic } from './systems/traffic.ts';
import { updateDoors, updateUtilities } from './systems/utilities.ts';
import { updateWellbeing } from './systems/wellbeing.ts';
import type { World } from './world.ts';

const ROUND: ((world: World) => void)[] = [
  (w) => {
    updateDoors(w);
    updateUtilities(w);
  },
  (w) => updateCoverage(w, 'fire'),
  updateParks,
  (w) => updateCoverage(w, 'police'),
  updatePollution,
  (w) => updateCoverage(w, 'health'),
  updateNoise,
  (w) => updateCoverage(w, 'education'),
  updateCrime,
  (w) => updateLandValue(w),
  updateTransit,
];

function updateNetworks(world: World): void {
  updateDoors(world);
  updateUtilities(world);
  updateTransit(world);
}

export function tick(world: World): void {
  world.tick++;
  ROUND[world.tick % ROUND.length](world);
  updateTraffic(world);
  updateWellbeing(world);
  updateStats(world);
  if (world.tick % 5 === 0) updateDemand(world);
  updateGrowth(world);
  updateFires(world);
  if (world.tick % MONTH === 0) endMonth(world);
}

/** Works everything out afresh, so that a change shows even while time stands still. */
export function refresh(world: World): void {
  forgetLostTrips(world);
  updateNetworks(world);
  for (const step of ROUND.slice(1, 9)) step(world);
}
/** Fills in every layer at once, for a new or just loaded city. */
export function settle(world: World): void {
  refresh(world);
  updateLandValue(world, true);
  updateStats(world);
  updateDemand(world);
}
