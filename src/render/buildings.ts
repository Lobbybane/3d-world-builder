/** Draws the city's buildings, popping up as they are built and folding away when they go. */
import { Matrix4, Vector4 } from 'three';
import { buildingType } from '../config/buildings.ts';
import { LEVEL, TILE } from '../config/scale.ts';
import type { Building, World } from '../sim/world.ts';
import type { ModelBatch } from './modelBatch.ts';
import { paintFor } from './paint.ts';
import { onLot } from './place.ts';

const RISE = 0.9;
const FOLD = 0.35;

interface Shown {
  handle: number;
  type: string;
  matrix: Matrix4;
}

/** Overshoots a little, like a card springing upright. */
export function spring(t: number): number {
  const u = t - 1;
  return 1 + 2.4 * u * u * u + 1.4 * u * u;
}

/** Buildings stand level with the highest corner of their lot. */
export function lotLevel(world: World, b: Pick<Building, 'x' | 'y' | 'w' | 'h'>): number {
  let top = -Infinity;
  for (let y = b.y; y <= b.y + b.h; y++) for (let x = b.x; x <= b.x + b.w; x++) top = Math.max(top, world.cornerLevel(x, y));
  return top;
}

export function buildingMatrix(world: World, b: Building): Matrix4 {
  const { w, h } = buildingType(b.type);
  return onLot(b.x, b.y, w, h, b.turn, lotLevel(world, b) * LEVEL + 0.02);
}

export class BuildingView {
  private readonly batch: ModelBatch;
  private readonly shown = new Map<number, Shown>();
  private readonly rising = new Map<number, number>();
  private folding: { handle: number; matrix: Matrix4; t: number }[] = [];
  /** Called with a building's middle, in metres, when it goes up or comes down. */
  onBuild: (x: number, z: number, size: number, up: boolean) => void = () => {};

  constructor(batch: ModelBatch) {
    this.batch = batch;
  }

  rebuild(world: World): void {
    this.batch.removeAll();
    this.shown.clear();
    this.rising.clear();
    this.folding = [];
    for (const b of world.buildings.values()) this.show(world, b);
  }

  update(world: World, ids: Iterable<number>): void {
    for (const id of ids) {
      const b = world.buildings.get(id);
      const was = this.shown.get(id);
      if (b && was && was.type === b.type) {
        was.matrix = buildingMatrix(world, b);
        if (!this.rising.has(id)) this.batch.move(was.handle, was.matrix);
        this.batch.setTint(was.handle, this.tint(b));
        continue;
      }
      if (was) {
        this.shown.delete(id);
        this.rising.delete(id);
        if (b) this.batch.remove(was.handle);
        else {
          this.folding.push({ handle: was.handle, matrix: was.matrix, t: 0 });
          this.report(was.matrix, was.type, false);
        }
      }
      if (b) {
        this.show(world, b);
        this.rising.set(id, 0);
        this.report(this.shown.get(id)!.matrix, b.type, true);
        this.pose(id, 0);
      }
    }
  }

  animate(dt: number): void {
    for (const [id, t] of this.rising) {
      const next = t + dt / RISE;
      this.pose(id, Math.min(1, next));
      if (next >= 1) this.rising.delete(id);
      else this.rising.set(id, next);
    }
    if (this.folding.length === 0) return;
    this.folding = this.folding.filter((f) => {
      f.t += dt / FOLD;
      if (f.t >= 1) {
        this.batch.remove(f.handle);
        return false;
      }
      this.batch.move(f.handle, squash(f.matrix, 1 - f.t * f.t));
      return true;
    });
  }

  /** Ends all movement at once, for tests and photos. */
  settle(): void {
    this.animate(10);
  }

  handleOf(id: number): number | undefined {
    return this.shown.get(id)?.handle;
  }

  private tint(b: Building): Vector4 {
    const worn = b.abandoned ? 1 : 0;
    return buildingType(b.type).zone ? paintFor(b.seed, worn) : new Vector4(1, 1, 1, 1 - worn);
  }

  private show(world: World, b: Building): void {
    const matrix = buildingMatrix(world, b);
    this.shown.set(b.id, { handle: this.batch.add(buildingType(b.type).model, matrix, this.tint(b)), type: b.type, matrix });
  }

  private pose(id: number, t: number): void {
    const s = this.shown.get(id);
    if (!s) return;
    const up = t >= 1 ? 1 : Math.max(0.01, spring(t));
    this.batch.move(s.handle, t >= 1 ? s.matrix : squash(s.matrix, up));
  }

  private report(matrix: Matrix4, type: string, up: boolean): void {
    const { w, h } = buildingType(type);
    const e = new Matrix4().copy(matrix).multiply(new Matrix4().makeTranslation((w * TILE) / 2, 0, (h * TILE) / 2)).elements;
    this.onBuild(e[12], e[14], Math.max(w, h) * TILE, up);
  }
}

/** Stretches a model upwards from its base. */
function squash(matrix: Matrix4, up: number): Matrix4 {
  return matrix.clone().multiply(new Matrix4().makeScale(1, up, 1));
}
