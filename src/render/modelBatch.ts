/**
 * Draws any number of different models together. Every instance picks one of three detail levels
 * from its size on screen, and the whole batch stays under a triangle budget by loosening those
 * limits when the view gets crowded.
 */
import { BatchedMesh, BufferGeometry, Color, Matrix4, Sphere, Vector3, Vector4, type Object3D } from 'three';
import { createCityMaterial } from '../assets/material.ts';
import { refined } from '../assets/refine.ts';
import type { Detail, ModelLibrary } from '../assets/library.ts';

interface Item {
  model: string;
  matrix: Matrix4;
  centre: Vector3;
  /** Middle of the model in its own space. */
  middle: Vector3;
  radius: number;
  /** Instance in the solid mesh, and in the see-through mesh when the model has such parts. */
  solid: number;
  clear: number;
  detail: Detail | -1;
  tint: Vector4;
  visible: boolean;
}

export interface BatchOptions {
  name: string;
  /** Smallest on-screen size, in pixels, at which each closer level is used. */
  full: number;
  mid: number;
  /** Most triangles to aim for in view. */
  budget: number;
  castShadow?: boolean;
  /** See CityMaterialOptions. */
  warp?: boolean;
  ghost?: boolean;
}

const START_VERTICES = 60_000;

/** A growing BatchedMesh that remembers which model geometries it holds. */
class Pool {
  readonly mesh: BatchedMesh;
  private readonly ids = new Map<BufferGeometry, number>();
  private vertices = START_VERTICES;
  private indices = START_VERTICES * 2;
  private usedVertices = 0;
  private usedIndices = 0;
  private capacity = 256;
  private count = 0;
  private wanted = true;

  constructor(name: string, clear: boolean, castShadow: boolean, look: Pick<BatchOptions, 'warp' | 'ghost'>) {
    this.mesh = new BatchedMesh(this.capacity, this.vertices, this.indices, createCityMaterial({ clear, ...look }));
    this.mesh.name = name;
    this.mesh.castShadow = castShadow && !clear;
    this.mesh.receiveShadow = !look.ghost;
    this.mesh.sortObjects = clear;
    this.mesh.frustumCulled = false;
    if (clear) this.mesh.renderOrder = 3;
    if (look.ghost) this.mesh.renderOrder = 7;
    this.mesh.visible = false;
  }

  /** Shows or hides everything. An empty batch is never drawn. */
  set visible(v: boolean) {
    this.wanted = v;
    this.mesh.visible = v && this.count > 0;
  }

  geometryId(geometry: BufferGeometry): number {
    const known = this.ids.get(geometry);
    if (known !== undefined) return known;
    const v = geometry.getAttribute('position').count;
    const i = geometry.index?.count ?? 0;
    if (this.usedVertices + v > this.vertices || this.usedIndices + i > this.indices) {
      while (this.usedVertices + v > this.vertices) this.vertices = Math.ceil(this.vertices * 1.7);
      while (this.usedIndices + i > this.indices) this.indices = Math.ceil(this.indices * 1.7);
      this.mesh.setGeometrySize(this.vertices, this.indices);
    }
    const id = this.mesh.addGeometry(geometry);
    this.usedVertices += v;
    this.usedIndices += i;
    this.ids.set(geometry, id);
    return id;
  }

  add(geometry: BufferGeometry, matrix: Matrix4, tint: Vector4): number {
    const g = this.geometryId(geometry);
    if (this.count >= this.capacity) {
      this.capacity *= 2;
      this.mesh.setInstanceCount(this.capacity);
    }
    this.count++;
    this.mesh.visible = this.wanted;
    const id = this.mesh.addInstance(g);
    this.mesh.setMatrixAt(id, matrix);
    this.mesh.setColorAt(id, tint as unknown as Color);
    return id;
  }

  remove(id: number): void {
    this.mesh.deleteInstance(id);
    this.count--;
    if (this.count === 0) this.mesh.visible = false;
  }
}

export class ModelBatch {
  readonly options: BatchOptions;
  private readonly library: ModelLibrary;
  private readonly solid: Pool;
  private readonly clear: Pool;
  private readonly items: (Item | null)[] = [];
  private readonly free: number[] = [];
  /** Above 1 when the budget is tight: every instance must be that much bigger to get detail. */
  private strain = 1;
  /** Triangles chosen for instances near the view at the last update. */
  triangles = 0;

  constructor(parent: Object3D, library: ModelLibrary, options: BatchOptions) {
    this.library = library;
    this.options = options;
    this.solid = new Pool(options.name, false, options.castShadow ?? true, options);
    this.clear = new Pool(`${options.name}-clear`, true, false, options);
    parent.add(this.solid.mesh, this.clear.mesh);
  }

  get count(): number {
    return this.items.length - this.free.length;
  }

  set visible(v: boolean) {
    this.solid.visible = v;
    this.clear.visible = v;
  }

  add(model: string, matrix: Matrix4, tint?: Vector4): number {
    const sphere = this.library.bounds(model).getBoundingSphere(new Sphere());
    const item: Item = {
      model,
      matrix: matrix.clone(),
      centre: sphere.center.clone().applyMatrix4(matrix),
      middle: sphere.center.clone(),
      radius: sphere.radius,
      solid: -1,
      clear: -1,
      detail: -1,
      tint: tint?.clone() ?? new Vector4(1, 1, 1, 1),
      visible: true,
    };
    const handle = this.free.pop() ?? this.items.length;
    this.items[handle] = item;
    this.show(item, 2);
    return handle;
  }

  move(handle: number, matrix: Matrix4): void {
    const item = this.items[handle];
    if (!item) return;
    item.matrix.copy(matrix);
    item.centre.copy(item.middle).applyMatrix4(matrix);
    if (item.solid >= 0) this.solid.mesh.setMatrixAt(item.solid, matrix);
    if (item.clear >= 0) this.clear.mesh.setMatrixAt(item.clear, matrix);
  }

  centreOf(handle: number, out: Vector3): Vector3 {
    return out.copy(this.items[handle]?.centre ?? out);
  }

  setTint(handle: number, tint: Vector4): void {
    const item = this.items[handle];
    if (!item || item.tint.equals(tint)) return;
    item.tint.copy(tint);
    if (item.solid >= 0) this.solid.mesh.setColorAt(item.solid, tint as unknown as Color);
    if (item.clear >= 0) this.clear.mesh.setColorAt(item.clear, tint as unknown as Color);
  }

  setVisible(handle: number, visible: boolean): void {
    const item = this.items[handle];
    if (!item || item.visible === visible) return;
    item.visible = visible;
    if (item.solid >= 0) this.solid.mesh.setVisibleAt(item.solid, visible);
    if (item.clear >= 0) this.clear.mesh.setVisibleAt(item.clear, visible);
  }

  remove(handle: number): void {
    const item = this.items[handle];
    if (!item) return;
    if (item.solid >= 0) this.solid.remove(item.solid);
    if (item.clear >= 0) this.clear.remove(item.clear);
    this.items[handle] = null;
    this.free.push(handle);
  }

  removeAll(): void {
    for (let i = 0; i < this.items.length; i++) if (this.items[i]) this.remove(i);
    this.items.length = 0;
    this.free.length = 0;
  }

  private show(item: Item, detail: Detail): boolean {
    const found = this.library.peek(item.model, detail);
    if (!found) return false;
    const bent = (this.options.warp || this.options.ghost) && item.tint.x !== 0;
    const model = bent && found.solid ? { ...found, solid: refined(found.solid) } : found;
    if (model.solid) {
      if (item.solid < 0) {
        item.solid = this.solid.add(model.solid, item.matrix, item.tint);
        if (!item.visible) this.solid.mesh.setVisibleAt(item.solid, false);
      } else this.solid.mesh.setGeometryIdAt(item.solid, this.solid.geometryId(model.solid));
    } else if (item.solid >= 0) {
      this.solid.remove(item.solid);
      item.solid = -1;
    }
    if (model.clear) {
      if (item.clear < 0) {
        item.clear = this.clear.add(model.clear, item.matrix, item.tint);
        if (!item.visible) this.clear.mesh.setVisibleAt(item.clear, false);
      } else this.clear.mesh.setGeometryIdAt(item.clear, this.clear.geometryId(model.clear));
    } else if (item.clear >= 0) {
      this.clear.remove(item.clear);
      item.clear = -1;
    }
    item.detail = detail;
    return true;
  }

  /**
   * Chooses detail levels. `pixelsAtOne` is how many pixels one metre covers one metre away;
   * `inView` says whether a sphere is on screen or close to it. `pressure` is above 1 when the whole picture is too
   * heavy, whatever this batch's own budget says.
   */
  updateDetail(camera: Vector3, pixelsAtOne: number, inView: (centre: Vector3, radius: number) => boolean, pressure = 1): void {
    const { full, mid, budget } = this.options;
    const strain = this.strain;
    const limit = strain * pressure;
    let triangles = 0;
    for (const item of this.items) {
      if (!item || !item.visible) continue;
      let want: Detail = 2;
      const seen = inView(item.centre, item.radius);
      if (seen) {
        const pixels = (item.radius * 2 * pixelsAtOne) / Math.max(1, item.centre.distanceTo(camera));
        // A little stickiness stops models flicking between levels at the border.
        const hold = 0.88;
        if (pixels > full * limit * (item.detail === 0 ? hold : 1)) want = 0;
        else if (pixels > mid * limit * (item.detail >= 0 && item.detail < 2 ? hold : 1)) want = 1;
      }
      if (item.detail !== want && !this.show(item, want) && want === 0) this.show(item, 1);
      if (seen) triangles += this.library.peek(item.model, item.detail as Detail)?.triangles ?? 0;
    }
    this.triangles = triangles;
    if (triangles > budget) this.strain = Math.min(6, strain * 1.12);
    else if (triangles < budget * 0.75 && strain > 1) this.strain = Math.max(1, strain / 1.06);
  }
}
