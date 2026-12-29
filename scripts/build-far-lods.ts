/**
 * Makes a very light copy of every vendored model for distant views and packs them into
 * `public/models/far.bin` + `far.json`. Run after `assets:vendor`.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join, resolve } from 'node:path';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';
import { bakeScene, type BakedMesh } from '../src/assets/bake.ts';
import { Surface } from '../src/assets/surface.ts';

const ROOT = resolve(import.meta.dirname, '../public/models');
const only = process.argv[2] ? new RegExp(process.argv[2]) : null;

interface Entry {
  file: string;
  lod?: string;
  footprint: [number, number];
}

/** Triangle target and the largest error allowed, in metres. */
function budget(id: string, entry: Entry): { triangles: number; error: number; tiny: number } {
  const family = id.split('/')[0];
  const area = entry.footprint[0] * entry.footprint[1];
  switch (family) {
    case 'trees':
      return { triangles: 110, error: 1.6, tiny: 0.5 };
    case 'vehicles':
      return { triangles: 130, error: 0.35, tiny: 0.3 };
    case 'buildings':
      return { triangles: Math.round(330 * Math.pow(area, 0.62)), error: 0.9, tiny: 0.55 };
    case 'rail':
      return { triangles: 150, error: 0.12, tiny: 0.08 };
    case 'roads':
    case 'motorway':
      return { triangles: 70, error: 0.4, tiny: 0.5 };
    default:
      return { triangles: 220, error: 0.6, tiny: 0.4 };
  }
}

/** Welds by position, colour and surface, so the simplifier sees connected surfaces. */
function weld(mesh: BakedMesh): { position: Float32Array; look: Uint32Array; index: Uint32Array; looks: number[][] } {
  const seen = new Map<string, number>();
  const lookIds = new Map<string, number>();
  const looks: number[][] = [];
  const positions: number[] = [];
  const look: number[] = [];
  const remap = new Uint32Array(mesh.position.length / 3);
  for (let i = 0; i < remap.length; i++) {
    const values = [
      ...mesh.color.subarray(i * 4, i * 4 + 4),
      ...mesh.surface.subarray(i * 4, i * 4 + 4),
    ];
    const lookKey = values.join();
    let l = lookIds.get(lookKey);
    if (l === undefined) {
      l = looks.length;
      looks.push(values);
      lookIds.set(lookKey, l);
    }
    const p = [0, 1, 2].map((k) => Math.round((mesh.position[i * 3 + k] ?? 0) * 200) / 200);
    const key = `${p.join()}|${l}`;
    let at = seen.get(key);
    if (at === undefined) {
      at = positions.length / 3;
      positions.push(...p);
      look.push(l);
      seen.set(key, at);
    }
    remap[i] = at;
  }
  const index: number[] = [];
  for (let i = 0; i < mesh.index.length; i += 3) {
    const [a, b, c] = [remap[mesh.index[i]], remap[mesh.index[i + 1]], remap[mesh.index[i + 2]]];
    if (a !== b && b !== c && a !== c) index.push(a, b, c);
  }
  return { position: new Float32Array(positions), look: new Uint32Array(look), index: new Uint32Array(index), looks };
}

/** Drops loose pieces too small to see from far away (handles, bolts, railings). */
function dropTiny(position: Float32Array, index: Uint32Array, tiny: number): Uint32Array {
  const parent = new Int32Array(position.length / 3).map((_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  for (let i = 0; i < index.length; i += 3) {
    parent[find(index[i])] = find(index[i + 1]);
    parent[find(index[i + 1])] = find(index[i + 2]);
  }
  const box = new Map<number, number[]>();
  for (const i of index) {
    const root = find(i);
    let b = box.get(root);
    if (!b) box.set(root, (b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]));
    for (let k = 0; k < 3; k++) {
      b[k] = Math.min(b[k], position[i * 3 + k]);
      b[k + 3] = Math.max(b[k + 3], position[i * 3 + k]);
    }
  }
  const keep = new Map<number, boolean>();
  for (const [root, b] of box) {
    const size = [b[3] - b[0], b[4] - b[1], b[5] - b[2]].sort((x, y) => y - x);
    keep.set(root, size[1] >= tiny || (size[0] > 3 && size[1] >= tiny * 0.6));
  }
  const out: number[] = [];
  for (let i = 0; i < index.length; i += 3) if (keep.get(find(index[i]))) out.push(index[i], index[i + 1], index[i + 2]);
  return new Uint32Array(out);
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
await MeshoptSimplifier.ready;
// GLTFLoader asks for `self` when it builds texture loaders; our models have no textures.
(globalThis as Record<string, unknown>)['self'] ??= globalThis;

const manifest = JSON.parse(readFileSync(join(ROOT, 'manifest.json'), 'utf8')) as { models: Record<string, Entry> };
const chunks: Buffer[] = [];
const table: Record<string, [offset: number, vertices: number]> = {};
let offset = 0;
let total = 0;
for (const [id, entry] of Object.entries(manifest.models)) {
  if (only && !only.test(id)) continue;
  const bytes = readFileSync(join(ROOT, entry.lod ?? entry.file));
  const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const gltf = await loader.parseAsync(data as ArrayBuffer, '');
  const baked = bakeScene(gltf.scene);
  const mesh = baked.solid;
  if (!mesh) continue;
  const { triangles, error, tiny } = budget(id, entry);
  const welded = weld(mesh);
  const index = dropTiny(welded.position, welded.index, tiny);
  const attributes = new Float32Array(welded.look.length * 4);
  welded.look.forEach((l, i) => {
    const look = welded.looks[l];
    for (let k = 0; k < 3; k++) attributes[i * 4 + k] = look[k] / 255;
    attributes[i * 4 + 3] = look[7] / 10;
  });
  const target = Math.min(index.length, triangles * 3);
  const [simple] = MeshoptSimplifier.simplifyWithAttributes(
    index, welded.position, 3, attributes, 4, [0.6, 0.6, 0.6, 0.6], null, target, error, ['ErrorAbsolute', 'Prune'],
  );
  // Flat-shaded triangles, 16 bytes a vertex: position (cm, int16 x3), normal (int8 x3), colour
  // (uint8 x3), surface (uint8 x4).
  const out = Buffer.alloc(simple.length * 16);
  for (let i = 0; i < simple.length; i += 3) {
    const p = [0, 1, 2].map((k) => {
      const v = simple[i + k] * 3;
      return [welded.position[v], welded.position[v + 1], welded.position[v + 2]];
    });
    const u = p[1].map((x, k) => x - p[0][k]);
    const w = p[2].map((x, k) => x - p[0][k]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const len = Math.hypot(...n) || 1;
    for (let k = 0; k < 3; k++) {
      const at = (i + k) * 16;
      const look = welded.looks[welded.look[simple[i + k]]];
      for (let c = 0; c < 3; c++) {
        out.writeInt16LE(Math.round(p[k][c] * 100), at + c * 2);
        out.writeInt8(Math.round((n[c] / len) * 127), at + 6 + c);
        out.writeUInt8(look[c], at + 9 + c);
      }
      for (let c = 0; c < 4; c++) out.writeUInt8(look[4 + c], at + 12 + c);
    }
  }
  table[id] = [offset, simple.length];
  chunks.push(out);
  offset += out.length;
  total += simple.length / 3;
  if (only) console.log(id, 'from', mesh.index.length / 3, 'to', simple.length / 3);
}
writeFileSync(join(ROOT, 'far.bin'), gzipSync(Buffer.concat(chunks), { level: 9 }));
writeFileSync(join(ROOT, 'far.json'), JSON.stringify(table));
const surfaces = Object.keys(Surface).length;
console.log(`${Object.keys(table).length} far copies, ${total} triangles, ${(offset / 1e6).toFixed(1)} MB, ${surfaces} surface classes`);
