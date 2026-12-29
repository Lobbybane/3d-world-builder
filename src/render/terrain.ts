/** The land: grass and beaches in chunks, the cut sides of the slab, and the water. */
import {
  BufferAttribute, BufferGeometry, Color, DataTexture, DoubleSide, Group, LinearFilter, Mesh, MeshStandardMaterial, PlaneGeometry,
  RedFormat, UnsignedByteType, Vector2, type WebGLProgramParametersWithUniforms,
} from 'three';
import { GROUND_GLSL, lamplit, misty, sceneUniforms, shadeByClouds } from '../assets/material.ts';
import { PALETTE } from '../config/palette.ts';
import { CHUNK, LEVEL, MAX_LEVEL, MIN_LEVEL, TILE, WATER_SURFACE } from '../config/scale.ts';
import { hash01 } from '../sim/rng.ts';
import type { World } from '../sim/world.ts';
import { diagonalFromNorthWest } from './ground.ts';

/**
 * Drawn height of a corner in metres. Under water it varies a little, so shores wander instead of
 * following the tile grid.
 */
export function drawnHeight(world: World, x: number, y: number): number {
  const level = world.cornerLevel(x, y);
  if (level >= 0) return level * LEVEL;
  const lift = level === -1 ? 0.52 * hash01(x, y, 91) : 0.3 * hash01(x, y, 92);
  return (level + lift) * LEVEL;
}

/** Bottom of the slab, where it stands on the table. */
export const SLAB_BASE = MIN_LEVEL * LEVEL - 17;

const color = (hex: string): { value: Color } => ({ value: new Color(hex) });

const LAND_COLOR = /* glsl */ `
vec2 at = vWorld.xz;
float wobble = (dNoise(at / 9.0) - 0.5) * 1.5 + (dNoise(at / 2.6) - 0.5) * 0.5;
float height = vWorld.y + wobble;
vec3 land = grassAt(at);
// High ground is drier and paler, which makes the hills easy to read from above.
land = mix(land, uHigh * (0.94 + 0.12 * dNoise(at / 11.0)), smoothstep(7.0, 27.0, height) * 0.62);
land = mix(uSand * (0.95 + 0.1 * dNoise(at / 3.0)), land, smoothstep(0.55, 1.0, height));
land = mix(uBed, land, smoothstep(-3.4, -0.9, vWorld.y));
land = snowOver(land, vWorld.y > uWaterY ? normalize(vUp).y : 0.0, at);
land *= mix(1.0, 0.84, uWet);
diffuseColor.rgb *= overlaid(land, vWorld.xz);
`;

function landMaterial(): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ roughness: 0.95, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, sceneUniforms, {
      uSand: color(PALETTE.sand),
      uBed: color(PALETTE.bed),
      uHigh: color(PALETTE.highGrass),
      uWaterY: { value: WATER_SURFACE },
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;\nvarying vec3 vUp;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvUp = normal;');
    shader.fragmentShader = shadeByClouds(
      shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vWorld;\nvarying vec3 vUp;\nuniform vec3 uSand;\nuniform vec3 uBed;\nuniform vec3 uHigh;\nuniform float uWaterY;\n${GROUND_GLSL}`)
        .replace('#include <color_fragment>', LAND_COLOR),
    );
    shader.fragmentShader = lamplit(shader.fragmentShader);
  };
  material.customProgramCacheKey = () => 'land';
  return material;
}

const SIDE_COLOR = /* glsl */ `
float along = vWorld.x + vWorld.z;
float depth = vTop - vWorld.y;
float wave = (dNoise(vec2(along / 21.0, 1.0)) - 0.5) * 3.2 + (dNoise(vec2(along / 6.0, 4.0)) - 0.5) * 1.0;
float lip = 0.75 + (dNoise(vec2(along / 2.2, 9.0)) - 0.5) * 0.7;
vec3 side = uRockDark;
float base = uBaseY;
float rockTop = base + 9.0 + wave;
float clayTop = base + 17.5 + wave * 0.8;
if (vWorld.y > rockTop) side = uRock;
if (vWorld.y > clayTop) side = uClay;
if (depth < 4.6 + wave) side = uSoil;
// Pebbles in the clay and soil.
vec2 pebble = vec2(along / 2.7, vWorld.y / 1.9);
float stone = dHash(floor(pebble));
vec2 inCell = fract(pebble) - 0.5;
if (stone > 0.88) side = mix(side, side * 1.28, smoothstep(0.36, 0.3, length(inCell * vec2(1.0, 1.3))));
if (depth < lip) side = vTop < 0.6 ? uSand : grassAt(vWorld.xz) * 0.92;
if (depth < lip * 1.3 && uSnow > 0.0) side = mix(side, uSnowColor, uSnow * step(vWorld.y, 1000.0) * (vTop > uWaterY ? 1.0 : 0.0));
side *= 0.86 + 0.14 * smoothstep(base, base + 14.0, vWorld.y);
diffuseColor.rgb *= side;
`;

function sideMaterial(): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ roughness: 1, side: DoubleSide });
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, sceneUniforms, {
      uSoil: color(PALETTE.soil),
      uClay: color(PALETTE.clay),
      uRock: color(PALETTE.rock),
      uRockDark: color(PALETTE.rockDark),
      uSand: color(PALETTE.sand),
      uBaseY: { value: SLAB_BASE },
      uWaterY: { value: WATER_SURFACE },
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float top;\nvarying float vTop;\nvarying vec3 vWorld;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvTop = top;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vTop;\nvarying vec3 vWorld;\nuniform vec3 uSoil;\nuniform vec3 uClay;\nuniform vec3 uRock;\nuniform vec3 uRockDark;\nuniform vec3 uSand;\nuniform float uBaseY;\nuniform float uWaterY;\n${GROUND_GLSL}`)
      .replace('#include <color_fragment>', SIDE_COLOR);
    shader.fragmentShader = misty(shader.fragmentShader);
  };
  material.customProgramCacheKey = () => 'slab-side';
  return material;
}

const WATER_NORMAL = /* glsl */ `
#include <normal_fragment_begin>
{
  vec2 p = vWorld.xz;
  float t = uTime * 0.55;
  float e = 0.35;
  #define SWELL(q) (dNoise((q) / 7.5 + vec2(t * 0.35, t * 0.22)) * 0.75 + dNoise((q) / 3.1 - vec2(t * 0.5, -t * 0.3)) * 0.3)
  float h = SWELL(p);
  float hx = SWELL(p + vec2(e, 0.0));
  float hz = SWELL(p + vec2(0.0, e));
  vec3 ripple = normalize(vec3((h - hx) / e * 0.5, 1.0, (h - hz) / e * 0.5));
  if (uRain > 0.0) {
    vec2 cell = floor(p / 1.7);
    float phase = fract(uTime * 1.3 + dHash(cell) * 7.0);
    vec2 away = fract(p / 1.7) - 0.5 - (vec2(dHash(cell + 3.0), dHash(cell + 8.0)) - 0.5) * 0.5;
    float ring = smoothstep(0.08, 0.0, abs(length(away) - phase * 0.4)) * (1.0 - phase);
    ripple = normalize(ripple + vec3(away.x, 0.0, away.y) * ring * uRain * 2.4);
  }
  if (vSide < 0.5) normal = normalize((viewMatrix * vec4(ripple, 0.0)).xyz);
}
`;

const WATER_COLOR = /* glsl */ `
float bed = texture2D(uHeights, (vWorld.xz / uTile + 0.5) / (uSize + 1.0)).r * 255.0 * uUnit + uLow;
float deep = uWaterY - bed;
float shallow = smoothstep(0.0, 7.0, deep);
vec3 sea = mix(uShallow, uDeep, shallow);
float edge = deep + (dNoise(vWorld.xz / 2.3 + uTime * 0.12) - 0.5) * 0.9;
float lap = 0.36 + 0.2 * sin(uTime * 0.9 + dNoise(vWorld.xz / 14.0) * 9.0);
float foam = vSide < 0.5 ? smoothstep(lap, lap - 0.22, edge) : 0.0;
// Short wavelets: thin crescents that swell and fade in place.
vec2 cell = floor(vWorld.xz / vec2(17.0, 9.0));
vec2 inside = fract(vWorld.xz / vec2(17.0, 9.0)) - 0.5 - (vec2(dHash(cell), dHash(cell + 5.0)) - 0.5) * 0.5;
float beat = sin(uTime * 0.7 + dHash(cell + 9.0) * 6.283);
float arc = inside.y + inside.x * inside.x * 1.8;
float crest = smoothstep(0.045, 0.02, abs(arc)) * smoothstep(0.24, 0.12, abs(inside.x)) * smoothstep(0.35, 0.9, beat) * step(0.45, dHash(cell + 2.0));
sea = mix(sea, uFoam, foam * 0.7 + crest * 0.45 * smoothstep(2.0, 4.0, deep) * (1.0 - vSide));
if (vSide > 0.5) sea = mix(uShallow, uDeep, smoothstep(0.0, 9.0, uWaterY - vWorld.y)) * 1.05;
diffuseColor.rgb = sea * (1.0 - 0.42 * uNight);
diffuseColor.a = vSide > 0.5 ? 0.9 : clamp(mix(0.55, 0.94, smoothstep(0.0, 3.4, deep)) + foam * 0.4, 0.0, 1.0);
`;

/** Rain on the water; set by the weather. */
export const waterUniforms = { uRain: { value: 0 } };

/** Road and rail pieces cover their whole tile, so the ground below them is left out. */
function isBare(world: World, i: number): boolean {
  return (world.road[i] > 0) && !world.bridge[i];
}

export class TerrainView {
  readonly group = new Group();
  private world: World;
  private readonly land = landMaterial();
  private readonly side = sideMaterial();
  private readonly waterMaterial: MeshStandardMaterial;
  private readonly chunks = new Map<number, Mesh>();
  private edge: Mesh | null = null;
  private waterMesh: Mesh | null = null;
  private heights: DataTexture;
  /** Tiles whose ground is hidden under a road or rail piece, and so not drawn. */
  private readonly bare: Uint8Array;

  constructor(world: World) {
    this.world = world;
    this.group.name = 'terrain';
    this.bare = new Uint8Array(world.size);
    this.heights = this.makeHeights();
    this.waterMaterial = this.makeWaterMaterial();
    this.rebuildAll();
  }

  /** Of some changed tiles, the ones whose ground must be redrawn because a road came or went. */
  uncovered(tiles: Iterable<number>): number[] {
    return [...tiles].filter((i) => Number(isBare(this.world, i)) !== this.bare[i]);
  }

  /** Redraws the chunks holding the given tiles. */
  update(tiles: Iterable<number>): void {
    const { width, height } = this.world;
    const across = Math.ceil(width / CHUNK);
    const dirty = new Set<number>();
    let any = false;
    for (const tile of tiles) {
      any = true;
      const x = tile % width;
      const y = Math.floor(tile / width);
      // Normals reach one tile further than the change.
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < width && ny < height) dirty.add(Math.floor(ny / CHUNK) * across + Math.floor(nx / CHUNK));
        }
    }
    if (!any) return;
    for (const c of dirty) this.buildChunk(c % across, Math.floor(c / across));
    this.fillHeights();
    this.buildEdge();
  }

  dispose(): void {
    this.group.traverse((o) => (o as Mesh).geometry?.dispose());
    this.group.removeFromParent();
    this.heights.dispose();
    this.land.dispose();
    this.side.dispose();
    this.waterMaterial.dispose();
  }

  private rebuildAll(): void {
    const { width, height } = this.world;
    for (let cy = 0; cy * CHUNK < height; cy++) for (let cx = 0; cx * CHUNK < width; cx++) this.buildChunk(cx, cy);
    this.fillHeights();
    this.buildEdge();
    const plane = new PlaneGeometry(width * TILE, height * TILE);
    plane.rotateX(-Math.PI / 2);
    plane.translate((width * TILE) / 2, WATER_SURFACE, (height * TILE) / 2);
    plane.setAttribute('side', new BufferAttribute(new Float32Array(4), 1));
    this.waterMesh = new Mesh(plane, this.waterMaterial);
    this.waterMesh.receiveShadow = true;
    this.waterMesh.renderOrder = 1;
    this.group.add(this.waterMesh);
  }

  private cornerNormal(x: number, y: number): [number, number, number] {
    const w = this.world;
    const level = (cx: number, cy: number): number =>
      w.cornerLevel(Math.min(w.width, Math.max(0, cx)), Math.min(w.height, Math.max(0, cy)));
    const dx = ((level(x - 1, y) - level(x + 1, y)) * LEVEL) / (2 * TILE);
    const dz = ((level(x, y - 1) - level(x, y + 1)) * LEVEL) / (2 * TILE);
    // Lean the light a little more than the true slope, so hills read as hills.
    const k = 3.2;
    const len = Math.hypot(dx * k, 1, dz * k);
    return [(dx * k) / len, 1 / len, (dz * k) / len];
  }

  private buildChunk(cx: number, cy: number): void {
    const w = this.world;
    const x0 = cx * CHUNK;
    const y0 = cy * CHUNK;
    const x1 = Math.min(w.width, x0 + CHUNK);
    const y1 = Math.min(w.height, y0 + CHUNK);
    const columns = x1 - x0 + 1;
    const position = new Float32Array(columns * (y1 - y0 + 1) * 3);
    const normal = new Float32Array(position.length);
    let k = 0;
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        position.set([x * TILE, drawnHeight(w, x, y), y * TILE], k);
        normal.set(this.cornerNormal(x, y), k);
        k += 3;
      }
    const index: number[] = [];
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        const tile = w.index(x, y);
        this.bare[tile] = Number(isBare(w, tile));
        if (this.bare[tile]) continue;
        const nw = (y - y0) * columns + (x - x0);
        const ne = nw + 1;
        const sw = nw + columns;
        const se = sw + 1;
        if (diagonalFromNorthWest(...w.tileCorners(x, y))) index.push(nw, se, ne, nw, sw, se);
        else index.push(nw, sw, ne, ne, sw, se);
      }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(position, 3));
    geometry.setAttribute('normal', new BufferAttribute(normal, 3));
    geometry.setIndex(index);
    const key = cy * 1000 + cx;
    let mesh = this.chunks.get(key);
    if (mesh) {
      mesh.geometry.dispose();
      mesh.geometry = geometry;
    } else {
      mesh = new Mesh(geometry, this.land);
      mesh.receiveShadow = true;
      mesh.castShadow = false;
      this.chunks.set(key, mesh);
      this.group.add(mesh);
    }
    geometry.computeBoundingSphere();
  }

  /** The cut sides: earth down to the table, and water seen through its cut face. */
  private buildEdge(): void {
    const w = this.world;
    const earth: number[] = [];
    const earthNormal: number[] = [];
    const top: number[] = [];
    const sea: number[] = [];
    const seaNormal: number[] = [];
    const run = (ax: number, ay: number, bx: number, by: number, nx: number, nz: number): void => {
      const ha = drawnHeight(w, ax, ay);
      const hb = drawnHeight(w, bx, by);
      const a = [ax * TILE, ay * TILE];
      const b = [bx * TILE, by * TILE];
      const quad = (out: number[], normals: number[], aLow: number, bLow: number, aHigh: number, bHigh: number): void => {
        out.push(a[0], aHigh, a[1], a[0], aLow, a[1], b[0], bLow, b[1], a[0], aHigh, a[1], b[0], bLow, b[1], b[0], bHigh, b[1]);
        for (let i = 0; i < 6; i++) normals.push(nx, 0, nz);
      };
      quad(earth, earthNormal, SLAB_BASE, SLAB_BASE, ha, hb);
      top.push(ha, ha, hb, ha, hb, hb);
      if (Math.min(ha, hb) < WATER_SURFACE) quad(sea, seaNormal, Math.min(ha, WATER_SURFACE), Math.min(hb, WATER_SURFACE), WATER_SURFACE, WATER_SURFACE);
    };
    for (let x = 0; x < w.width; x++) {
      run(x + 1, 0, x, 0, 0, -1);
      run(x, w.height, x + 1, w.height, 0, 1);
    }
    for (let y = 0; y < w.height; y++) {
      run(0, y, 0, y + 1, -1, 0);
      run(w.width, y + 1, w.width, y, 1, 0);
    }
    if (this.edge) {
      for (const child of [...this.edge.children]) {
        (child as Mesh).geometry.dispose();
        child.removeFromParent();
      }
      this.edge.geometry.dispose();
      this.edge.removeFromParent();
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(earth), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(earthNormal), 3));
    geometry.setAttribute('top', new BufferAttribute(new Float32Array(top), 1));
    this.edge = new Mesh(geometry, this.side);
    this.edge.receiveShadow = false;
    const seaGeometry = new BufferGeometry();
    seaGeometry.setAttribute('position', new BufferAttribute(new Float32Array(sea), 3));
    seaGeometry.setAttribute('normal', new BufferAttribute(new Float32Array(seaNormal), 3));
    seaGeometry.setAttribute('side', new BufferAttribute(new Float32Array(sea.length / 3).fill(1), 1));
    const face = new Mesh(seaGeometry, this.waterMaterial);
    face.renderOrder = 1;
    // Just proud of the earth behind it, so the two never fight.
    face.position.set(0, 0, 0);
    const attribute = seaGeometry.getAttribute('position');
    for (let i = 0; i < attribute.count; i++) {
      attribute.setX(i, attribute.getX(i) + seaNormal[i * 3] * 0.06);
      attribute.setZ(i, attribute.getZ(i) + seaNormal[i * 3 + 2] * 0.06);
    }
    this.edge.add(face);
    this.group.add(this.edge);
  }

  private makeHeights(): DataTexture {
    const columns = this.world.width + 1;
    const rows = this.world.height + 1;
    const texture = new DataTexture(new Uint8Array(columns * rows), columns, rows, RedFormat, UnsignedByteType);
    texture.magFilter = texture.minFilter = LinearFilter;
    texture.unpackAlignment = 1;
    return texture;
  }

  private fillHeights(): void {
    const data = this.heights.image.data as Uint8Array;
    const span = (MAX_LEVEL - MIN_LEVEL) * LEVEL;
    const columns = this.world.width + 1;
    for (let i = 0; i < data.length; i++)
      data[i] = Math.round(((drawnHeight(this.world, i % columns, Math.floor(i / columns)) - MIN_LEVEL * LEVEL) / span) * 255);
    this.heights.needsUpdate = true;
  }

  private makeWaterMaterial(): MeshStandardMaterial {
    const material = new MeshStandardMaterial({ roughness: 0.16, metalness: 0, transparent: true, depthWrite: false });
    material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
      Object.assign(shader.uniforms, sceneUniforms, waterUniforms, {
        uHeights: { value: this.heights },
        uSize: { value: new Vector2(this.world.width, this.world.height) },
        uTile: { value: TILE },
        uUnit: { value: ((MAX_LEVEL - MIN_LEVEL) * LEVEL) / 255 },
        uLow: { value: MIN_LEVEL * LEVEL },
        uWaterY: { value: WATER_SURFACE },
        uShallow: color(PALETTE.waterShallow),
        uDeep: color(PALETTE.waterDeep),
        uFoam: color(PALETTE.foam),
      });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float side;\nvarying float vSide;\nvarying vec3 vWorld;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvSide = side;');
      shader.fragmentShader = shadeByClouds(
        shader.fragmentShader
          .replace('#include <common>', `#include <common>\nvarying float vSide;\nvarying vec3 vWorld;\nuniform sampler2D uHeights;\nuniform vec2 uSize;\nuniform float uTile;\nuniform float uUnit;\nuniform float uLow;\nuniform float uWaterY;\nuniform float uRain;\nuniform vec3 uShallow;\nuniform vec3 uDeep;\nuniform vec3 uFoam;\n${GROUND_GLSL}`)
          .replace('#include <color_fragment>', WATER_COLOR)
          .replace('#include <normal_fragment_begin>', WATER_NORMAL),
      );
      shader.fragmentShader = lamplit(shader.fragmentShader);
    };
    material.customProgramCacheKey = () => 'water';
    return material;
  }
}
