/** Plants the sim's tree tiles with the vendored tree models. */
import { Matrix4, Quaternion, Vector3 } from 'three';
import { TILE } from '../config/scale.ts';
import { hash01 } from '../sim/rng.ts';
import { DIRECTIONS, type World } from '../sim/world.ts';
import { groundHeight } from './ground.ts';
import type { ModelBatch } from './modelBatch.ts';

const SPECIES = 'abcdefgh';
export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

const UP = new Vector3(0, 1, 0);
const CENTRE = new Matrix4().makeTranslation(-TILE / 2, 0, -TILE / 2);

export function treeModel(species: number, season: Season): string {
  return `trees/tree${season === 'summer' ? '' : `-${season}`}_l1_1x1_${SPECIES[species - 1]}`;
}

export class TreeView {
  private readonly batch: ModelBatch;
  private world: World;
  private readonly handles = new Map<number, number[]>();
  season: Season = 'summer';

  constructor(batch: ModelBatch, world: World) {
    this.batch = batch;
    this.world = world;
    this.plantAll();
  }

  setWorld(world: World): void {
    this.world = world;
    this.plantAll();
  }

  setSeason(season: Season): void {
    if (season === this.season) return;
    this.season = season;
    this.plantAll();
  }

  plantAll(): void {
    this.batch.removeAll();
    this.handles.clear();
    for (let i = 0; i < this.world.size; i++) if (this.world.trees[i]) this.plant(i);
  }

  update(tiles: Iterable<number>): void {
    for (const i of tiles) {
      for (const h of this.handles.get(i) ?? []) this.batch.remove(h);
      this.handles.delete(i);
      if (this.world.trees[i]) this.plant(i);
    }
  }

  private plant(i: number): void {
    const { world } = this;
    const x = i % world.width;
    const y = Math.floor(i / world.width);
    const species = world.trees[i];
    // Deep in a wood trees crowd together; at the edge they stand apart.
    let around = 0;
    for (const d of DIRECTIONS) if (world.inside(x + d.x, y + d.y) && world.trees[world.index(x + d.x, y + d.y)]) around++;
    const count = around >= 3 ? 3 : around >= 1 ? 2 : 1;
    const first = hash01(x, y, 11) * Math.PI * 2;
    const list: number[] = [];
    for (let k = 0; k < count; k++) {
      const angle = first + (k * Math.PI * 2) / count + (hash01(x, y, 12 + k) - 0.5) * 0.8;
      const out = count === 1 ? hash01(x, y, 15) * 2 : 2.7 + hash01(x, y, 18 + k) * 1.4;
      const px = (x + 0.5) * TILE + Math.cos(angle) * out;
      const pz = (y + 0.5) * TILE + Math.sin(angle) * out;
      const size = (count === 1 ? 0.95 : 0.74) + hash01(x, y, 22 + k) * 0.3;
      const kind = k > 0 && hash01(x, y, 26 + k) < 0.3 ? 1 + ((species + k) % 8) : species;
      const turn = new Quaternion().setFromAxisAngle(UP, hash01(x, y, 30 + k) * Math.PI * 2);
      const matrix = new Matrix4()
        .compose(new Vector3(px, groundHeight(world, px, pz), pz), turn, new Vector3(size, size, size))
        .multiply(CENTRE);
      list.push(this.batch.add(treeModel(kind, this.season), matrix));
    }
    this.handles.set(i, list);
  }
}
