/** The bed of stones under railway track, following its curves and slopes. */
import { BufferAttribute, BufferGeometry, Color, Mesh, type Scene } from 'three';
import { createCityMaterial } from '../assets/material.ts';
import { Surface } from '../assets/surface.ts';
import { PALETTE } from '../config/palette.ts';
import { TILE } from '../config/scale.ts';
import { railMask, ways } from '../sim/network.ts';
import type { World } from '../sim/world.ts';
import { along, lane, type LanePoint } from './lanes.ts';
import { wayHeight } from './pose.ts';

const TOP = 1.75;
const FOOT = 2.45;
const LIFT = 0.13;

export class Ballast {
  private readonly mesh: Mesh<BufferGeometry, ReturnType<typeof createCityMaterial>>;
  private version = -1;
  private world: World | null = null;

  constructor(scene: Scene) {
    this.mesh = new Mesh(new BufferGeometry(), createCityMaterial());
    this.mesh.name = 'ballast';
    this.mesh.receiveShadow = true;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  refresh(world: World): void {
    if (this.world === world && this.version === world.roadVersion) return;
    this.world = world;
    this.version = world.roadVersion;
    const position: number[] = [];
    const normal: number[] = [];
    const p: LanePoint = { x: 0, z: 0, dx: 1, dz: 0 };
    const strip = (tile: number, from: number, to: number, s0: number, s1: number): void => {
      const l = lane(from, to, 0);
      const x0 = (tile % world.width) * TILE;
      const z0 = Math.floor(tile / world.width) * TILE;
      const steps = l.bend ? 7 : 3;
      let last: number[][] | null = null;
      for (let k = 0; k <= steps; k++) {
        along(l, l.length * (s0 + ((s1 - s0) * k) / steps), p);
        const row = [-FOOT, -TOP, TOP, FOOT].map((w, n) => {
          const x = Math.min(world.width * TILE, Math.max(0, x0 + p.x + p.dz * w));
          const z = Math.min(world.height * TILE, Math.max(0, z0 + p.z - p.dx * w));
          return [x, wayHeight(world, x, z) + (n === 1 || n === 2 ? LIFT : -0.05), z];
        });
        if (last)
          for (let n = 0; n < 3; n++) {
            for (const v of [last[n], row[n], last[n + 1], row[n], row[n + 1], last[n + 1]]) position.push(...v);
            for (let v = 0; v < 6; v++) normal.push(0, 127, 0, 0);
          }
        last = row;
      }
    };
    for (let i = 0; i < world.size; i++) {
      if (!world.rail[i] || world.road[i]) continue;
      const mask = railMask(world, i);
      const sides = [0, 1, 2, 3].filter((d) => mask & (1 << d));
      if (ways(mask) === 0) strip(i, 3, 1, 0, 1);
      else if (ways(mask) === 1) strip(i, sides[0], (sides[0] + 2) % 4, 0, 0.8);
      else for (const a of sides) for (const b of sides) if (a < b) strip(i, a, b, 0, 1);
    }
    this.mesh.visible = position.length > 0;
    this.mesh.geometry.dispose();
    const g = new BufferGeometry();
    const count = position.length / 3;
    const stone = new Color(PALETTE.ballast);
    const color = new Uint8Array(count * 4);
    const surface = new Uint8Array(count * 4);
    for (let i = 0; i < count; i++) {
      color.set([Math.sqrt(stone.r) * 255, Math.sqrt(stone.g) * 255, Math.sqrt(stone.b) * 255, 255], i * 4);
      surface.set([242, 0, 0, Surface.Plain], i * 4);
    }
    g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
    g.setAttribute('normal', new BufferAttribute(new Int8Array(normal), 4, true));
    g.setAttribute('color', new BufferAttribute(color, 4, true));
    g.setAttribute('surface', new BufferAttribute(surface, 4));
    this.mesh.geometry = g;
  }
}
