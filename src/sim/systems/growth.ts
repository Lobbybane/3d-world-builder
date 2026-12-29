/** What the city wants more of, and buildings going up on zoned land. */
import { DEMAND, GROWTH } from '../../config/balance.ts';
import { buildingType, grownTypes, type BuildingType } from '../../config/buildings.ts';
import { levelLot, newBuilding } from '../commands/building.ts';
import { clearDrowned } from '../commands/road.ts';
import { hash, hash01 } from '../rng.ts';
import { streetOnSide } from '../roads.ts';
import { TREE_SPECIES, zoneKind, type Building, type World } from '../world.ts';

export function updateStats(world: World): void {
  const s = world.stats;
  let homes = 0;
  let shops = 0;
  let industry = 0;
  let abandoned = 0;
  let burning = 0;
  let health = 0;
  for (const b of world.buildings.values()) {
    const t = buildingType(b.type);
    if (b.burning) burning++;
    if (b.abandoned) abandoned++;
    else if (t.zone === 1) {
      homes += b.people;
      health += b.health * b.people;
    } else if (t.zone === 2) shops += b.people;
    else if (t.zone === 3) industry += b.people;
  }
  Object.assign(s, {
    population: homes, shopJobs: shops, industryJobs: industry, jobs: shops + industry, abandoned, burning,
    happiness: homes > 0 ? Math.round(health / homes) : s.happiness,
  });
}

export function updateDemand(world: World): void {
  const { stats: s, demand, taxes, settings } = world;
  const workers = s.population * DEMAND.workers;
  const jobs = Math.max(DEMAND.starterJobs, workers * DEMAND.jobsPerWorker);
  const shopTarget = Math.min(jobs * DEMAND.shopShare, s.population / DEMAND.customers + 25);
  const goods = Math.min(1, 0.45 + (0.55 * (s.industryJobs + 15)) / Math.max(1, s.shopJobs * DEMAND.goods));
  const homesTarget = (s.jobs * 1.04 + DEMAND.starterJobs / 2) / DEMAND.workers;
  const wants = [0, homesTarget * (0.75 + (Math.min(80, s.happiness) / 80) * 0.25), shopTarget * goods, jobs - shopTarget * goods];
  const have = [0, s.population, s.shopJobs, s.industryJobs];
  for (let z = 1; z <= 3; z++) {
    if (settings.demand === 'high') {
      demand[z] = 100;
      continue;
    }
    const slack = wants[z] * DEMAND.slack + DEMAND.slackBase;
    const tax = settings.money === 'budget' ? (DEMAND.usualTax - taxes[z]) * DEMAND.tax : 0;
    const goal = Math.round(Math.max(-100, Math.min(100, ((wants[z] - have[z]) / slack) * 100 + tax)));
    demand[z] += Math.sign(goal - demand[z]) * Math.min(20, Math.abs(goal - demand[z]));
  }
}

/** The grandest tier the neighbourhood supports. Neighbours differ a little, so streets stay varied. */
export function allowedTier(world: World, x: number, y: number, w: number, h: number, zone: number): number {
  let sum = 0;
  let low = false;
  for (let ty = y; ty < y + h; ty++)
    for (let tx = x; tx < x + w; tx++) {
      sum += world.landValue[world.index(tx, ty)];
      low ||= world.zone[world.index(tx, ty)] > 3;
    }
  // Industry puts up with worse surroundings than homes and offices do.
  const value = sum / (w * h) + (zone === 3 ? 12 : 0) + (hash01(x, y, world.seed) - 0.5) * 9;
  let tier = 1;
  while (tier < 6 && value >= GROWTH.tierValue[tier + 1]) tier++;
  return low ? Math.min(GROWTH.lowRiseTier, tier) : tier;
}

/** A building for the lot: usually one of the grandest allowed, now and then something humbler. */
function choose(world: World, zone: number, size: number, tier: number): BuildingType | null {
  const fits = grownTypes(zone, size).filter((t) => t.tier! <= tier);
  if (fits.length === 0) return null;
  const best = fits[fits.length - 1].tier!;
  const near = fits.filter((t) => t.tier! >= best - (world.rng.chance(0.3) ? 2 : 1));
  return near[world.rng.int(near.length)];
}

/** Which way a lot faces: the side with a street, or -1. Corner plots pick by their place on the map. */
function facing(world: World, x: number, y: number, w: number, h: number): number {
  const first = hash(x, y, world.seed) % 4;
  for (let k = 0; k < 4; k++) if (streetOnSide(world, x, y, w, h, (first + k) % 4) >= 0) return (first + k) % 4;
  return -1;
}

function supplied(world: World, x: number, y: number, w: number, h: number, side: number): boolean {
  if (!world.settings.utilities) return true;
  const door = streetOnSide(world, x, y, w, h, side);
  return world.power[door] === 2 && world.water[door] === 2;
}

/** Tries to put up a building on a lot, taking the place of smaller ones there. */
function build(world: World, x: number, y: number, size: number, zone: number, replace: readonly Building[]): boolean {
  const side = facing(world, x, y, size, size);
  if (side < 0 || !supplied(world, x, y, size, size, side)) return false;
  const tier = allowedTier(world, x, y, size, size, zone);
  const type = choose(world, zone, size, tier);
  if (!type) return false;
  const housed = replace.reduce((n, b) => n + buildingType(b.type).people!, 0);
  if (replace.length && type.people! <= housed * 1.1) return false;
  for (const b of replace) world.removeBuilding(b.id);
  const corners = levelLot(world, x, y, size, size);
  if (!corners) {
    for (const b of replace) world.addBuilding(b);
    return false;
  }
  for (const [c, level] of corners) {
    world.corners[c] = level;
    world.touchCorner(c % (world.width + 1), Math.floor(c / (world.width + 1)));
  }
  const clear = (i: number): void => {
    if (!world.trees[i]) return;
    world.trees[i] = 0;
    world.changes.tiles.add(i);
  };
  clearDrowned(world, corners.keys(), clear);
  const b = newBuilding(world, { type: type.id, x, y, w: size, h: size, turn: side, seed: world.rng.next() >>> 1, placed: false });
  b.people = Math.min(type.people!, replace.reduce((n, r) => n + r.people, 0));
  for (const i of world.tilesOf(b)) clear(i);
  b.door = streetOnSide(world, x, y, size, size, side);
  world.addBuilding(b);
  return true;
}

/** Whether a zoned tile is free to build on. */
function vacant(world: World, i: number, zone: number): boolean {
  return zoneKind(world.zone[i]) === zone && !world.buildingAt[i] && !world.road[i] && !world.rail[i] && !world.wall[i] && !world.wire[i];
}

export function updateGrowth(world: World): void {
  const lots: number[][] = [[], [], [], []];
  for (let i = 0; i < world.size; i++) if (world.zone[i] && !world.buildingAt[i] && vacant(world, i, zoneKind(world.zone[i]))) lots[zoneKind(world.zone[i])].push(i);
  for (let zone = 1; zone <= 3; zone++) {
    const { rng } = world;
    const want = world.demand[zone];
    if (want <= 0 || lots[zone].length === 0) continue;
    let tries = (GROWTH.tries + lots[zone].length / GROWTH.triesPerLots) * (want / 100);
    for (; tries > 0; tries--) {
      if (tries < 1 && !rng.chance(tries)) break;
      const i = lots[zone][rng.int(lots[zone].length)];
      const roll = rng.float();
      const size = roll < GROWTH.large ? 3 : roll < GROWTH.large + GROWTH.medium ? 2 : 1;
      let built = false;
      for (let s = size; s >= 1 && !built; s--) built = startLot(world, i, s, zone);
      // Land shut in behind other plots is used by joining it to them.
      for (let s = 2; s <= 3 && !built; s++) built = join(world, { x: i % world.width, y: Math.floor(i / world.width), w: 1 }, s, zone);
      if (!built && !world.trees[i] && facing(world, i % world.width, Math.floor(i / world.width), 1, 1) < 0 && rng.chance(0.15)) plantGarden(world, i);
    }
  }
  rebuild(world);
}

/** A plot nobody can reach becomes a back garden, until its neighbours are rebuilt. */
function plantGarden(world: World, i: number): void {
  const near = [i - 1, i + 1, i - world.width, i + world.width].filter((n) => n >= 0 && n < world.size && world.buildingAt[n]);
  if (near.length < 2) return;
  world.trees[i] = 1 + world.rng.int(TREE_SPECIES);
  world.changes.tiles.add(i);
}

/** Looks for a free square of tiles that includes tile `i`. */
function startLot(world: World, i: number, size: number, zone: number): boolean {
  const x = i % world.width;
  const y = Math.floor(i / world.width);
  const first = world.rng.int(size * size);
  for (let k = 0; k < size * size; k++) {
    const o = (first + k) % (size * size);
    const x0 = x - (o % size);
    const y0 = y - Math.floor(o / size);
    if (x0 < 0 || y0 < 0 || x0 + size > world.width || y0 + size > world.height) continue;
    let free = true;
    for (let ty = y0; ty < y0 + size && free; ty++) for (let tx = x0; tx < x0 + size && free; tx++) free = vacant(world, world.index(tx, ty), zone);
    if (free && build(world, x0, y0, size, zone, [])) return true;
  }
  return false;
}

/** Where people want to be, small buildings make way for grander ones. */
function rebuild(world: World): void {
  const { rng } = world;
  const ids = [...world.buildings.keys()];
  if (ids.length === 0) return;
  let tries = (ids.length / 100) * GROWTH.rebuild;
  for (; tries > 0; tries--) {
    if (tries < 1 && !rng.chance(tries)) break;
    const b = world.buildings.get(ids[rng.int(ids.length)]);
    if (!b || !mayGo(world, b)) continue;
    const zone = buildingType(b.type).zone!;
    if (world.demand[zone] < GROWTH.rebuildDemand) continue;
    const bigger = b.w < 3 ? b.w + 1 + (b.w === 1 ? rng.int(2) : 0) : 0;
    if (bigger && rng.chance(0.5) && join(world, b, bigger, zone)) continue;
    if (allowedTier(world, b.x, b.y, b.w, b.h, zone) > buildingType(b.type).tier!) build(world, b.x, b.y, b.w, zone, [b]);
  }
}

function mayGo(world: World, b: Building): boolean {
  if (b.placed || b.locked || b.burning || !buildingType(b.type).zone) return false;
  return world.tick - b.born >= GROWTH.rebuildAge && (b.abandoned || b.health >= 55);
}

/** Joins a plot with its neighbours' into one bigger lot. */
function join(world: World, b: Pick<Building, 'x' | 'y' | 'w'>, size: number, zone: number): boolean {
  const spare = size - b.w;
  const first = world.rng.int((spare + 1) * (spare + 1));
  for (let k = 0; k < (spare + 1) * (spare + 1); k++) {
    const o = (first + k) % ((spare + 1) * (spare + 1));
    const x0 = b.x - (o % (spare + 1));
    const y0 = b.y - Math.floor(o / (spare + 1));
    if (x0 < 0 || y0 < 0 || x0 + size > world.width || y0 + size > world.height) continue;
    const old = new Set<Building>();
    let ok = true;
    for (let ty = y0; ty < y0 + size && ok; ty++)
      for (let tx = x0; tx < x0 + size && ok; tx++) {
        const i = world.index(tx, ty);
        const there = world.buildings.get(world.buildingAt[i]);
        if (!there) ok = vacant(world, i, zone);
        else if (there.x < x0 || there.y < y0 || there.x + there.w > x0 + size || there.y + there.h > y0 + size) ok = false;
        else if (!mayGo(world, there) || buildingType(there.type).zone !== zone || zoneKind(world.zone[i]) !== zone) ok = false;
        else old.add(there);
      }
    if (ok && build(world, x0, y0, size, zone, [...old])) return true;
  }
  return false;
}
