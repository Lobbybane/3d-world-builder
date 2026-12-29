/** Small signs floating over buildings that need something: power, water, a road, or the fire crew. */
import { CanvasTexture, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, type Scene } from 'three';
import type { ModelLibrary } from '../assets/library.ts';
import { BADGE } from '../config/palette.ts';
import { buildingType } from '../config/buildings.ts';
import { LEVEL, TILE } from '../config/scale.ts';
import type { Building, World } from '../sim/world.ts';
import { lotLevel } from './buildings.ts';

const KINDS = ['fire', 'road', 'power', 'water', 'empty'] as const;
type Kind = (typeof KINDS)[number];
const MOST = 400;

/** The most pressing thing a building needs. */
function need(world: World, b: Building): Kind | null {
  const t = buildingType(b.type);
  if (b.burning) return 'fire';
  const people = t.zone !== undefined || t.service !== undefined || t.group === 'transport';
  if (people && b.door < 0) return 'road';
  if (world.settings.utilities && !t.power && !t.water && t.group !== 'parks') {
    const i = world.index(b.x, b.y);
    if (world.power[i] < 2) return 'power';
    if (world.water[i] < 2) return 'water';
  }
  return b.abandoned ? 'empty' : null;
}

export class Badges {
  private readonly mesh: InstancedMesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly kinds = new InstancedBufferAttribute(new Float32Array(MOST), 1);
  private readonly library: ModelLibrary;
  private clock = 0;

  constructor(scene: Scene, library: ModelLibrary) {
    this.library = library;
    const geometry = new PlaneGeometry(1, 1);
    geometry.setAttribute('kind', this.kinds);
    const material = new MeshBasicMaterial({ map: drawSigns(), transparent: true, depthWrite: false, toneMapped: false });
    material.onBeforeCompile = (shader) => {
      shader.uniforms['uKinds'] = { value: KINDS.length };
      // Always faces the camera, and keeps a readable size when far away.
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float kind;\nuniform float uKinds;')
        .replace('#include <uv_vertex>', 'vMapUv = vec2((uv.x + kind) / uKinds, uv.y);')
        .replace(
          '#include <project_vertex>',
          `vec4 mvPosition = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.0);
           float grow = clamp(-mvPosition.z / 260.0, 0.7, 2.1);
           mvPosition.xy += position.xy * 6.5 * grow + vec2(0.0, 3.2 * grow);
           gl_Position = projectionMatrix * mvPosition;`,
        );
    };
    this.mesh = new InstancedMesh(geometry, material, MOST);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
    this.mesh.count = 0;
    this.mesh.name = 'badges';
    scene.add(this.mesh);
  }

  set visible(v: boolean) {
    this.mesh.visible = v;
  }

  refresh(): void {
    this.clock = 0;
  }

  update(world: World, dt: number): void {
    this.clock -= dt;
    if (this.clock > 0) return;
    this.clock = 0.5;
    let n = 0;
    for (const b of world.buildings.values()) {
      const kind = need(world, b);
      if (!kind || n >= MOST) continue;
      const tall = this.library.bounds(buildingType(b.type).model).max.y;
      this.mesh.setMatrixAt(n, new Matrix4().makeTranslation((b.x + b.w / 2) * TILE, lotLevel(world, b) * LEVEL + tall + 1, (b.y + b.h / 2) * TILE));
      this.kinds.setX(n, KINDS.indexOf(kind));
      n++;
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.kinds.needsUpdate = true;
  }
}

/** Round signs with a simple picture, side by side in one texture. */
function drawSigns(): CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size * KINDS.length;
  canvas.height = size;
  const c = canvas.getContext('2d')!;
  const shapes: Record<Kind, string> = {
    power: 'M70 22 L38 70 H60 L54 106 L90 54 H66 Z',
    water: 'M64 24 C64 24 36 58 36 78 A28 28 0 0 0 92 78 C92 58 64 24 64 24 Z',
    road: 'M52 26 H60 V44 H68 V26 H76 L92 102 H70 V82 H58 V102 H36 Z M60 54 V70 H68 V54 Z',
    fire: 'M66 20 C70 40 92 50 90 78 A26 26 0 0 1 38 78 C38 64 46 58 50 46 C56 52 58 56 58 62 C66 52 68 38 66 20 Z',
    empty: 'M34 62 L64 34 L94 62 H86 V98 H42 V62 Z M56 72 V98 H72 V72 Z',
  };
  KINDS.forEach((kind, k) => {
    c.save();
    c.translate(k * size, 0);
    c.beginPath();
    c.arc(64, 64, 58, 0, Math.PI * 2);
    c.fillStyle = BADGE[kind];
    c.fill();
    c.lineWidth = 8;
    c.strokeStyle = BADGE.sign;
    c.stroke();
    c.translate(12.8, 12.8);
    c.scale(0.8, 0.8);
    c.fillStyle = BADGE.sign;
    c.fill(new Path2D(shapes[kind]), 'evenodd');
    c.restore();
  });
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
