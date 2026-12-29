/**
 * The traffic you see: a sample of the trips the sim works out. Cars follow those routes, keep to
 * the left, queue behind one another and wait for lights and trains. Nothing here changes the city.
 */
import { Matrix4, Vector3 } from 'three';
import type { ModelLibrary } from '../assets/library.ts';
import { buildingType } from '../config/buildings.ts';
import { JUNCTIONS } from '../config/roads.ts';
import { BUSES, DRIVING, GOODS, PRIVATE, RESPONSE, vehicleModel, type Fleet } from '../config/vehicles.ts';
import { TILE } from '../config/scale.ts';
import { controlAt, motorwayMask, ways } from '../sim/network.ts';
import { network, shortestWay } from '../sim/roads.ts';
import { Road, type World } from '../sim/world.ts';
import { along, lane, sideTowards, type Lane, type LanePoint } from './lanes.ts';
import type { ModelBatch } from './modelBatch.ts';
import { vehicleMatrix } from './pose.ts';

interface Car {
  handle: number;
  path: Int32Array;
  /** Which tile of the path it is on, the line it takes there, and how far along it is. */
  step: number;
  lane: Lane;
  /** Side it came in by. */
  from: number;
  s: number;
  speed: number;
  /** Half its length. */
  reach: number;
  /** How far it has moved over to the outer half of a motorway. */
  over: number;
  /** Side to side place on a motorway half, so that both lanes are used. */
  drift: number;
  size: number;
  leaving: boolean;
  stuck: number;
  /** Emergency vehicles do not wait, and stay at the scene for a while. */
  urgent: boolean;
  stay: number;
  /** Junction it has been let into, or -1. */
  pass: number;
}

const LIGHTS = JUNCTIONS.findIndex((j) => j?.id === 'trafficlights');
const ROUNDABOUT = JUNCTIONS.findIndex((j) => j?.id === 'roundabout');

export class CarView {
  private readonly batch: ModelBatch;
  private readonly library: ModelLibrary;
  private world: World;
  private readonly cars: Car[] = [];
  /** Called with every vehicle on the road as it moves, for its headlights. */
  onPose: ((matrix: Matrix4, reach: number) => void) | null = null;
  private readonly fleets = new Map<Fleet, { models: string[]; weights: number[]; total: number }>();
  private clock = 0;
  private nextCar = 0;
  private roads = -1;
  private readonly where = new Map<number, Car[]>();
  private readonly attending = new Map<number, number>();
  /** Tiles that a train is on or about to reach. */
  blocked: ReadonlySet<number> = new Set();

  constructor(batch: ModelBatch, library: ModelLibrary, world: World) {
    this.batch = batch;
    this.library = library;
    this.world = world;
  }

  get count(): number {
    return this.cars.length;
  }

  setWorld(world: World): void {
    this.world = world;
    this.batch.removeAll();
    this.cars.length = 0;
    this.attending.clear();
    this.roads = -1;
  }

  /** Something in the traffic near a point, for sound: how many vehicles are moving there. */
  near(x: number, z: number, range: number): number {
    let n = 0;
    const p = new Vector3();
    for (const c of this.cars) {
      this.batch.centreOf(c.handle, p);
      if (c.speed > 1 && Math.hypot(p.x - x, p.z - z) < range) n++;
    }
    return n;
  }

  private pick(fleet: Fleet): string {
    let f = this.fleets.get(fleet);
    if (!f) {
      f = { models: [], weights: [], total: 0 };
      for (const [prefix, weight] of fleet.families) {
        const models = Object.keys(this.library.entries).filter((id) => id.startsWith(`vehicles/${prefix}`) && !/parked|police|ambulance|fire|racecourse|hearse/.test(id));
        for (const m of models) {
          f.models.push(m);
          f.weights.push(weight / models.length);
          f.total += weight / models.length;
        }
      }
      this.fleets.set(fleet, f);
    }
    let left = Math.random() * f.total;
    for (let k = 0; k < f.models.length; k++) if ((left -= f.weights[k]) <= 0) return f.models[k];
    return f.models[0];
  }

  private add(path: Int32Array, model: string, urgent = false): Car | null {
    if (path.length < 2) return null;
    const box = this.library.bounds(model);
    const { width } = this.world;
    const from = (sideTowards(width, path[0], path[1]) + 2) % 4;
    const car: Car = {
      handle: this.batch.add(model, new Matrix4().makeScale(0, 0, 0)),
      path, step: 0, from, lane: this.laneOn(path, 0, from), s: TILE * 0.4, speed: 0, reach: Math.max(0.9, (box.max.x - box.min.x) / 2), over: 0,
      drift: Math.random() < 0.5 ? -1 : 1, size: 0, leaving: false, stuck: 0, urgent, stay: urgent ? 12 : 0, pass: -1,
    };
    this.cars.push(car);
    return car;
  }

  private laneOn(path: Int32Array, step: number, from: number): Lane {
    const { width } = this.world;
    const to = step + 1 < path.length ? sideTowards(width, path[step], path[step + 1]) : (from + 2) % 4;
    return lane(from, to, DRIVING.lane, controlAt(this.world, path[step]) === ROUNDABOUT);
  }

  /** How many vehicles the city should show. */
  private wanted(): number {
    return Math.min(DRIVING.most, this.world.trips.length * 2, Math.ceil(this.world.stats.population / DRIVING.peoplePerCar));
  }

  private launch(): void {
    const { world } = this;
    const stops: number[] = [];
    if (Math.random() < 0.09) for (const b of world.buildings.values()) if (b.door >= 0 && (b.type === 'busStop' || b.type === 'station')) stops.push(b.door);
    if (stops.length > 1) {
      const a = stops[Math.floor(Math.random() * stops.length)];
      const b = stops[Math.floor(Math.random() * stops.length)];
      const way = a === b ? null : shortestWay(world, a, b);
      if (way) this.add(way, this.pick(BUSES));
      return;
    }
    const trip = world.trips[Math.floor(Math.random() * world.trips.length)];
    if (!trip || trip.path.length < 3 || !this.passable(trip.path)) return;
    // Half of everyone is on the way home.
    this.add(Math.random() < 0.5 ? trip.path : trip.path.slice().reverse(), this.pick(trip.kind === 'goods' ? GOODS : PRIVATE));
  }

  private passable(path: Int32Array, from = 0): boolean {
    const { ways: next } = network(this.world);
    for (let k = from; k + 1 < path.length; k++) if (next[path[k] * 4 + sideTowards(this.world.width, path[k], path[k + 1])] !== path[k + 1]) return false;
    return true;
  }

  /** Sends fire engines to fires, from the nearest fire station that can get there. */
  private respond(): void {
    const { world } = this;
    for (const [id, until] of this.attending) if (this.clock > until) this.attending.delete(id);
    for (const b of world.buildings.values()) {
      if (!b.burning || b.door < 0 || this.attending.has(b.id)) continue;
      this.attending.set(b.id, this.clock + 40);
      let best: Int32Array | null = null;
      for (const s of world.buildings.values()) {
        if (s.door < 0 || buildingType(s.type).service !== 'fire' || s.door === b.door) continue;
        const way = shortestWay(world, s.door, b.door);
        if (way && (!best || way.length < best.length)) best = way;
      }
      if (best) this.add(best, vehicleModel(RESPONSE.fire[b.id % RESPONSE.fire.length]), true);
    }
  }

  /** Moves everything on by `dt` seconds. */
  update(dt: number): void {
    const { world } = this;
    this.clock += dt;
    if (this.roads !== world.roadVersion) {
      this.roads = world.roadVersion;
      for (const c of this.cars) if (!world.road[c.path[c.step]] || !this.passable(c.path, c.step)) c.leaving = true;
    }
    if (dt > 0) {
      this.nextCar -= dt;
      const short = this.wanted() - this.cars.length;
      if (this.nextCar <= 0) {
        this.nextCar = 0.25;
        for (let k = 0; k < Math.min(6, Math.ceil(short / 8)); k++) this.launch();
        this.respond();
      }
    }
    // Who is on which tile, coming from which side.
    const { where } = this;
    where.clear();
    for (const c of this.cars) {
      const key = c.path[c.step] * 4 + c.from;
      const list = where.get(key);
      if (list) list.push(c);
      else where.set(key, [c]);
    }
    for (let k = this.cars.length - 1; k >= 0; k--) {
      const c = this.cars[k];
      this.drive(c, dt);
      c.size = c.leaving ? c.size - dt * 2.5 : Math.min(1, c.size + dt * 2.5);
      if (c.leaving && c.size <= 0) {
        this.batch.remove(c.handle);
        this.cars[k] = this.cars[this.cars.length - 1];
        this.cars.pop();
      } else this.pose(c, dt);
    }
  }

  /** Clear road ahead, in metres, as far as this car cares. */
  private room(c: Car): number {
    const { world, where } = this;
    const tile = c.path[c.step];
    let clear = 60;
    for (const o of where.get(tile * 4 + c.from) ?? []) if (o !== c && !o.leaving && (o.s > c.s || (o.s === c.s && o.handle < c.handle))) clear = Math.min(clear, o.s - c.s - o.reach - c.reach - 1.2);
    if (c.step + 1 >= c.path.length) return clear;
    const next = c.path[c.step + 1];
    const left = c.lane.length - c.s;
    const from = (sideTowards(world.width, tile, next) + 2) % 4;
    for (const o of where.get(next * 4 + from) ?? []) if (!o.leaving) clear = Math.min(clear, left + o.s - o.reach - c.reach - 1.2);
    if (c.urgent) return Math.max(clear, 1);
    const line = left - c.reach - (ways(network(world).mask[next]) > 2 ? 0.4 : 0.1);
    if (line < -0.6) return clear;
    if (this.blocked.has(next) && !this.blocked.has(tile)) return Math.min(clear, line);
    if (c.pass === next || ways(network(world).mask[next]) < 3 || world.road[next] !== Road.Street) return clear;
    if (line < 14 && this.mayEnter(c, next, from)) {
      c.pass = next;
      return clear;
    }
    return Math.min(clear, line);
  }

  /** Whether a vehicle can cross a junction now: the lights, anyone in the way, and room to get out. */
  private mayEnter(c: Car, next: number, from: number): boolean {
    const { world } = this;
    const control = controlAt(world, next);
    if (control === LIGHTS) {
      const t = (this.clock / DRIVING.lights + (next % 7) / 7) % 1;
      if (!(from % 2 === 0 ? t < 0.42 : t > 0.5 && t < 0.92)) return false;
    }
    const patient = c.stuck < 9;
    const after = c.step + 2 < c.path.length ? c.path[c.step + 2] : -1;
    const to = after < 0 ? (from + 2) % 4 : sideTowards(world.width, next, after);
    if (after >= 0 && patient) for (const o of this.where.get(after * 4 + ((to + 2) % 4)) ?? []) if (o.s - o.reach < c.reach * 2 + 1.5 && o.speed < 3) return false;
    for (const o of this.cars) {
      if (o === c || o.pass !== next || o.leaving) continue;
      const inside = o.path[o.step] === next;
      const side = inside ? o.from : (sideTowards(world.width, o.path[o.step], next) + 2) % 4;
      if (side === from) continue;
      if (control === ROUNDABOUT) {
        // Only those about to pass the way in matter.
        if (!inside || !patient) continue;
        const part = o.s / o.lane.length;
        if (part < 0.75) return false;
        continue;
      }
      const exit = inside ? (o.step + 1 < o.path.length ? sideTowards(world.width, next, o.path[o.step + 1]) : (side + 2) % 4) : o.step + 2 < o.path.length ? sideTowards(world.width, next, o.path[o.step + 2]) : (side + 2) % 4;
      const facing = (side + 2) % 4 === from;
      const straight = (a: number, b: number): boolean => (a + 2) % 4 === b;
      const nearSide = (a: number, b: number): boolean => (a + 1) % 4 === b;
      if (facing && (straight(from, to) || nearSide(from, to)) && (straight(side, exit) || nearSide(side, exit))) continue;
      return false;
    }
    return true;
  }

  private drive(c: Car, dt: number): void {
    if (dt === 0) return;
    const { world } = this;
    const tile = c.path[c.step];
    const motorway = world.road[tile] === Road.Motorway;
    const top = motorway ? DRIVING.motorway : c.lane.bend ? (controlAt(world, tile) === ROUNDABOUT ? DRIVING.roundabout : DRIVING.corner) : DRIVING.street;
    const busy = c.urgent ? 1.35 : 1 - 0.55 * Math.min(1, world.traffic[tile] / 130);
    const room = this.room(c);
    const target = Math.min(top * busy, Math.max(0, room) * 1.5);
    c.speed += Math.max(-22 * dt, Math.min((c.urgent ? 9 : 5) * dt, target - c.speed));
    if (c.speed < 0.1 && room < 0.4) {
      c.speed = 0;
      c.stuck += dt;
      if (c.stuck > DRIVING.patience) c.leaving = true;
    } else if (c.speed > 1) c.stuck = 0;
    c.s += c.speed * dt;
    while (c.s >= c.lane.length) {
      if (c.step + 1 >= c.path.length || c.leaving) {
        c.s = c.lane.length;
        c.leaving = true;
        return;
      }
      c.s -= c.lane.length;
      c.from = (sideTowards(world.width, c.path[c.step], c.path[c.step + 1]) + 2) % 4;
      c.step++;
      if (c.pass !== c.path[c.step]) c.pass = -1;
      c.lane = this.laneOn(c.path, c.step, c.from);
    }
    if (c.step === c.path.length - 1 && c.s > TILE * 0.55) {
      if (c.stay > 0) {
        c.speed = 0;
        c.s = TILE * 0.55;
        c.stay -= dt;
      } else c.leaving = true;
    }
  }

  private readonly point: LanePoint = { x: 0, z: 0, dx: 1, dz: 0 };
  private readonly matrix = new Matrix4();

  private pose(c: Car, dt: number): void {
    const { world, point } = this;
    const tile = c.path[c.step];
    along(c.lane, c.s, point);
    // On a motorway, each direction keeps to its own half.
    let aim = 0;
    if (world.road[tile] === Road.Motorway) {
      const heading = Math.abs(point.dx) > Math.abs(point.dz) ? (point.dx > 0 ? 1 : 3) : point.dz > 0 ? 2 : 0;
      const beside = motorwayMask(world, tile);
      const left = beside & (1 << ((heading + 3) % 4));
      const right = beside & (1 << ((heading + 1) % 4));
      aim = (left && !right ? TILE : 0) - DRIVING.lane + c.drift * 1.9;
    }
    const move = Math.max(0.5, c.speed) * dt * 0.45;
    c.over += Math.max(-move, Math.min(move, aim - c.over));
    const x = (tile % world.width) * TILE + point.x + point.dz * c.over;
    const z = Math.floor(tile / world.width) * TILE + point.z - point.dx * c.over;
    this.batch.move(c.handle, vehicleMatrix(world, x, z, point.dx, point.dz, c.reach * 0.7, Math.max(0.01, c.size), this.matrix));
    this.onPose?.(this.matrix, c.reach);
  }
}
