/**
 * Turns a loaded GLB into plain vertex arrays: every part merged, with its colour and surface
 * baked into the vertices, so any number of different models can share one material and one batch.
 * No DOM and no WebGL here: the offline far-copy script uses the same code.
 */
import { Matrix3, Vector3, type BufferAttribute, type InterleavedBufferAttribute, type Mesh, type MeshStandardMaterial, type Object3D } from 'three';
import { Surface, surfaceOf } from './surface.ts';

/** Vertex data for one draw. `color` holds square roots, for finer dark tones in 8 bits. */
export interface BakedMesh {
  position: Float32Array;
  /** Signed bytes, 4 per vertex. */
  normal: Int8Array;
  /** Bytes, 4 per vertex: square root of linear r, g, b, then opacity. */
  color: Uint8Array;
  /** Bytes, 4 per vertex: roughness, metalness, glow, surface class. */
  surface: Uint8Array;
  index: Uint32Array;
}

export interface BakedModel {
  solid: BakedMesh | null;
  clear: BakedMesh | null;
  /** Named moving parts (wheels, train cars) kept apart, each about its own origin. */
  nodes: Map<string, { mesh: BakedMesh; origin: Vector3 }>;
}

class Builder {
  positions: number[] = [];
  normals: number[] = [];
  colors: number[] = [];
  surfaces: number[] = [];
  indices: number[] = [];

  finish(): BakedMesh | null {
    if (this.indices.length === 0) return null;
    return {
      position: new Float32Array(this.positions),
      normal: new Int8Array(this.normals),
      color: new Uint8Array(this.colors),
      surface: new Uint8Array(this.surfaces),
      index: new Uint32Array(this.indices),
    };
  }
}

const byte = (v: number): number => Math.round(Math.min(1, Math.max(0, v)) * 255);

type Attr = BufferAttribute | InterleavedBufferAttribute;

function append(mesh: Mesh, into: Builder, origin: Vector3): void {
  const material = mesh.material as MeshStandardMaterial;
  const surface = surfaceOf(material.name);
  const { r, g, b } = material.color;
  const glow = material.emissive ? Math.max(material.emissive.r, material.emissive.g, material.emissive.b) : 0;
  const attrs = mesh.geometry.attributes as Record<string, Attr | undefined>;
  const pos = attrs['position'];
  const nor = attrs['normal'];
  if (!pos || !nor) return;
  const normalMatrix = new Matrix3().getNormalMatrix(mesh.matrixWorld);
  const mirrored = mesh.matrixWorld.determinant() < 0;
  const start = into.positions.length / 3;
  const v = new Vector3();
  const roughness = byte(material.roughness);
  const metalness = byte(material.metalness);
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos as BufferAttribute, i).applyMatrix4(mesh.matrixWorld).sub(origin);
    into.positions.push(v.x, v.y, v.z);
    v.fromBufferAttribute(nor as BufferAttribute, i).applyMatrix3(normalMatrix).normalize();
    into.normals.push(Math.round(v.x * 127), Math.round(v.y * 127), Math.round(v.z * 127), 0);
    into.colors.push(byte(Math.sqrt(r)), byte(Math.sqrt(g)), byte(Math.sqrt(b)), byte(material.opacity));
    into.surfaces.push(roughness, metalness, byte(surface === Surface.Glow ? Math.max(glow, 0.6) : glow), surface);
  }
  const index = mesh.geometry.index;
  const count = index ? index.count : pos.count;
  for (let i = 0; i + 2 < count; i += 3) {
    const a = start + (index ? index.getX(i) : i);
    const c = start + (index ? index.getX(i + 1) : i + 1);
    const d = start + (index ? index.getX(i + 2) : i + 2);
    if (mirrored) into.indices.push(a, d, c);
    else into.indices.push(a, c, d);
  }
}

/** Bakes a scene. Nodes whose names are in `apart` become separate moving parts. */
export function bakeScene(root: Object3D, apart: ReadonlySet<string> = new Set()): BakedModel {
  root.updateMatrixWorld(true);
  const solid = new Builder();
  const clear = new Builder();
  const nodes = new Map<string, { builder: Builder; origin: Vector3 }>();
  const zero = new Vector3();
  const visit = (object: Object3D, node: { builder: Builder; origin: Vector3 } | null): void => {
    let current = node;
    if (apart.has(object.name)) {
      current = { builder: new Builder(), origin: new Vector3().setFromMatrixPosition(object.matrixWorld) };
      nodes.set(object.name, current);
    }
    const mesh = object as Mesh;
    if (mesh.isMesh) {
      const material = mesh.material as MeshStandardMaterial;
      const see = material.transparent || material.opacity < 0.99;
      if (current) append(mesh, current.builder, current.origin);
      else append(mesh, see ? clear : solid, zero);
    }
    for (const child of object.children) visit(child, current);
  };
  visit(root, null);
  const out: BakedModel['nodes'] = new Map();
  for (const [name, { builder, origin }] of nodes) {
    const mesh = builder.finish();
    if (mesh) out.set(name, { mesh, origin });
  }
  return { solid: solid.finish(), clear: clear.finish(), nodes: out };
}
