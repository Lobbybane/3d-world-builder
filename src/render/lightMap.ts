/**
 * Pools of light round street lamps and buildings, painted into one small texture that every
 * material reads at night. This lights roads, walls, cars and people alike for almost nothing.
 */
import { Color, DataTexture, LinearFilter, RGBAFormat, UnsignedByteType } from 'three';
import { sceneUniforms } from '../assets/material.ts';
import { buildingType } from '../config/buildings.ts';
import { BUILDING_LIGHT, FIRE_LIGHT, STREET_LAMP } from '../config/effects.ts';
import { LEVEL, MAX_LEVEL, MIN_LEVEL, TILE } from '../config/scale.ts';
import { roadMask } from '../sim/network.ts';
import { DIRECTIONS, Road, type World } from '../sim/world.ts';
import { groundHeight } from './ground.ts';
import { lampSide } from './roads.ts';

/** Texels along one tile. */
const FINE = 4;
const CELL = TILE / FINE;
const LOW = MIN_LEVEL * LEVEL;
const SPAN = (MAX_LEVEL - MIN_LEVEL) * LEVEL;
/** Which way a building's front faces, by quarter turns. */
const FRONT = [DIRECTIONS[2], DIRECTIONS[1], DIRECTIONS[0], DIRECTIONS[3]];

export class LightMap {
  private texture: DataTexture | null = null;
  private light = new Float32Array(0);
  private dirty = true;
  private wait = 0;

  refresh(): void {
    this.dirty = true;
  }

  update(world: World, dt: number): void {
    this.wait -= dt;
    if (!this.dirty || this.wait > 0) return;
    this.dirty = false;
    this.wait = 0.6;
    this.paint(world);
  }

  private stamp(columns: number, rows: number, x: number, z: number, radius: number, strength: number, color: Color): void {
    const x0 = Math.max(0, Math.floor((x - radius) / CELL));
    const x1 = Math.min(columns - 1, Math.ceil((x + radius) / CELL));
    const z0 = Math.max(0, Math.floor((z - radius) / CELL));
    const z1 = Math.min(rows - 1, Math.ceil((z + radius) / CELL));
    for (let r = z0; r <= z1; r++)
      for (let c = x0; c <= x1; c++) {
        const d = Math.hypot((c + 0.5) * CELL - x, (r + 0.5) * CELL - z) / radius;
        if (d >= 1) continue;
        const fall = (1 - d * d) ** 2 * strength;
        const at = (r * columns + c) * 3;
        this.light[at] += color.r * fall;
        this.light[at + 1] += color.g * fall;
        this.light[at + 2] += color.b * fall;
      }
  }

  private paint(world: World): void {
    const columns = world.width * FINE;
    const rows = world.height * FINE;
    if (this.light.length !== columns * rows * 3) {
      this.light = new Float32Array(columns * rows * 3);
      this.texture?.dispose();
      this.texture = new DataTexture(new Uint8Array(columns * rows * 4), columns, rows, RGBAFormat, UnsignedByteType);
      this.texture.magFilter = this.texture.minFilter = LinearFilter;
      sceneUniforms.uLamps.value = this.texture;
      sceneUniforms.uLampSpan.value.set(world.width * TILE, world.height * TILE, LOW, SPAN);
    } else this.light.fill(0);
    const stamp = (x: number, z: number, l: { radius: number; strength: number }, color: Color): void => this.stamp(columns, rows, x, z, l.radius, l.strength, color);

    const lamp = new Color(STREET_LAMP.color);
    for (let i = 0; i < world.size; i++) {
      if (world.road[i] !== Road.Street || world.bridge[i] || world.rail[i] || world.junction[i]) continue;
      const x = i % world.width;
      const y = Math.floor(i / world.width);
      const side = lampSide(x, y, roadMask(world, i));
      if (side < 0) continue;
      const d = DIRECTIONS[side];
      stamp((x + 0.5) * TILE + d.x * STREET_LAMP.out, (y + 0.5) * TILE + d.y * STREET_LAMP.out, STREET_LAMP, lamp);
    }
    const colors = new Map<string, Color>();
    const colorOf = (hex: string): Color => colors.get(hex) ?? colors.set(hex, new Color(hex)).get(hex)!;
    for (const b of world.buildings.values()) {
      const middle = [(b.x + b.w / 2) * TILE, (b.y + b.h / 2) * TILE];
      if (b.burning) stamp(middle[0], middle[1], { ...FIRE_LIGHT, radius: FIRE_LIGHT.radius + Math.max(b.w, b.h) * 5 }, colorOf(FIRE_LIGHT.color));
      const l = BUILDING_LIGHT[buildingType(b.type).group];
      if (!l || b.abandoned) continue;
      if (l.whole) {
        for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) stamp((b.x + x + 0.5) * TILE, (b.y + y + 0.5) * TILE, { radius: l.radius, strength: l.strength * 0.6 }, colorOf(l.color));
        continue;
      }
      const f = FRONT[b.turn % 4];
      const along = f.x ? b.h : b.w;
      for (let k = 0; k < along; k++) {
        const off = (k + 0.5 - along / 2) * TILE;
        stamp(middle[0] + f.x * (b.w / 2) * TILE + (f.x ? 0 : off), middle[1] + f.y * (b.h / 2) * TILE + (f.y ? 0 : off), l, colorOf(l.color));
      }
    }
    const data = this.texture!.image.data as Uint8Array;
    for (let i = 0; i < columns * rows; i++) {
      for (let k = 0; k < 3; k++) data[i * 4 + k] = Math.min(255, Math.sqrt(this.light[i * 3 + k]) * 255);
      const height = groundHeight(world, ((i % columns) + 0.5) * CELL, (Math.floor(i / columns) + 0.5) * CELL);
      data[i * 4 + 3] = ((height - LOW) / SPAN) * 255;
    }
    this.texture!.needsUpdate = true;
  }
}
