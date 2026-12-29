/** Stone foundations under buildings that stand on a slope. */
import { BoxGeometry, InstancedMesh, Matrix4, Quaternion, Vector3, type MeshStandardMaterial, type Scene } from 'three';
import { plainMaterial } from '../assets/material.ts';
import { PALETTE } from '../config/palette.ts';
import { LEVEL, TILE } from '../config/scale.ts';
import type { World } from '../sim/world.ts';
import { lotLevel } from './buildings.ts';

export class Foundations {
  private mesh: InstancedMesh<BoxGeometry, MeshStandardMaterial>;
  private readonly scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
    this.mesh = this.make(64);
  }

  private make(capacity: number): InstancedMesh<BoxGeometry, MeshStandardMaterial> {
    const mesh = new InstancedMesh(new BoxGeometry(1, 1, 1).translate(0, -0.5, 0), plainMaterial(PALETTE.foundation), capacity);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.name = 'foundations';
    mesh.count = 0;
    this.scene.add(mesh);
    return mesh;
  }

  rebuild(world: World): void {
    const boxes: Matrix4[] = [];
    for (const b of world.buildings.values()) {
      let flat = true;
      for (let y = b.y; y < b.y + b.h && flat; y++) for (let x = b.x; x < b.x + b.w && flat; x++) flat = world.isFlat(x, y);
      const top = lotLevel(world, b);
      if (flat && world.cornerLevel(b.x, b.y) === top) continue;
      boxes.push(
        new Matrix4().compose(
          new Vector3((b.x + b.w / 2) * TILE, top * LEVEL, (b.y + b.h / 2) * TILE),
          new Quaternion(),
          new Vector3(b.w * TILE - 0.3, LEVEL + 0.4, b.h * TILE - 0.3),
        ),
      );
    }
    if (boxes.length > this.mesh.instanceMatrix.count) {
      this.mesh.removeFromParent();
      this.mesh.dispose();
      this.mesh = this.make(boxes.length * 2);
    }
    boxes.forEach((m, k) => this.mesh.setMatrixAt(k, m));
    this.mesh.count = boxes.length;
    this.mesh.visible = boxes.length > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
