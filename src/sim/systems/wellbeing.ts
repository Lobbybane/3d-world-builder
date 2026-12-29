/** How each building is doing, and why. The info panel shows these same reasons. */
import { CRIME, DEMAND, NOISE, POLLUTION, WELLBEING } from '../../config/balance.ts';
import { buildingType, type BuildingType } from '../../config/buildings.ts';
import { zoneKind, type Building, type World } from '../world.ts';

export type Need =
  | 'road' | 'power' | 'water' | 'jobs' | 'workers' | 'customers' | 'goods' | 'services' | 'parks'
  | 'pollution' | 'noise' | 'crime' | 'traffic' | 'taxes' | 'fire';

export interface Factor {
  need: Need;
  /** Points added to or taken from the building's wellbeing. */
  effect: number;
}

/** Everything helping or hurting a building now. Neutral things are left out. */
export function factors(world: World, b: Building, t: BuildingType = buildingType(b.type)): Factor[] {
  const list: Factor[] = [];
  const add = (need: Need, effect: number): void => {
    const e = Math.round(effect);
    if (e !== 0) list.push({ need, effect: e });
  };
  const i = world.index(b.x + ((b.w - 1) >> 1), b.y + ((b.h - 1) >> 1));
  const noRoad = b.door < 0;
  if (b.burning) add('fire', -40);
  if (noRoad && (t.zone || t.service || t.group === 'transport')) add('road', WELLBEING.missing);
  const thirsty = t.zone !== undefined || (!t.power && !t.water && t.group !== 'parks');
  if (world.settings.utilities && thirsty) {
    if (world.power[i] < 2) add('power', WELLBEING.missing);
    if (world.water[i] < 2) add('water', WELLBEING.missing);
  }
  if (!t.zone) return list;

  const d = b.door;
  // Until trips from here have been worked out, nobody knows what is in reach.
  const known = d >= 0 && world.reachHomes[d] + world.reachJobs[d] > 0;
  const enough = (have: number, want: number, need: Need, worst: number): void => {
    const share = want <= 0 ? 1 : have / want;
    if (share < 0.8) add(need, -worst * (1 - share / 0.8));
  };
  if (known && world.settings.demand === 'real') {
    if (t.zone === 1) enough(world.reachJobs[d], world.reachHomes[d] * DEMAND.workers, 'jobs', 34);
    else enough(world.reachHomes[d] * DEMAND.workers, world.reachJobs[d], 'workers', 34);
    if (t.zone === 2) {
      enough(world.reachHomes[d], world.reachShops[d] * DEMAND.customers, 'customers', 26);
      enough(world.reachIndustry[d], world.reachShops[d] * DEMAND.goods * 0.8, 'goods', 16);
    }
  }
  const services = (world.fire[i] + world.police[i] + world.health[i] + world.education[i]) / 4;
  add('services', services * (t.zone === 1 ? 0.16 : 0.09));
  add('parks', Math.min(12, world.parks[i] * (t.zone === 1 ? 0.28 : 0.12)));
  const over = (value: number, bother: number, rate: number): number => -Math.max(0, value - bother) * rate;
  if (t.zone !== 3) {
    add('pollution', over(world.pollution[i], POLLUTION.bother, t.zone === 1 ? 0.8 : 0.35));
    if (t.zone === 1) add('noise', over(world.noise[i], NOISE.bother, 0.4));
  }
  add('crime', over(world.crime[i], CRIME.bother, 0.55));
  if (d >= 0) add('traffic', over(world.traffic[d], 90, 0.16));
  if (world.settings.money === 'budget') add('taxes', (DEMAND.usualTax - world.taxes[t.zone]) * (world.taxes[t.zone] > DEMAND.usualTax ? 2.4 : 1));
  return list;
}

export function outlook(list: readonly Factor[]): number {
  let sum = WELLBEING.start;
  for (const f of list) sum += f.effect;
  return Math.max(0, Math.min(100, sum));
}

/** Looks at one building in every so many each tick. */
export function updateWellbeing(world: World): void {
  const turn = world.tick % WELLBEING.every;
  for (const b of world.buildings.values()) {
    if (b.id % WELLBEING.every !== turn) continue;
    const t = buildingType(b.type);
    // Repainting a zone clears what no longer belongs there.
    if (t.zone && !b.placed && !b.locked && zoneKind(world.zone[world.index(b.x, b.y)]) !== t.zone) {
      world.removeBuilding(b.id);
      continue;
    }
    const goal = outlook(factors(world, b, t));
    b.health += Math.max(-WELLBEING.step, Math.min(WELLBEING.step, goal - b.health));
    if (!t.zone) continue;
    if (b.abandoned) {
      if (goal >= WELLBEING.reopen && b.health >= WELLBEING.reopen) setAbandoned(world, b, false);
      continue;
    }
    if (b.health <= WELLBEING.abandon && !b.locked) {
      setAbandoned(world, b, true);
      continue;
    }
    const full = Math.round(t.people! * Math.min(1, b.health / 50));
    const gap = full - b.people;
    b.people += gap > 0 ? Math.max(1, Math.round(gap * WELLBEING.moveIn)) : Math.floor(gap * WELLBEING.moveIn);
  }
}

export function setAbandoned(world: World, b: Building, abandoned: boolean): void {
  b.abandoned = abandoned;
  b.people = 0;
  world.changes.buildings.add(b.id);
}
