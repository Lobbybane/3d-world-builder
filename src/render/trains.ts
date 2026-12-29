/** Trains that run up and down each line and call at its stations. */
import { Matrix4 } from 'three';
import { TRAIN, TRAINS, vehicleModel } from '../config/vehicles.ts';
import { TILE } from '../config/scale.ts';
import { railMask } from '../sim/network.ts';
import { DIRECTIONS, type World } from '../sim/world.ts';
import { along, lane, sideTowards, type LanePoint } from './lanes.ts';
import type { ModelBatch } from './modelBatch.ts';
import { vehicleMatrix } from './pose.ts';

interface Train {
  path: number[];
  handles: number[];
  /** How far the front has come from the start of the line, and which way it is going. */
  s: number;
  way: 1 | -1;
  speed: number;
  wait: number;
  /** Distances of the middles of the stations. */
  stops: number[];
  last: number;
  length: number;
}

const CAR = 13.1;

export class TrainView {
  private readonly batch: ModelBatch;
  private world: World;
  private trains: Train[] = [];
  private version = -1;
  private stationCount = -1;
  /** Tiles where the road must wait. */
  readonly blocked = new Set<number>();

  constructor(batch: ModelBatch, world: World) {
    this.batch = batch;
    this.world = world;
  }

  get count(): number {
    return this.trains.length;
  }

  setWorld(world: World): void {
    this.world = world;
    this.version = -1;
  }

  /** Tiles reached from one end of a line, and how they were reached. */
  private walk(from: number): { order: number[]; back: Map<number, number> } {
    const { world } = this;
    const back = new Map<number, number>([[from, -1]]);
    const order = [from];
    for (let k = 0; k < order.length; k++) {
      const mask = railMask(world, order[k]);
      for (let d = 0; d < 4; d++) {
        const n = order[k] + DIRECTIONS[d].x + DIRECTIONS[d].y * world.width;
        if (!(mask & (1 << d)) || back.has(n)) continue;
        back.set(n, order[k]);
        order.push(n);
      }
    }
    return { order, back };
  }

  private lay(): void {
    const { world } = this;
    this.batch.removeAll();
    this.trains = [];
    const seen = new Set<number>();
    let line = 0;
    for (let i = 0; i < world.size; i++) {
      if (!world.rail[i] || seen.has(i)) continue;
      const { order } = this.walk(i);
      for (const t of order) seen.add(t);
      if (order.length < 4) continue;
      // The longest run of the line: from the tile furthest from anywhere, to the one furthest from it.
      const far = this.walk(order[order.length - 1]);
      const path: number[] = [];
      for (let t = far.order[far.order.length - 1]; t >= 0; t = far.back.get(t)!) path.push(t);
      const stops = path.flatMap((t, k) => (world.buildingAt[t] ? [(k + 0.5) * TILE] : []));
      const cars = path.length >= 8 ? 2 : 1;
      const model = vehicleModel(TRAINS[(line++ + world.seed) % TRAINS.length]);
      const handles = Array.from({ length: cars }, () => this.batch.add(model, new Matrix4().makeScale(0, 0, 0)));
      const length = cars * CAR;
      this.trains.push({ path, handles, s: Math.min(path.length * TILE - 1, length + 1 + TILE), way: 1, speed: 0, wait: 1, stops, last: -1, length });
    }
  }

  update(dt: number): void {
    const { world } = this;
    if (this.version !== world.roadVersion || this.stationCount !== world.buildings.size) {
      let stations = 0;
      for (const b of world.buildings.values()) if (b.type === 'station') stations++;
      if (this.version !== world.roadVersion || stations !== this.stations) this.lay();
      this.stations = stations;
      this.version = world.roadVersion;
      this.stationCount = world.buildings.size;
    }
    this.blocked.clear();
    for (const t of this.trains) this.run(t, dt);
  }
  private stations = -1;

  private run(t: Train, dt: number): void {
    const { world } = this;
    const total = t.path.length * TILE;
    // `s` is the leading end; the rest of the train is behind it.
    const goal = this.nextStop(t, total);
    const left = Math.abs(goal - t.s);
    if (t.wait > 0) t.wait -= dt;
    else {
      const target = Math.min(TRAIN.speed, Math.max(0.8, Math.sqrt(2 * TRAIN.slowdown * left)));
      t.speed += Math.max(-TRAIN.slowdown * 1.5 * dt, Math.min(3 * dt, target - t.speed));
      const move = Math.min(left, t.speed * dt);
      t.s += move * t.way;
      if (left - move < 0.05) {
        t.speed = 0;
        t.wait = dt > 0 ? TRAIN.stop : 0;
        t.last = goal;
        const end = t.way > 0 ? total - 0.6 : 0.6;
        if (Math.abs(goal - end) < 0.1 && dt > 0) {
          // The other end leads now.
          t.s -= t.way * t.length;
          t.way = t.way > 0 ? -1 : 1;
          t.last = -1;
        }
      }
    }
    const matrix = new Matrix4();
    t.handles.forEach((h, k) => {
      const middle = t.s - t.way * (k + 0.5) * CAR;
      const p = this.at(t, middle);
      // Every car but the front one looks backwards, so both ends have a cab.
      const face = k === 0 ? t.way : -t.way;
      this.batch.move(h, vehicleMatrix(world, p.x, p.z, p.dx * face, p.dz * face, 4.5, 1, matrix, 0.12));
    });
    // Close level crossings under the train and ahead of it.
    const from = Math.floor((t.s - t.way * t.length) / TILE);
    const to = Math.floor((t.s + t.way * (8 + t.speed * 2)) / TILE);
    for (let k = Math.max(0, Math.min(from, to)); k <= Math.min(t.path.length - 1, Math.max(from, to)); k++) if (world.road[t.path[k]]) this.blocked.add(t.path[k]);
  }

  /** Where the front should stop next: with the train alongside a station, or at the end. */
  private nextStop(t: Train, total: number): number {
    const end = t.way > 0 ? total - 0.6 : 0.6;
    let best = end;
    for (const s of t.stops) {
      const front = Math.min(total - 0.6, Math.max(0.6, s + t.way * (t.length / 2)));
      if ((front - t.s) * t.way < 0.1 || Math.abs(front - t.last) < 0.1) continue;
      if ((best - front) * t.way > 0) best = front;
    }
    return best;
  }

  private readonly point: LanePoint = { x: 0, z: 0, dx: 1, dz: 0 };

  private at(t: Train, s: number): LanePoint {
    const { width } = this.world;
    const k = Math.min(t.path.length - 1, Math.max(0, Math.floor(s / TILE)));
    const tile = t.path[k];
    const ahead = k + 1 < t.path.length ? sideTowards(width, tile, t.path[k + 1]) : -1;
    const behind = k > 0 ? sideTowards(width, tile, t.path[k - 1]) : (ahead + 2) % 4;
    const l = lane(behind, ahead >= 0 ? ahead : (behind + 2) % 4, 0);
    along(l, ((s - k * TILE) / TILE) * l.length, this.point);
    this.point.x += (tile % width) * TILE;
    this.point.z += Math.floor(tile / width) * TILE;
    return this.point;
  }
}
