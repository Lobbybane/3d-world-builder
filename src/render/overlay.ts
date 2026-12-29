/** Colours the whole city by one thing at a time: power, land value, traffic and so on. */
import { Color, DataTexture, NearestFilter, LinearFilter, SRGBColorSpace } from 'three';
import { sceneUniforms } from '../assets/material.ts';
import { OVERLAY } from '../config/palette.ts';
import { TILE } from '../config/scale.ts';
import type { ResultLayer, World } from '../sim/world.ts';

export interface OverlayLook {
  id: ResultLayer;
  name: string;
  colors: readonly string[];
  /** Layer value that gets the last colour. */
  most: number;
  /** Words for the two ends of the legend. */
  ends: readonly [string, string];
  /** Only roads and buildings mean something. */
  network?: boolean;
  roadsOnly?: boolean;
}

export const OVERLAYS: readonly OverlayLook[] = [
  { id: 'power', name: 'Power', colors: OVERLAY.power, most: 2, ends: ['None', 'Supplied'], network: true },
  { id: 'water', name: 'Water', colors: OVERLAY.water, most: 2, ends: ['None', 'Supplied'], network: true },
  { id: 'landValue', name: 'Land value', colors: OVERLAY.value, most: 80, ends: ['Low', 'High'] },
  { id: 'traffic', name: 'Traffic', colors: OVERLAY.traffic, most: 130, ends: ['Clear', 'Jammed'], roadsOnly: true },
  { id: 'pollution', name: 'Pollution', colors: OVERLAY.dirt, most: 80, ends: ['Clean', 'Dirty'] },
  { id: 'noise', name: 'Noise', colors: OVERLAY.noise, most: 80, ends: ['Quiet', 'Loud'] },
  { id: 'crime', name: 'Crime', colors: OVERLAY.crime, most: 60, ends: ['Safe', 'Risky'] },
  { id: 'fire', name: 'Fire cover', colors: OVERLAY.service, most: 100, ends: ['None', 'Close by'], network: true },
  { id: 'police', name: 'Police cover', colors: OVERLAY.service, most: 100, ends: ['None', 'Close by'], network: true },
  { id: 'health', name: 'Health care', colors: OVERLAY.service, most: 100, ends: ['None', 'Close by'], network: true },
  { id: 'education', name: 'Education', colors: OVERLAY.service, most: 100, ends: ['None', 'Close by'], network: true },
  { id: 'transit', name: 'Public transport', colors: OVERLAY.service, most: 45, ends: ['None', 'Well served'], network: true },
];

export class OverlayView {
  private look: OverlayLook | null = null;
  private texture: DataTexture | null = null;
  private clock = 0;

  get shown(): OverlayLook | null {
    return this.look;
  }

  show(world: World, id: ResultLayer | null): void {
    this.look = OVERLAYS.find((o) => o.id === id) ?? null;
    this.clock = 0;
    if (this.look) this.paint(world);
  }

  /** Fades in and out, and keeps up with the city. */
  update(world: World, dt: number): void {
    const on = sceneUniforms.uOverlayOn;
    const goal = this.look ? 0.86 : 0;
    on.value += Math.sign(goal - on.value) * Math.min(Math.abs(goal - on.value), dt * 4);
    if (!this.look) return;
    this.clock += dt;
    if (this.clock < 0.4) return;
    this.clock = 0;
    this.paint(world);
  }

  private paint(world: World): void {
    const { look } = this;
    if (!look) return;
    const old = this.texture?.image as { width: number; height: number; data: Uint8Array } | undefined;
    const data = old && old.width === world.width && old.height === world.height ? old.data : new Uint8Array(world.size * 4);
    const ramp = Array.from({ length: 33 }, (_, k) => mixed(look.colors, k / 32));
    const idle = bytes(new Color(OVERLAY.idle));
    const layer = world[look.id];
    for (let i = 0; i < world.size; i++) {
      const built = world.road[i] > 0 || world.buildingAt[i] > 0 || (look.id === 'power' && world.wire[i] > 0);
      const means = look.roadsOnly ? world.road[i] > 0 : !look.network || built || layer[i] > 0;
      const c = means ? ramp[Math.round(Math.min(1, layer[i] / look.most) * 32)] : idle;
      data.set(c, i * 4);
      // Open land shows faintly, so the shape of the country can still be read.
      data[i * 4 + 3] = means ? (look.network && !built ? 120 : 255) : 150;
    }
    if (!old || old.data !== data) {
      this.texture?.dispose();
      this.texture = new DataTexture(data, world.width, world.height);
      this.texture.colorSpace = SRGBColorSpace;
      sceneUniforms.uOverlay.value = this.texture;
      sceneUniforms.uMap.value.set(world.width * TILE, world.height * TILE);
    }
    const crisp = look.network || look.roadsOnly;
    this.texture!.magFilter = this.texture!.minFilter = crisp ? NearestFilter : LinearFilter;
    this.texture!.needsUpdate = true;
  }
}

function mixed(colors: readonly string[], t: number): number[] {
  const at = t * (colors.length - 1);
  const k = Math.min(colors.length - 2, Math.floor(at));
  return bytes(new Color(colors[k]).lerp(new Color(colors[k + 1]), at - k));
}

function bytes(c: Color): number[] {
  const hex = c.getHex(SRGBColorSpace);
  return [hex >> 16, (hex >> 8) & 255, hex & 255, 255];
}
