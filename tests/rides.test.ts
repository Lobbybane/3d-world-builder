import { readFileSync } from 'node:fs';
import { Matrix4, Vector3 } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import type { ModelDetails, RideSpec } from '../src/assets/details.ts';
import type { ModelLibrary } from '../src/assets/library.ts';
import { buildingType } from '../src/config/buildings.ts';
import { RIDES } from '../src/config/effects.ts';
import type { ModelBatch } from '../src/render/modelBatch.ts';
import { buildingMatrix } from '../src/render/buildings.ts';
import { RideView } from '../src/render/rides.ts';
import { World, type Building } from '../src/sim/world.ts';

type Coaster = RideSpec & { kind: 'coaster' };
const details = JSON.parse(readFileSync('public/models/details.json', 'utf8')) as Record<string, ModelDetails>;
const DT = 1 / 30;

/** Stands in for the drawing: only remembers where everything is. */
class Places {
  readonly models: string[] = [];
  readonly at: Matrix4[] = [];
  add(model: string, matrix: Matrix4): number {
    this.models.push(model);
    return this.at.push(matrix.clone()) - 1;
  }
  move(handle: number, matrix: Matrix4): void {
    this.at[handle].copy(matrix);
  }
  remove(): void {}
  removeAll(): void {}
}

function nearest(path: Vector3[], p: Vector3): number {
  let best = Infinity;
  for (let k = 0; k < path.length; k++) {
    const a = path[k];
    const ab = path[(k + 1) % path.length].clone().sub(a);
    const t = Math.min(1, Math.max(0, p.clone().sub(a).dot(ab) / ab.lengthSq()));
    best = Math.min(best, a.clone().addScaledVector(ab, t).distanceTo(p));
  }
  return best;
}

describe.each(['funfair', 'miniatureRailway'])('the train at the %s', (id) => {
  const type = buildingType(id);
  const spec = details[type.model].rides!.find((r): r is Coaster => r.kind === 'coaster')!;
  const path = spec.path.map((p) => new Vector3(...p));
  const length = path.reduce((n, p, k) => n + p.distanceTo(path[(k + 1) % path.length]), 0);
  /** The track where it lies in the city. */
  let rails: Vector3[];
  let places: Places;
  let rides: RideView;
  let cars: number[];
  /** Where a car touches the track, and which way it faces. */
  const wheels = (k: number): Vector3 => new Vector3(...(k === 0 ? spec.nose : spec.car)).applyMatrix4(places.at[cars[k]]);
  const heading = (k: number): Vector3 => new Vector3().setFromMatrixColumn(places.at[cars[k]], 0);

  beforeEach(() => {
    const world = new World({ width: 12, height: 12, seed: 1, terrain: 'flat' });
    const b: Building = { id: 1, type: id, x: 0, y: 0, w: type.w, h: type.h, turn: 0, seed: 1, placed: true, locked: false, born: 0, people: 0, health: 100, abandoned: false, burning: 0, door: -1 };
    world.addBuilding(b);
    const lot = buildingMatrix(world, b);
    rails = path.map((p) => p.clone().applyMatrix4(lot));
    places = new Places();
    rides = new RideView(places as unknown as ModelBatch, { details } as unknown as ModelLibrary);
    rides.update(world, [1]);
    cars = places.models.flatMap((m, k) => (m === spec.parts.nose || m === spec.parts.car ? [k] : []));
  });

  it('goes round and round, stopping at the station each time', () => {
    expect(cars).toHaveLength(spec.cars + 1);
    let travelled = 0;
    let stops = 0;
    let still = 0;
    let longest = 0;
    let fastest = 0;
    let before = wheels(0);
    const start = before.clone();
    for (let t = 0; t < 600; t += DT) {
      rides.animate(DT);
      const now = wheels(0);
      const step = now.distanceTo(before);
      travelled += step;
      fastest = Math.max(fastest, step / DT);
      if (step < 1e-6) {
        still += DT;
        longest = Math.max(longest, still);
      } else {
        if (still > 1 && travelled > 1) {
          stops++;
          expect(before.distanceTo(start)).toBeLessThan(0.05);
        }
        still = 0;
      }
      before = now;
    }
    expect(travelled / length).toBeGreaterThan(3);
    expect(stops).toBeGreaterThanOrEqual(3);
    // Never still for longer than the stop at the station.
    expect(longest).toBeLessThan(RIDES.wait + 0.2);
    expect(fastest).toBeLessThan(30);
  });

  it('keeps every car on the track, evenly spaced and facing forwards', () => {
    for (let n = 0; n < 6000; n++) {
      const was = wheels(1);
      rides.animate(DT);
      if (n % 5) continue;
      for (let k = 0; k < cars.length; k++) {
        expect(nearest(rails, wheels(k))).toBeLessThan(0.02);
        if (k === 0) continue;
        const gap = wheels(k).distanceTo(wheels(k - 1));
        // Straight across a bend is a little shorter than along the rails.
        expect(gap).toBeLessThan(spec.spacing + 0.02);
        expect(gap).toBeGreaterThan(spec.spacing * 0.7);
      }
      const moved = wheels(1).sub(was);
      if (moved.length() > 0.02) expect(moved.normalize().dot(heading(1))).toBeGreaterThan(0.9);
    }
  });
});
