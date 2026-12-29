/** Keeps the big wheel, the carousel, the drop tower and the little trains going round. */
import { Matrix4, Vector3 } from 'three';
import type { ModelLibrary } from '../assets/library.ts';
import type { Point, RideSpec } from '../assets/details.ts';
import { buildingType } from '../config/buildings.ts';
import { RIDES } from '../config/effects.ts';
import type { World } from '../sim/world.ts';
import { buildingMatrix } from './buildings.ts';
import type { ModelBatch } from './modelBatch.ts';

interface Running {
  spec: RideSpec;
  base: Matrix4;
  handles: number[];
  clock: number;
  /** Coasters: metres round the track, speed, and seconds left in the station. */
  s: number;
  speed: number;
  wait: number;
  at: number[];
  closed: boolean;
}

const shift = (p: Point, k = 1): Matrix4 => new Matrix4().makeTranslation(p[0] * k, p[1] * k, p[2] * k);
const smooth = (t: number): number => t * t * (3 - 2 * t);

export class RideView {
  private readonly batch: ModelBatch;
  private readonly library: ModelLibrary;
  private readonly running = new Map<number, Running[]>();

  constructor(batch: ModelBatch, library: ModelLibrary) {
    this.batch = batch;
    this.library = library;
  }

  get count(): number {
    return this.running.size;
  }

  rebuild(world: World): void {
    this.batch.removeAll();
    this.running.clear();
    this.update(world, world.buildings.keys());
  }

  update(world: World, ids: Iterable<number>): void {
    for (const id of ids) {
      for (const r of this.running.get(id) ?? []) for (const h of r.handles) this.batch.remove(h);
      this.running.delete(id);
      const b = world.buildings.get(id);
      const specs = b && this.library.details[buildingType(b.type).model]?.rides;
      if (!b || !specs) continue;
      const base = buildingMatrix(world, b);
      this.running.set(id, specs.map((spec) => this.start(spec, base, b.abandoned || b.burning > 0)));
    }
    this.animate(0);
  }

  private start(spec: RideSpec, base: Matrix4, closed: boolean): Running {
    const models: string[] = [];
    if (spec.kind === 'wheel') {
      models.push(spec.parts['wheel']);
      for (let k = 0; k < spec.cabs; k++) models.push(spec.parts[`cab${k % 6}`]);
    } else if (spec.kind === 'coaster') models.push(spec.parts.nose, ...Array.from({ length: spec.cars }, () => spec.parts.car));
    else models.push(...Object.values(spec.parts));
    const at = [0];
    if (spec.kind === 'coaster')
      for (let k = 1; k <= spec.path.length; k++) {
        const [a, b] = [spec.path[k - 1], spec.path[k % spec.path.length]];
        at.push(at[k - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
      }
    const s = spec.kind === 'coaster' ? at[spec.station[1]] : 0;
    return { spec, base, handles: models.map((m) => this.batch.add(m, base)), clock: 0, s, speed: 0, wait: 2, at, closed };
  }

  animate(dt: number): void {
    for (const list of this.running.values()) for (const r of list) this.pose(r, r.closed ? 0 : dt);
  }

  private put(r: Running, k: number, local: Matrix4): void {
    this.batch.move(r.handles[k], new Matrix4().multiplyMatrices(r.base, local));
  }

  private pose(r: Running, dt: number): void {
    const { spec } = r;
    r.clock += dt;
    if (spec.kind === 'wheel') {
      const turn = (r.clock / spec.period) * Math.PI * 2;
      this.put(r, 0, shift(spec.hub).multiply(new Matrix4().makeRotationZ(-turn)).multiply(shift(spec.hub, -1)));
      for (let k = 0; k < spec.cabs; k++) {
        const a = turn + (k / spec.cabs) * Math.PI * 2;
        this.put(r, k + 1, new Matrix4().makeTranslation(-Math.sin(a) * spec.radius, (1 - Math.cos(a)) * spec.radius, 0));
      }
    } else if (spec.kind === 'carousel') {
      this.put(r, 0, shift(spec.centre).multiply(new Matrix4().makeRotationY((-r.clock / spec.period) * Math.PI * 2)).multiply(shift(spec.centre, -1)));
    } else if (spec.kind === 'drop') {
      const { climb, hang, fall, rest } = RIDES.drop;
      const t = r.clock % (climb + hang + fall + rest);
      const up = t < climb ? smooth(t / climb) : t < climb + hang ? 1 : t < climb + hang + fall ? 1 - smooth(((t - climb - hang) / fall) ** 1.5) : 0;
      this.put(r, 0, new Matrix4().makeTranslation(0, spec.low[1] + (spec.high[1] - spec.low[1]) * up - spec.rest[1], 0));
    } else this.train(r, spec, dt);
  }

  private train(r: Running, spec: RideSpec & { kind: 'coaster' }, dt: number): void {
    const { path } = spec;
    const total = r.at[path.length];
    const within = ([from, to]: [number, number], s: number): boolean => s >= r.at[from] && s <= r.at[to];
    if (r.wait > 0) r.wait -= dt;
    else {
      let highest = 0;
      for (const p of path) highest = Math.max(highest, p[1]);
      const y = this.along(r, path, r.s)[0].y;
      const aim = spec.pace ?? (within(spec.station, r.s) ? RIDES.slow : within(spec.lift, r.s) ? RIDES.lift : Math.sqrt(RIDES.lift ** 2 + 2 * 9.8 * 0.72 * Math.max(0, highest - y)));
      r.speed += Math.max(-9 * dt, Math.min(9 * dt, aim - r.speed));
      const before = r.s;
      r.s = (r.s + r.speed * dt) % total;
      const stop = r.at[spec.station[1]];
      if (dt > 0 && before < stop && (r.s >= stop || r.s < before)) {
        r.s = stop;
        r.speed = 0;
        r.wait = RIDES.wait;
      }
    }
    for (let k = 0; k < r.handles.length; k++) {
      const s = (((r.s - k * spec.spacing) % total) + total) % total;
      const [p, forward, up] = this.along(r, path, s, spec.up);
      const right = new Vector3().crossVectors(forward, up).normalize();
      up.crossVectors(right, forward);
      const turn = new Matrix4().makeBasis(forward, up, right).setPosition(p);
      this.put(r, k, turn.multiply(shift(k === 0 ? spec.nose : spec.car, -1)));
    }
  }

  /** Place, heading and up at a distance round the track. */
  private along(r: Running, path: Point[], s: number, ups?: Point[]): [Vector3, Vector3, Vector3] {
    let lo = 0;
    let hi = path.length;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (r.at[mid] <= s) lo = mid;
      else hi = mid;
    }
    const [a, b] = [new Vector3(...path[lo]), new Vector3(...path[(lo + 1) % path.length])];
    const t = (s - r.at[lo]) / Math.max(0.001, r.at[lo + 1] - r.at[lo]);
    const forward = b.clone().sub(a).normalize();
    const up = ups ? new Vector3(...ups[lo]).lerp(new Vector3(...ups[(lo + 1) % path.length]), t) : new Vector3(0, 1, 0);
    return [a.lerp(b, t), forward, up];
  }
}
