/** Shows what a tool would do before the player lets go. */
import { Color, Vector4, type Scene } from 'three';
import { PALETTE } from '../config/palette.ts';
import { imagine, type Plan } from '../sim/plan.ts';
import type { World } from '../sim/world.ts';
import type { ModelBatch } from './modelBatch.ts';
import { roadPieces, type Piece } from './roads.ts';
import { TileMarks } from './tileMarks.ts';

const GOOD = new Color(PALETTE.good);
const BAD = new Color(PALETTE.bad);

export class PreviewView {
  private readonly batch: ModelBatch;
  private readonly marks: TileMarks;
  private handles: number[] = [];

  constructor(scene: Scene, batch: ModelBatch) {
    this.batch = batch;
    this.marks = new TileMarks(scene, { lift: 0.45, onTop: true, order: 8, inset: 0.15 });
  }

  /** `color` replaces green, for zones and bulldozing. */
  show(world: World, plan: Plan, color?: Color): void {
    this.clear();
    const bad = new Set(plan.bad);
    const after = plan.ok ? imagine(world, plan) : world;
    this.marks.set(
      after,
      plan.tiles.map((i) => ({
        x: i % world.width,
        y: Math.floor(i / world.width),
        color: plan.ok && !bad.has(i) ? (color ?? GOOD) : BAD,
        fill: plan.ok && !bad.has(i) ? (color ? 0.42 : 0.2) : bad.has(i) ? 0.55 : 0.28,
        border: 0.75,
      })),
    );
    if (!plan.ok) return;
    const pieces: Piece[] = [];
    for (const i of after.changes.tiles) if (after.road[i] !== world.road[i] || after.bridge[i] !== world.bridge[i]) pieces.push(...roadPieces(after, i));
    this.handles = pieces.map((p) => this.batch.add(p.model, p.matrix, new Vector4(p.twist, 0, 0, 1)));
  }

  clear(): void {
    this.marks.clear();
    for (const h of this.handles) this.batch.remove(h);
    this.handles = [];
  }
}
