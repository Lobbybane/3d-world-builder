/**
 * A few chunky clouds sailing round the diorama. They swell over its edges and shrink to nothing
 * over the middle, so they never hide the city.
 */
import { BufferGeometry, IcosahedronGeometry, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3, type Object3D } from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { PALETTE } from '../config/palette.ts';
import { TILE } from '../config/scale.ts';
import { hash01 } from '../sim/rng.ts';

const COUNT = 16;

/** Puffs of different sizes run together, flat underneath. */
function cloudGeometry(kind: number): BufferGeometry {
  const puffs: BufferGeometry[] = [];
  const n = 5 + kind;
  for (let k = 0; k < n; k++) {
    const along = (k / (n - 1) - 0.5) * 2;
    const size = (1 - along * along * 0.62) * (0.8 + hash01(kind, k, 71) * 0.35);
    const g = new IcosahedronGeometry(size * 13, 3);
    g.translate(along * 26, size * 7, (hash01(kind, k, 72) - 0.5) * 15);
    puffs.push(g);
  }
  for (const g of puffs) g.deleteAttribute('uv');
  const merged = mergeVertices(mergeGeometries(puffs));
  const p = merged.getAttribute('position');
  for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setY(i, p.getY(i) * 0.22);
  return merged;
}

export class Clouds {
  private readonly meshes: InstancedMesh[] = [];
  private readonly material = new MeshStandardMaterial({ color: PALETTE.cloud, roughness: 1, envMapIntensity: 1.2, emissive: PALETTE.cloudShade, emissiveIntensity: 0.12 });
  private drift = 0;

  constructor(parent: Object3D) {
    for (let kind = 0; kind < 3; kind++) {
      const mesh = new InstancedMesh(cloudGeometry(kind), this.material, Math.ceil(COUNT / 3));
      mesh.name = 'clouds';
      mesh.frustumCulled = false;
      parent.add(mesh);
      this.meshes.push(mesh);
    }
  }

  set visible(v: boolean) {
    for (const m of this.meshes) m.visible = v;
  }

  update(dt: number, width: number, height: number, cover: number, wind: number, night: number, camera: Vector3): void {
    this.drift += dt * wind * 5;
    this.material.emissiveIntensity = 0.14 * (1 - night);
    const w = width * TILE;
    const h = height * TILE;
    const span = Math.max(w, h);
    const turn = new Quaternion();
    const at = new Vector3();
    const matrix = new Matrix4();
    const lane = span * 1.7;
    for (let k = 0; k < COUNT; k++) {
      const speed = 0.8 + hash01(k, 1, 73) * 0.5;
      const x = ((((hash01(k, 2, 73) + 1) * lane + this.drift * speed) % lane) + lane) % lane;
      at.set(w / 2 - lane / 2 + x, 118 + hash01(k, 3, 73) * 62 + span * 0.05, h / 2 + (((k + 0.5) / COUNT) * 2 - 1) * span * 0.82);
      const out = Math.max(Math.abs(at.x - w / 2) / w, Math.abs(at.z - h / 2) / h) * 2;
      const fade = Math.min(1, Math.max(0, (out - 0.62) / 0.3)) * Math.min(1, Math.max(0, (1 - Math.abs((x / lane) * 2 - 1)) * 7));
      // Out this much of the time, and never right in front of the camera.
      const shown = Math.min(1, Math.max(0, (cover * 1.15 - ((k * 7) % COUNT) / COUNT) * 6));
      const clear = Math.min(1, Math.max(0, (at.distanceTo(camera) - 170) / 160));
      const size = fade * shown * clear * (0.75 + hash01(k, 4, 73) * 0.65) * (0.7 + span / 2600);
      turn.setFromAxisAngle(new Vector3(0, 1, 0), (hash01(k, 5, 73) - 0.5) * 0.9);
      matrix.compose(at, turn, new Vector3(size, size, size));
      this.meshes[k % 3].setMatrixAt(Math.floor(k / 3), matrix);
    }
    for (const m of this.meshes) m.instanceMatrix.needsUpdate = true;
  }
}
