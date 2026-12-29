/**
 * Works out what moves or smokes on the vendored models and saves it as `public/models/details.json`:
 * chimney tops found from the shapes, and ride tracks and strolling paths from the source manifest.
 *   node scripts/scan-details.ts <path to adrianeyre/city-builder>
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { bakeScene } from '../src/assets/bake.ts';
import type { ModelDetails, RideSpec, Spot, Stroll } from '../src/assets/details.ts';
import { BUILDINGS } from '../src/config/buildings.ts';

(globalThis as Record<string, unknown>)['self'] ??= globalThis;
const ROOT = resolve(import.meta.dirname, '../public/models');
const source = process.argv[2];
if (!source) throw new Error('Usage: node scripts/scan-details.ts <path to the clone>');
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const round = (v: number): number => Math.round(v * 100) / 100;

/** Slim things standing well clear of everything round them, tallest first. */
function chimneys(position: Float32Array, index: Uint32Array, most: number): Spot[] {
  const CELL = 0.5;
  const top = new Map<string, number>();
  const cell = (x: number, z: number): string => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
  const put = (x: number, y: number, z: number): void => void top.set(cell(x, z), Math.max(top.get(cell(x, z)) ?? 0, y));
  // Sample every triangle finely enough to leave no holes.
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => position.subarray(index[t + k] * 3, index[t + k] * 3 + 3));
    const steps = Math.min(60, Math.ceil(Math.max(Math.hypot(a[0] - b[0], a[2] - b[2]), Math.hypot(a[0] - c[0], a[2] - c[2]), Math.hypot(c[0] - b[0], c[2] - b[2])) / (CELL * 0.7)));
    for (let i = 0; i <= steps; i++)
      for (let j = 0; j <= steps - i; j++) {
        const u = steps ? i / steps : 0;
        const v = steps ? j / steps : 0;
        const w = 1 - u - v;
        put(a[0] * w + b[0] * u + c[0] * v, a[1] * w + b[1] * u + c[1] * v, a[2] * w + b[2] * u + c[2] * v);
      }
  }
  const highest = Math.max(...top.values());
  const found: Spot[] = [];
  const cells = [...top].map(([key, y]) => ({ x: (Number(key.split(',')[0]) + 0.5) * CELL, z: (Number(key.split(',')[1]) + 0.5) * CELL, y })).sort((p, q) => q.y - p.y);
  for (const p of cells) {
    if (p.y < highest * 0.62 || found.length >= most) break;
    if (found.some((f) => Math.hypot(f[0] - p.x, f[2] - p.z) < 3.4)) continue;
    let ring = 0;
    let low = 0;
    for (let k = 0; k < 16; k++) {
      ring++;
      const y = top.get(cell(p.x + Math.cos((k * Math.PI) / 8) * 2.9, p.z + Math.sin((k * Math.PI) / 8) * 2.9)) ?? 0;
      if (y < p.y - 2.2) low++;
    }
    if (low < ring * 0.85) continue;
    // Its mouth is the middle of everything near its full height.
    const mouth = cells.filter((q) => q.y > p.y - 0.6 && Math.hypot(q.x - p.x, q.z - p.z) < 2.6);
    const mid = (k: 'x' | 'z'): number => mouth.reduce((n, q) => n + q[k], 0) / mouth.length;
    found.push([round(mid('x')), round(p.y), round(mid('z')), round(Math.max(0.5, Math.sqrt((mouth.length * CELL * CELL) / Math.PI)))]);
  }
  return found;
}

const manifest = JSON.parse(readFileSync(join(source, 'public/explore/manifest.json'), 'utf8')) as {
  models: Record<string, { rides?: (RideSpec & { [key: string]: unknown })[]; actors?: { kind: string; path: Spot[]; loop: boolean; n: number; speed: number }[] }>;
};
const details: Record<string, ModelDetails> = {};
for (const type of BUILDINGS.values()) {
  const out: ModelDetails = {};
  if (type.smoke || type.zone === 3) {
    const bytes = readFileSync(join(ROOT, `${type.model}.glb`));
    const gltf = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, '');
    const { solid } = bakeScene(gltf.scene);
    const found = solid ? chimneys(solid.position, solid.index, type.smoke ? 3 : 2) : [];
    if (found.length) out.chimneys = found;
    else console.log('no chimney:', type.model);
  }
  const entry = manifest.models[type.model];
  const rides = (entry?.rides ?? []).filter((r) => r.kind !== ('slide' as string));
  if (rides.length)
    out.rides = rides.map((r) => {
      const { seats: _seats, board: _board, ...rest } = r;
      return rest as RideSpec;
    });
  const strolls: Stroll[] = (entry?.actors ?? []).filter((a) => a.kind !== 'ride').map((a) => ({ path: a.path, loop: a.loop, n: a.n, speed: a.speed }));
  if (strolls.length) out.strolls = strolls;
  if (Object.keys(out).length) details[type.model] = out;
}
const text = JSON.stringify(details);
writeFileSync(join(ROOT, 'details.json'), text);
const count = (k: keyof ModelDetails): number => Object.values(details).filter((d) => d[k]).length;
console.log(`${count('chimneys')} smoke, ${count('rides')} have rides, ${count('strolls')} have visitors, ${(text.length / 1e3).toFixed(0)} kB`);
for (const [id, d] of Object.entries(details)) if (d.chimneys) console.log(id, JSON.stringify(d.chimneys));
