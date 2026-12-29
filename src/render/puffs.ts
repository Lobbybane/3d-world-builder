/**
 * Chimney smoke, fires and building dust. Every puff's whole life is worked out on the graphics
 * card from when it began, so a city full of chimneys costs one draw call and no work per frame.
 */
import {
  Color, IcosahedronGeometry, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshStandardMaterial, Vector3, type Object3D,
} from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ModelLibrary } from '../assets/library.ts';
import { misty, GROUND_GLSL, sceneUniforms } from '../assets/material.ts';
import { buildingType } from '../config/buildings.ts';
import { SMOKE } from '../config/effects.ts';
import { PALETTE } from '../config/palette.ts';
import { TILE } from '../config/scale.ts';
import { hash01 } from '../sim/rng.ts';
import type { World } from '../sim/world.ts';
import { buildingMatrix } from './buildings.ts';

const Kind = { Smoke: 0, Soot: 1, Flame: 2, Dust: 3 } as const;

const VERTEX = /* glsl */ `
attribute vec4 from;
attribute vec4 life;
uniform float uTime;
uniform vec2 uCarry;
varying vec4 vPuff;
varying vec3 vWorld;
`;
/** `from` is place and size; `life` is start, length, climb and kind. */
const BEGIN = /* glsl */ `
#include <begin_vertex>
float kind = life.w;
float age = (uTime - life.x) / life.y;
if (kind < 2.5) age = fract(age);
float alive = step(0.0, age) * step(age, 1.0);
float ease = 1.0 - (1.0 - age) * (1.0 - age);
float size = from.w;
vec3 at = from.xyz;
if (kind < 1.5) {
  float lump = fract(sin(life.x * 91.7) * 437.5);
  size *= mix(0.7, 2.8, ease) * (0.8 + 0.4 * lump) * smoothstep(0.0, 0.05, age) * (1.0 - pow(age, 3.0));
  at.y += life.z * mix(age, ease, 0.5);
  at.xz += uCarry * life.z * age * age * 1.6;
  at.xz += vec2(sin(age * 5.0 + life.x * 9.0), cos(age * 4.0 + life.x * 7.0)) * size * 0.25;
} else if (kind < 2.5) {
  size *= sin(3.1416 * min(1.0, age * 1.15 + 0.12));
  // A drop shape with a point that flickers sideways.
  float tip = clamp(position.y * 0.5 + 0.5, 0.0, 1.0);
  transformed.xz *= 1.0 - 0.95 * tip * tip;
  transformed.y *= 1.5 + 0.35 * sin(uTime * 11.0 + life.x * 20.0);
  transformed.x += tip * tip * 0.35 * sin(uTime * 8.0 + life.x * 30.0);
  at.y += life.z * age;
} else {
  size *= mix(0.4, 1.25, ease) * (1.0 - age * age);
  at.y += life.z * ease * 0.5;
}
transformed = transformed * max(size, 0.0) * alive + at;
vPuff = vec4(kind, age, 0.0, 0.0);
`;

export class Puffs {
  private readonly geometry = new InstancedBufferGeometry();
  private readonly from = new InstancedBufferAttribute(new Float32Array(SMOKE.most * 4), 4);
  private readonly life = new InstancedBufferAttribute(new Float32Array(SMOKE.most * 4), 4);
  private readonly mesh: Mesh;
  private readonly library: ModelLibrary;
  private dust: number[][] = [];
  private wait = 0;
  private used = 0;

  constructor(parent: Object3D, library: ModelLibrary) {
    this.library = library;
    const ball = new IcosahedronGeometry(1, 1);
    ball.deleteAttribute('uv');
    ball.deleteAttribute('normal');
    const smooth = mergeVertices(ball);
    smooth.computeVertexNormals();
    this.geometry.index = smooth.index;
    this.geometry.setAttribute('position', smooth.getAttribute('position'));
    this.geometry.setAttribute('normal', smooth.getAttribute('normal'));
    this.geometry.setAttribute('from', this.from);
    this.geometry.setAttribute('life', this.life);
    this.geometry.instanceCount = 0;
    const material = new MeshStandardMaterial({ roughness: 1 });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, sceneUniforms, {
        uCarry: { value: SMOKE.wind }, uSmoke: { value: new Color(PALETTE.smoke) }, uSoot: { value: new Color(PALETTE.soot) },
        uDust: { value: new Color(PALETTE.dust) }, uFlame: { value: new Color(PALETTE.flame) }, uCore: { value: new Color(PALETTE.flameCore) },
      });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${VERTEX}`)
        .replace('#include <begin_vertex>', BEGIN)
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWorld = transformed;');
      shader.fragmentShader = misty(shader.fragmentShader)
        .replace('#include <common>', `#include <common>\nvarying vec4 vPuff;\nvarying vec3 vWorld;\nuniform vec3 uSmoke;\nuniform vec3 uSoot;\nuniform vec3 uDust;\nuniform vec3 uFlame;\nuniform vec3 uCore;\n${GROUND_GLSL}`)
        .replace('#include <color_fragment>', `
          diffuseColor.rgb = vPuff.x < 0.5 ? uSmoke : vPuff.x < 1.5 ? mix(uSoot, uSmoke, vPuff.y * 0.6) : uDust;`)
        .replace('#include <emissivemap_fragment>', `
          if (vPuff.x > 1.5 && vPuff.x < 2.5) { diffuseColor.rgb = vec3(0.0); totalEmissiveRadiance = mix(uCore, uFlame, smoothstep(0.05, 0.6, vPuff.y)) * 1.15; }`);
    };
    material.customProgramCacheKey = () => 'puffs';
    this.mesh = new Mesh(this.geometry, material);
    this.mesh.name = 'puffs';
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
  }

  get count(): number {
    return this.used;
  }

  /** A ring of dust where something goes up or comes down. */
  burst(x: number, y: number, z: number, size: number): void {
    const now = sceneUniforms.uTime.value;
    const n = Math.min(16, 7 + Math.round(size / 5));
    for (let k = 0; k < n; k++) {
      const a = ((k + Math.random() * 0.7) / n) * Math.PI * 2;
      const out = size * (0.44 + Math.random() * 0.12);
      this.dust.push([x + Math.cos(a) * out, y + 0.4, z + Math.sin(a) * out, 0.6 + Math.random() * 0.8 + size * 0.015, now + Math.random() * 0.12, 0.8 + Math.random() * 0.5, 2.5 + Math.random() * 2, Kind.Dust]);
    }
    if (this.dust.length > 300) this.dust.splice(0, this.dust.length - 300);
    this.wait = 0;
  }

  refresh(): void {
    this.wait = 0;
  }

  update(world: World, dt: number, target: Vector3): void {
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = 1.2;
    const now = sceneUniforms.uTime.value;
    this.dust = this.dust.filter((d) => d[4] + d[5] > now);
    let n = 0;
    const put = (x: number, y: number, z: number, size: number, start: number, length: number, climb: number, kind: number): void => {
      if (n >= SMOKE.most) return;
      this.from.setXYZW(n, x, y, z, size);
      this.life.setXYZW(n++, start, length, climb, kind);
    };
    for (const d of this.dust) put(...(d as [number, number, number, number, number, number, number, number]));

    const smoking: { away: number; x: number; y: number; z: number; wide: number; id: number; big: boolean }[] = [];
    const p = new Vector3();
    for (const b of world.buildings.values()) {
      const type = buildingType(b.type);
      if (b.burning) {
        const matrix = buildingMatrix(world, b);
        const tall = this.library.bounds(type.model).max.y;
        const flames = 12 + type.w * type.h * 8;
        for (let k = 0; k < flames; k++) {
          p.set((0.14 + 0.72 * hash01(b.id, k, 81)) * type.w * TILE, tall * (0.12 + 0.8 * hash01(b.id, k, 82)), (0.14 + 0.72 * hash01(b.id, k, 83)) * type.h * TILE).applyMatrix4(matrix);
          put(p.x, p.y, p.z, 0.7 + hash01(b.id, k, 84) * 1.1, hash01(b.id, k, 85) * 9, 0.7 + hash01(b.id, k, 86) * 0.6, 2.6, Kind.Flame);
        }
        for (let k = 0; k < 14; k++) {
          p.set((0.3 + 0.4 * hash01(b.id, k, 87)) * type.w * TILE, tall * 0.8, (0.3 + 0.4 * hash01(b.id, k, 88)) * type.h * TILE).applyMatrix4(matrix);
          put(p.x, p.y, p.z, 1.5, (k / 14) * 6.5, 6.5, 30, Kind.Soot);
        }
        continue;
      }
      const tops = this.library.details[type.model]?.chimneys;
      if (!tops || b.abandoned || (type.zone && b.people === 0)) continue;
      const matrix = buildingMatrix(world, b);
      tops.forEach(([x, y, z, wide], k) => {
        if (wide > SMOKE.widest) return;
        p.set(x, y, z).applyMatrix4(matrix);
        smoking.push({ away: Math.hypot(p.x - target.x, p.z - target.z), x: p.x, y: p.y, z: p.z, wide, id: b.id * 4 + k, big: !type.zone });
      });
    }
    smoking.sort((a, b) => a.away - b.away);
    for (const s of smoking.slice(0, SMOKE.chimneys))
      for (let k = 0; k < SMOKE.each; k++) {
        const life = SMOKE.life * (0.9 + hash01(s.id, 1, 89) * 0.3);
        put(s.x, s.y, s.z, s.wide * (s.big ? 1.15 : 0.85), (k / SMOKE.each + hash01(s.id, 2, 89)) * life, life, SMOKE.rise * (s.big ? 1.25 : 0.8), Kind.Smoke);
      }
    this.used = n;
    this.geometry.instanceCount = n;
    this.mesh.visible = n > 0;
    this.from.needsUpdate = this.life.needsUpdate = true;
  }
}
