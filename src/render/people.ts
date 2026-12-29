/**
 * People out walking. Each keeps to the pavement on one side of the street and follows it round
 * the block, so nobody has to cross the road. For show only.
 */
import { BatchedMesh, BufferAttribute, BufferGeometry, Matrix4, type Object3D, type Vector3 } from 'three';
import { createCityMaterial } from '../assets/material.ts';
import { ROOT } from '../assets/root.ts';
import { Surface } from '../assets/surface.ts';
import { PEOPLE } from '../config/people.ts';
import { ROAD_TOP, TILE } from '../config/scale.ts';
import { roadMask } from '../sim/network.ts';
import { network } from '../sim/roads.ts';
import { DIRECTIONS, Road, type World } from '../sim/world.ts';
import { wayHeight } from './pose.ts';

interface Walker {
  id: number;
  person: number;
  /** Which geometry it shows. */
  shown: number;
  tile: number;
  /** Direction of travel, and which side the kerb-to-wall line is on: 1 left, -1 right. */
  way: number;
  hand: 1 | -1;
  /** Their own distance from the edge, so that people can pass each other. */
  edge: number;
  /** Corners of the line across this tile, in metres from its corner, and the way out of it. */
  line: [number, number][];
  out: number;
  leg: number;
  along: number;
  walked: number;
  pace: number;
  left: number;
  size: number;
}

/** Reads people.bin; see scripts/bake-people.ts. Each person comes twice: detailed, then light. */
function unpack(data: DataView): BufferGeometry[][] {
  const count = data.getUint16(0, true);
  const frames = data.getUint16(2, true);
  let at = 4;
  const people: BufferGeometry[][] = [];
  for (let p = 0; p < count * 2; p++) {
    const vertices = data.getUint16(at, true);
    const indices = data.getUint16(at + 2, true);
    at += 4;
    const color = new Uint8Array(vertices * 4).fill(255);
    const surface = new Uint8Array(vertices * 4);
    for (let i = 0; i < vertices; i++) {
      for (let k = 0; k < 3; k++) color[i * 4 + k] = data.getUint8(at + i * 3 + k);
      surface.set([204, 0, 0, Surface.Metal], i * 4);
    }
    at += vertices * 3;
    const index = Uint32Array.from({ length: indices }, (_, i) => data.getUint16(at + i * 2, true));
    at += indices * 2;
    people.push(
      Array.from({ length: frames }, () => {
        const g = new BufferGeometry();
        const position = Float32Array.from({ length: vertices * 3 }, (_, i) => data.getInt16(at + i * 2, true) / 1000);
        at += vertices * 6;
        g.setAttribute('position', new BufferAttribute(position, 3));
        g.setIndex(new BufferAttribute(index, 1));
        g.computeVertexNormals();
        const smooth = g.getAttribute('normal');
        const normal = new Int8Array(vertices * 4);
        for (let i = 0; i < vertices; i++) normal.set([smooth.getX(i) * 127, smooth.getY(i) * 127, smooth.getZ(i) * 127, 0], i * 4);
        g.setAttribute('normal', new BufferAttribute(normal, 4, true));
        g.setAttribute('color', new BufferAttribute(color, 4, true));
        g.setAttribute('surface', new BufferAttribute(surface, 4));
        return g;
      }),
    );
  }
  return people;
}

export class PeopleView {
  private readonly parent: Object3D;
  private mesh: BatchedMesh | null = null;
  /** Geometry numbers: one list of poses per person. */
  private poses: number[][] = [];
  private readonly walkers: Walker[] = [];
  private world: World;
  private roads = -1;
  private wait = 0;
  private hidden = false;
  private camera: Vector3 | null = null;

  constructor(parent: Object3D, world: World) {
    this.parent = parent;
    this.world = world;
  }

  async open(): Promise<void> {
    const data = await fetch(`${ROOT}models/people.bin`).then((r) => r.arrayBuffer());
    const people = unpack(new DataView(data));
    let vertices = 0;
    let indices = 0;
    for (const g of people.flat()) {
      vertices += g.getAttribute('position').count;
      indices += g.index!.count;
    }
    const mesh = new BatchedMesh(PEOPLE.most, vertices, indices, createCityMaterial());
    this.poses = people.map((frames) => frames.map((g) => mesh.addGeometry(g)));
    mesh.name = 'people';
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.sortObjects = false;
    mesh.visible = false;
    this.parent.add(mesh);
    this.mesh = mesh;
  }

  get count(): number {
    return this.walkers.length;
  }

  setWorld(world: World): void {
    this.world = world;
    for (const w of this.walkers) this.mesh?.deleteInstance(w.id);
    this.walkers.length = 0;
    this.roads = -1;
  }

  private streets(tile: number): number {
    // Motorways have no pavement.
    let mask = roadMask(this.world, tile);
    DIRECTIONS.forEach((d, k) => {
      if (mask & (1 << k) && this.world.road[tile + d.x + d.y * this.world.width] !== Road.Street) mask &= ~(1 << k);
    });
    return mask;
  }

  private add(): void {
    const { world, mesh } = this;
    if (!mesh) return;
    // Start at the door of somewhere with people in it.
    const doors = this.doors();
    if (doors.length === 0) return;
    const tile = doors[Math.floor(Math.random() * doors.length)];
    const mask = this.streets(tile);
    const ways = [0, 1, 2, 3].filter((d) => mask & (1 << ((d + 2) % 4)));
    if (ways.length === 0 || world.bridge[tile]) return;
    const person = Math.floor(Math.random() * (this.poses.length / 2));
    const [least, most] = PEOPLE.trip;
    const w: Walker = {
      id: mesh.addInstance(this.poses[person * 2][0]), person, shown: -1, tile, way: ways[Math.floor(Math.random() * ways.length)], hand: Math.random() < 0.5 ? 1 : -1, edge: PEOPLE.edge + (Math.random() - 0.5) * 0.9,
      line: [], out: 0, leg: 0, along: 0, walked: Math.random() * 5, pace: PEOPLE.speed * (0.8 + Math.random() * 0.45), left: least + Math.random() * (most - least), size: 0,
    };
    this.cross(w);
    this.walkers.push(w);
  }

  private doorList: number[] = [];
  private doorAge = 0;
  private doors(): number[] {
    if (this.doorAge-- <= 0) {
      this.doorAge = 60;
      this.doorList = [];
      for (const b of this.world.buildings.values()) if (b.door >= 0 && !b.abandoned) for (let k = 0; k < Math.min(8, 1 + b.people / 30); k++) this.doorList.push(b.door);
    }
    return this.doorList;
  }

  /** Works out the line across the tile someone has just stepped onto. */
  private cross(w: Walker): void {
    const mask = this.streets(w.tile);
    const open = (d: number): boolean => (mask & (1 << (((d % 4) + 4) % 4))) > 0;
    const wall = w.way - w.hand;
    const e = w.edge;
    // Positions are given as (forward, away from the wall side), both 0 to TILE.
    const at = (forward: number, from: number): [number, number] => {
      const f = DIRECTIONS[w.way];
      const s = DIRECTIONS[(wall + 6) % 4];
      const px = f.x > 0 ? forward : f.x < 0 ? TILE - forward : s.x > 0 ? from : TILE - from;
      const pz = f.y > 0 ? forward : f.y < 0 ? TILE - forward : s.y > 0 ? from : TILE - from;
      return [px, pz];
    };
    if (open(wall)) {
      w.line = [at(0, e), at(e, e), at(e, 0)];
      w.out = (wall + 4) % 4;
    } else if (open(w.way)) {
      w.line = [at(0, e), at(TILE, e)];
      w.out = w.way;
    } else if (open(w.way + w.hand)) {
      w.line = [at(0, e), at(TILE - e, e), at(TILE - e, TILE)];
      w.out = (w.way + w.hand + 4) % 4;
    } else {
      w.line = [at(0, e), at(TILE - e, e), at(TILE - e, TILE - e), at(0, TILE - e)];
      w.out = (w.way + 2) % 4;
    }
    w.leg = 0;
    w.along = 0;
  }

  private readonly matrix = new Matrix4();

  update(dt: number, distance = 0, camera: Vector3 | null = null): void {
    this.camera = camera;
    const { mesh, world } = this;
    if (!mesh) return;
    this.hidden = distance > PEOPLE.range;
    mesh.visible = !this.hidden && this.walkers.length > 0;
    if (this.roads !== world.roadVersion) {
      this.roads = world.roadVersion;
      network(world);
      for (const w of this.walkers) w.left = world.road[w.tile] === Road.Street ? w.left : 0;
    }
    this.wait -= dt;
    if (dt > 0 && this.wait <= 0) {
      this.wait = 0.2;
      const wanted = Math.min(PEOPLE.most, Math.ceil(world.stats.population / PEOPLE.residentsEach));
      for (let k = 0; k < 6 && this.walkers.length < wanted; k++) this.add();
    }
    for (let k = this.walkers.length - 1; k >= 0; k--) {
      const w = this.walkers[k];
      w.left -= dt;
      w.size = w.left <= 0 ? w.size - dt * 2 : Math.min(1, w.size + dt * 2);
      if (w.size <= 0 && w.left <= 0) {
        mesh.deleteInstance(w.id);
        this.walkers[k] = this.walkers[this.walkers.length - 1];
        this.walkers.pop();
        continue;
      }
      this.step(w, dt);
    }
  }

  private step(w: Walker, dt: number): void {
    const { world, mesh } = this;
    w.along += w.pace * dt;
    w.walked += w.pace * dt;
    for (let guard = 0; guard < 8; guard++) {
      const [a, b] = [w.line[w.leg], w.line[w.leg + 1]];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (w.along < length) break;
      w.along -= length;
      if (++w.leg < w.line.length - 1) continue;
      const d = DIRECTIONS[w.out];
      const x = (w.tile % world.width) + d.x;
      const y = Math.floor(w.tile / world.width) + d.y;
      const carry = w.along;
      if (!world.inside(x, y) || world.road[world.index(x, y)] !== Road.Street) {
        // The street has gone.
        w.leg = 0;
        w.along = 0;
        w.left = 0;
        break;
      }
      w.tile = world.index(x, y);
      w.way = w.out;
      this.cross(w);
      w.along = carry;
    }
    if (this.hidden) return;
    const a = w.line[w.leg];
    const b = w.line[w.leg + 1];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const dx = (b[0] - a[0]) / length;
    const dz = (b[1] - a[1]) / length;
    const x = (w.tile % world.width) * TILE + a[0] + dx * w.along;
    const z = Math.floor(w.tile / world.width) * TILE + a[1] + dz * w.along;
    const s = PEOPLE.size * Math.max(0.01, w.size);
    // The figures face south (+z).
    this.matrix.set(dz * s, 0, dx * s, x, 0, s, 0, wayHeight(world, x, z) + ROAD_TOP, -dx * s, 0, dz * s, z, 0, 0, 0, 1);
    mesh!.setMatrixAt(w.id, this.matrix);
    const near = this.camera ? Math.hypot(this.camera.x - x, this.camera.y, this.camera.z - z) < PEOPLE.near : true;
    const poses = this.poses[w.person * 2 + (near ? 0 : 1)];
    const pose = poses[1 + (Math.floor((w.walked / PEOPLE.cycle) * (poses.length - 1)) % (poses.length - 1))];
    if (pose !== w.shown) {
      w.shown = pose;
      mesh!.setGeometryIdAt(w.id, pose);
    }
  }
}
