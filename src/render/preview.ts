/** Shows what a tool would do before the player lets go. */
import { Color, Vector4, type Scene } from 'three';
import { PALETTE } from '../config/palette.ts';
import { imagine, type Plan } from '../sim/plan.ts';
import type { World } from '../sim/world.ts';
import type { ModelBatch } from './modelBatch.ts';
import { onLot } from './place.ts';
import { roadPieces, type Piece } from './roads.ts';
import { TileMarks } from './tileMarks.ts';
import { buildingType } from '../config/buildings.ts';
import { LEVEL } from '../config/scale.ts';

const GOOD = new Color(PALETTE.good);
const BAD = new Color(PALETTE.bad);

/** A building to show as a ghost, whether or not it fits. */
export interface GhostBuilding {
  id: string;
  x: number;
  y: number;
  turn: number;
}

export class PreviewView {
  private readonly batch: ModelBatch;
  private readonly marks: TileMarks;
  private handles: number[] = [];

  constructor(scene: Scene, batch: ModelBatch) {
    this.batch = batch;
    this.marks = new TileMarks(scene, { lift: 0.45, onTop: true, order: 8, inset: 0.15 });
  }

  /** `color` replaces green, for zones and bulldozing. */
  show(world: World, plan: Plan, color?: Color, ghost?: GhostBuilding): void {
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
    if (ghost) {
      const { w, h, model } = buildingType(ghost.id);
      const levels = plan.tiles.map((i) => after.cornerLevel(i % world.width, Math.floor(i / world.width)));
      const height = Math.max(0, ...levels) * LEVEL + 0.05;
      this.handles.push(this.batch.add(model, onLot(ghost.x, ghost.y, w, h, ghost.turn, height), new Vector4(0, 0, 0, plan.ok ? 1 : 0)));
    }
    if (!plan.ok) return;
    const pieces: Piece[] = [];
    for (const i of after.changes.tiles) if ((['road', 'bridge', 'rail', 'junction', 'wire', 'wall'] as const).some((layer) => after[layer][i] !== world[layer][i])) pieces.push(...roadPieces(after, i));
    for (const p of pieces) this.handles.push(this.batch.add(p.model, p.matrix, new Vector4(p.twist, 0, 0, 1)));
  }

  clear(): void {
    this.marks.clear();
    for (const h of this.handles) this.batch.remove(h);
    this.handles = [];
  }
}
