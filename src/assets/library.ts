/** Loads the vendored models: light far copies up front, detailed ones when something needs them. */
import { fetchPacked } from './packed.ts';
import { Box3, BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { ROTORS } from '../config/motion.ts';
import type { ModelDetails } from './details.ts';
import { ROOT } from './root.ts';
import { bakeScene, type BakedMesh } from './bake.ts';

export interface ModelEntry {
  file: string;
  lod?: string;
  bounds: [[number, number, number], [number, number, number]];
  triangles: number;
  lodTriangles?: number;
  footprint: [number, number];
  wheels?: { node: string; centre: [number, number, number]; radius: number; steers: boolean }[];
}

/** 0 is the full model, 1 the source's lighter copy, 2 our far copy. */
export type Detail = 0 | 1 | 2;

export interface ModelGeometry {
  solid: BufferGeometry | null;
  clear: BufferGeometry | null;
  nodes: Map<string, { geometry: BufferGeometry; origin: Vector3 }>;
  triangles: number;
}

function toGeometry(mesh: BakedMesh): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(mesh.position, 3));
  g.setAttribute('normal', new BufferAttribute(mesh.normal, 4, true));
  g.setAttribute('color', new BufferAttribute(mesh.color, 4, true));
  g.setAttribute('surface', new BufferAttribute(mesh.surface, 4));
  g.setIndex(new BufferAttribute(mesh.index, 1));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/** Marks the blades of windmills and turbines, so that the material can turn them. */
function markRotors(id: string, mesh: BakedMesh | null): void {
  ROTORS.forEach((r, k) => {
    if (!mesh || r.model !== id) return;
    const { position, surface } = mesh;
    const [along, across] = r.axis === 'x' ? [0, 2] : [2, 0];
    for (let i = 0; i * 3 < position.length; i++) {
      const depth = position[i * 3 + along];
      if (depth < r.from || depth > r.to) continue;
      if (Math.hypot(position[i * 3 + across] - r.hub[across], position[i * 3 + 1] - r.hub[1]) < r.radius) surface[i * 4 + 3] = 16 + k;
    }
  });
}

export class ModelLibrary {
  readonly base: string;
  entries: Record<string, ModelEntry> = {};
  /** What moves or smokes on each model. */
  details: Record<string, ModelDetails> = {};
  private farTable: Record<string, [number, number]> = {};
  private farData = new DataView(new ArrayBuffer(0));
  private readonly far = new Map<string, ModelGeometry>();
  private readonly loaded = new Map<string, ModelGeometry>();
  private readonly loading = new Map<string, Promise<ModelGeometry | null>>();
  private readonly loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  /** Files that failed, so a missing model is reported once and never retried in a loop. */
  readonly failed = new Set<string>();

  constructor(base = `${ROOT}models/`) {
    this.base = base;
  }

  async open(): Promise<void> {
    const [manifest, table, data, details] = await Promise.all([
      fetch(`${this.base}manifest.json`).then((r) => r.json() as Promise<{ models: Record<string, ModelEntry> }>),
      fetch(`${this.base}far.json`).then((r) => r.json() as Promise<Record<string, [number, number]>>),
      fetchPacked(`${this.base}far.bin`),
      fetch(`${this.base}details.json`).then((r) => r.json() as Promise<Record<string, ModelDetails>>),
    ]);
    this.entries = manifest.models;
    this.details = details;
    this.farTable = table;
    this.farData = data;
  }

  has(id: string): boolean {
    return id in this.entries;
  }

  entry(id: string): ModelEntry {
    const entry = this.entries[id];
    if (!entry) throw new Error(`Unknown model: ${id}`);
    return entry;
  }

  /** The far copy: always ready. */
  getFar(id: string): ModelGeometry {
    const known = this.far.get(id);
    if (known) return known;
    const [offset, count] = this.farTable[id] ?? [0, 0];
    const d = this.farData;
    const mesh: BakedMesh = {
      position: new Float32Array(count * 3),
      normal: new Int8Array(count * 4),
      color: new Uint8Array(count * 4),
      surface: new Uint8Array(count * 4),
      index: Uint32Array.from({ length: count }, (_, i) => i),
    };
    for (let i = 0; i < count; i++) {
      const at = offset + i * 16;
      for (let k = 0; k < 3; k++) {
        mesh.position[i * 3 + k] = d.getInt16(at + k * 2, true) / 100;
        mesh.normal[i * 4 + k] = d.getInt8(at + 6 + k);
        mesh.color[i * 4 + k] = d.getUint8(at + 9 + k);
      }
      mesh.color[i * 4 + 3] = 255;
      for (let k = 0; k < 4; k++) mesh.surface[i * 4 + k] = d.getUint8(at + 12 + k);
    }
    markRotors(id, mesh);
    const model: ModelGeometry = {
      solid: count > 0 ? toGeometry(mesh) : null,
      clear: null,
      nodes: new Map(),
      triangles: count / 3,
    };
    this.far.set(id, model);
    return model;
  }

  /** The requested copy if it is ready; otherwise starts loading it and returns null. */
  peek(id: string, detail: Detail): ModelGeometry | null {
    if (detail === 2) return this.getFar(id);
    const file = this.fileFor(id, detail);
    const ready = this.loaded.get(file);
    if (ready) return ready;
    if (!this.failed.has(file)) void this.load(id, detail);
    return null;
  }

  fileFor(id: string, detail: Detail): string {
    const entry = this.entry(id);
    return detail === 1 ? (entry.lod ?? entry.file) : entry.file;
  }

  load(id: string, detail: Detail): Promise<ModelGeometry | null> {
    if (detail === 2) return Promise.resolve(this.getFar(id));
    const file = this.fileFor(id, detail);
    const ready = this.loaded.get(file);
    if (ready) return Promise.resolve(ready);
    let promise = this.loading.get(file);
    if (!promise) {
      promise = this.fetchModel(id, file).catch((error: unknown) => {
        this.failed.add(file);
        console.warn(`Could not load ${file}`, error);
        return null;
      });
      this.loading.set(file, promise);
    }
    return promise;
  }

  /** How many files are still on their way. */
  get pending(): number {
    let n = 0;
    for (const file of this.loading.keys()) if (!this.loaded.has(file) && !this.failed.has(file)) n++;
    return n;
  }

  private async fetchModel(id: string, file: string): Promise<ModelGeometry> {
    const gltf = await this.loader.loadAsync(this.base + file);
    const baked = bakeScene(gltf.scene);
    markRotors(id, baked.solid);
    const nodes: ModelGeometry['nodes'] = new Map();
    let triangles = 0;
    for (const [name, { mesh, origin }] of baked.nodes) {
      nodes.set(name, { geometry: toGeometry(mesh), origin });
      triangles += mesh.index.length / 3;
    }
    triangles += ((baked.solid?.index.length ?? 0) + (baked.clear?.index.length ?? 0)) / 3;
    const model: ModelGeometry = {
      solid: baked.solid ? toGeometry(baked.solid) : null,
      clear: baked.clear ? toGeometry(baked.clear) : null,
      nodes,
      triangles,
    };
    this.loaded.set(file, model);
    return model;
  }

  /** Size of a model in metres. */
  bounds(id: string): Box3 {
    const [min, max] = this.entry(id).bounds;
    return new Box3(new Vector3(...min), new Vector3(...max));
  }
}
