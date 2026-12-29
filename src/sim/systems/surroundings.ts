/** What the neighbourhood is like: pollution, noise, crime, parks and land value. */
import { CRIME, LAND, NOISE, POLLUTION } from '../../config/balance.ts';
import { buildingType } from '../../config/buildings.ts';
import { DIRECTIONS, type Building, type World } from '../world.ts';

/** Adds a value round a building, fading to nothing just past its range. */
function around(world: World, layer: Float32Array, b: Building, range: number, amount: number): void {
  const cx = b.x + (b.w - 1) / 2;
  const cy = b.y + (b.h - 1) / 2;
  const reachX = range + b.w / 2;
  const reachY = range + b.h / 2;
  for (let y = Math.max(0, Math.ceil(cy - reachY)); y <= Math.min(world.height - 1, cy + reachY); y++)
    for (let x = Math.max(0, Math.ceil(cx - reachX)); x <= Math.min(world.width - 1, cx + reachX); x++) {
      const dx = Math.max(0, Math.abs(x - cx) - (b.w - 1) / 2);
      const dy = Math.max(0, Math.abs(y - cy) - (b.h - 1) / 2);
      const far = Math.sqrt(dx * dx + dy * dy);
      if (far <= range) layer[world.index(x, y)] += amount * (1 - far / (range + 1));
    }
}

function store(from: Float32Array, to: Uint8Array): void {
  for (let i = 0; i < to.length; i++) to[i] = Math.max(0, Math.min(100, Math.round(from[i])));
}

export function updatePollution(world: World): void {
  const sum = new Float32Array(world.size);
  if (world.settings.pollution) {
    for (const b of world.buildings.values()) {
      const t = buildingType(b.type);
      if (t.pollution) around(world, sum, b, t.pollutionRange ?? 4, t.pollution);
      else if (t.zone === 3 && b.people > 0) around(world, sum, b, POLLUTION.industryRange, POLLUTION.industry[t.tier!] * POLLUTION.size[b.w]);
    }
    for (let i = 0; i < world.size; i++) {
      if (world.road[i]) sum[i] += world.traffic[i] * POLLUTION.traffic;
      if (world.trees[i] && sum[i] > 0) {
        // A tree cleans its own tile and the four round it.
        sum[i] -= POLLUTION.tree;
        const x = i % world.width;
        const y = Math.floor(i / world.width);
        for (const d of DIRECTIONS) if (world.inside(x + d.x, y + d.y)) sum[world.index(x + d.x, y + d.y)] -= POLLUTION.tree / 2;
      }
    }
  }
  store(sum, world.pollution);
}

export function updateNoise(world: World): void {
  const sum = new Float32Array(world.size);
  for (const b of world.buildings.values()) {
    const t = buildingType(b.type);
    if (t.noise) around(world, sum, b, t.noiseRange ?? 4, t.noise);
    else if (t.zone === 3 && b.people > 0) around(world, sum, b, NOISE.industryRange, NOISE.industry * POLLUTION.size[b.w]);
    else if (t.zone === 2 && b.people > 0) around(world, sum, b, NOISE.shopsRange, NOISE.shops);
  }
  for (let i = 0; i < world.size; i++) {
    if (!world.road[i] || !world.traffic[i]) continue;
    const loud = world.traffic[i] * NOISE.traffic;
    sum[i] += loud;
    const x = i % world.width;
    const y = Math.floor(i / world.width);
    for (const d of DIRECTIONS) if (world.inside(x + d.x, y + d.y)) sum[world.index(x + d.x, y + d.y)] += loud / 2;
  }
  store(sum, world.noise);
}

export function updateCrime(world: World): void {
  const sum = new Float32Array(world.size);
  if (world.settings.crime) {
    for (const b of world.buildings.values()) {
      const t = buildingType(b.type);
      if (b.abandoned) around(world, sum, b, CRIME.range, CRIME.empty);
      else if (t.zone) around(world, sum, b, CRIME.range, CRIME.base / 2 + (b.people / (b.w * b.h)) * CRIME.perPerson * (t.zone === 2 ? CRIME.shops : 1));
    }
    for (let i = 0; i < world.size; i++) sum[i] *= 1 - (world.police[i] / 100) * CRIME.police;
  }
  store(sum, world.crime);
}

export function updateParks(world: World): void {
  const sum = new Float32Array(world.size);
  for (const b of world.buildings.values()) {
    const t = buildingType(b.type);
    if (t.landValue && !b.burning) around(world, sum, b, t.range ?? 5, (t.landValue * world.funding) / 100);
  }
  store(sum, world.parks);
}

/** Tiles to the nearest water, counted sideways and up and down, up to `most`. */
export function waterDistance(world: World, most: number): Uint8Array {
  const far = new Uint8Array(world.size).fill(most);
  const queue: number[] = [];
  for (let i = 0; i < world.size; i++) if (world.isWater(i % world.width, Math.floor(i / world.width))) (far[i] = 0), queue.push(i);
  for (let k = 0; k < queue.length; k++) {
    const x = queue[k] % world.width;
    const y = Math.floor(queue[k] / world.width);
    const next = far[queue[k]] + 1;
    if (next >= most) continue;
    for (const d of DIRECTIONS) {
      if (!world.inside(x + d.x, y + d.y)) continue;
      const n = world.index(x + d.x, y + d.y);
      if (far[n] <= next) continue;
      far[n] = next;
      queue.push(n);
    }
  }
  return far;
}

/** The parts of a tile's land value, good and bad, in points. */
export function landParts(world: World, i: number, water: number): Record<'water' | 'services' | 'parks' | 'pollution' | 'noise' | 'crime' | 'traffic', number> {
  return {
    water: water < LAND.waterRange ? LAND.water * (1 - water / LAND.waterRange) : 0,
    services: ((world.fire[i] + world.police[i] + world.health[i] + world.education[i]) / 400) * LAND.services,
    parks: Math.min(LAND.parksMost, world.parks[i] * LAND.parks),
    pollution: -world.pollution[i] * LAND.pollution,
    noise: -world.noise[i] * LAND.noise,
    crime: -world.crime[i] * LAND.crime,
    traffic: -world.traffic[i] * LAND.traffic,
  };
}

/** Land value drifts towards what the neighbourhood deserves. */
export function updateLandValue(world: World, quickly = false): void {
  const water = waterDistance(world, LAND.waterRange);
  const extra = new Float32Array(world.size);
  for (const b of world.buildings.values()) {
    const t = buildingType(b.type);
    if (b.abandoned) around(world, extra, b, 2, -LAND.empty);
    else if (t.zone === 2) around(world, extra, b, 5, (LAND.shops * t.tier!) / 8);
  }
  for (let i = 0; i < world.size; i++) {
    const p = landParts(world, i, water[i]);
    const trees = world.trees[i] ? LAND.trees : 0;
    const goal = LAND.base + p.water + p.services + p.parks + p.pollution + p.noise + p.crime + p.traffic + trees + Math.min(LAND.shops * 1.5, extra[i]);
    const target = Math.max(0, Math.min(100, Math.round(goal)));
    const now = world.landValue[i];
    world.landValue[i] = quickly ? target : now + Math.max(-LAND.step, Math.min(LAND.step, target - now));
  }
}
