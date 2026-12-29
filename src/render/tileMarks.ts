/** Flat coloured tiles that hug the ground: the hover frame, drag previews and overlays. */
import { BufferAttribute, BufferGeometry, Color, Mesh, MeshBasicMaterial, type Object3D } from 'three';
import { LEVEL, TILE, WATER_SURFACE } from '../config/scale.ts';
import type { World } from '../sim/world.ts';
import { diagonalFromNorthWest } from './ground.ts';

export interface Mark {
  x: number;
  y: number;
  color: Color;
  /** Opacity of the fill, and of a border drawn inside the tile. */
  fill: number;
  border?: number;
}

export interface MarksOptions {
  /** Lift above the ground in metres. */
  lift?: number;
  /** Draw over buildings instead of behind them. */
  onTop?: boolean;
  /** Gap left round each tile, in metres. */
  inset?: number;
  order?: number;
}

export class TileMarks {
  private readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly lift: number;
  private readonly inset: number;

  constructor(parent: Object3D, options: MarksOptions = {}) {
    this.lift = options.lift ?? 0.3;
    this.inset = options.inset ?? 0;
    const material = new MeshBasicMaterial({
      vertexColors: true, transparent: true, depthWrite: false, depthTest: !options.onTop, toneMapped: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    });
    this.mesh = new Mesh(new BufferGeometry(), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = options.order ?? 5;
    this.mesh.visible = false;
    parent.add(this.mesh);
  }

  /** Fades the marks, and dims them after dark. */
  dim(opacity: number, light: number): void {
    this.mesh.material.opacity = opacity;
    this.mesh.material.color.setScalar(light);
  }

  set(world: World, marks: readonly Mark[]): void {
    this.mesh.visible = marks.length > 0;
    if (marks.length === 0) return;
    const position: number[] = [];
    const color: number[] = [];
    const quad = (m: Mark, u0: number, v0: number, u1: number, v1: number, alpha: number): void => {
      const [nw, ne, se, sw] = world.tileCorners(m.x, m.y);
      const at = (u: number, v: number): [number, number, number] => {
        const level = diagonalFromNorthWest(nw, ne, se, sw)
          ? u > v ? nw + (ne - nw) * u + (se - ne) * v : nw + (se - sw) * u + (sw - nw) * v
          : u + v < 1 ? nw + (ne - nw) * u + (sw - nw) * v : se + (sw - se) * (1 - u) + (ne - se) * (1 - v);
        return [(m.x + u) * TILE, Math.max(level * LEVEL, WATER_SURFACE) + this.lift, (m.y + v) * TILE];
      };
      const a = at(u0, v0);
      const b = at(u1, v0);
      const c = at(u1, v1);
      const d = at(u0, v1);
      const points = diagonalFromNorthWest(nw, ne, se, sw) ? [a, d, c, a, c, b] : [a, d, b, b, d, c];
      for (const p of points) {
        position.push(...p);
        color.push(m.color.r, m.color.g, m.color.b, alpha);
      }
    };
    const g = this.inset / TILE;
    for (const m of marks) {
      if (m.fill > 0) quad(m, g, g, 1 - g, 1 - g, m.fill);
      if (m.border) {
        const w = 0.045;
        quad(m, g, g, 1 - g, g + w, m.border);
        quad(m, g, 1 - g - w, 1 - g, 1 - g, m.border);
        quad(m, g, g + w, g + w, 1 - g - w, m.border);
        quad(m, 1 - g - w, g + w, 1 - g, 1 - g - w, m.border);
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(color), 4));
    this.mesh.geometry.dispose();
    this.mesh.geometry = geometry;
  }

  clear(): void {
    this.mesh.visible = false;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.removeFromParent();
  }
}
