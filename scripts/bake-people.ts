/**
 * Makes the passers-by: dresses the source project's figures in its own outfits, poses them through
 * a walk and packs light copies into `public/models/people.bin`. Needs a checkout of the source:
 *   node scripts/bake-people.ts <path to adrianeyre/city-builder> [people] [triangles]
 */
import { gzipSync } from 'node:zlib';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Color, SkinnedMesh, Vector3, type BufferGeometry, type Group, type Mesh } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';
import { createServer } from 'vite';

const SOURCE = resolve(process.argv[2] ?? '.');
const PEOPLE = Number(process.argv[3] ?? 36);
const TRIANGLES = Number(process.argv[4] ?? 1100);
/** Poses in one walk cycle, after the standing one. */
const FRAMES = 8;
/** How far skin is drawn in under the clothes, in metres. */
const SKIN_IN = 0.012;
const here = resolve(import.meta.dirname, '..');
(globalThis as Record<string, unknown>)['self'] ??= globalThis;

const server = await createServer({
  configFile: false, root: SOURCE, logLevel: 'error', server: { middlewareMode: true, watch: null }, optimizeDeps: { noDiscovery: true },
  resolve: { alias: [{ find: /^three$/, replacement: join(here, 'node_modules/three/build/three.module.js') }, { find: /^three\/addons\//, replacement: `${join(here, 'node_modules/three/examples/jsm')}/` }] },
  ssr: { external: ['three'], noExternal: [] },
});
interface Figure {
  root: Group;
  dress(art: unknown, look: unknown, library: unknown): boolean;
  compact(shadows: boolean): void;
  readonly buildEntry: { legLength: number };
}
const load = <T>(path: string): Promise<T> => server.ssrLoadModule(path) as Promise<T>;
const { ExplorerFigure, loadLook, colourScale, poseJoints } = await load<{
  ExplorerFigure: new () => Figure;
  loadLook(art: unknown, look: unknown, library: unknown): Promise<void>;
  colourScale(from: string, to: string): Color;
  poseJoints(j: (name: string) => unknown, pose: unknown, carry: unknown, build: unknown): void;
}>('/src/explore/scene/figure.ts');
const { prepareModel } = await load<{ prepareModel(gltf: unknown, url: string, keep: unknown, indexed: boolean): unknown }>('/src/explore/scene/models.ts');
const { pedestrianLook, seeded } = await load<{ pedestrianLook(art: unknown, random: () => number): unknown; seeded(seed: number): () => number }>('/src/explore/pedestrianLook.ts');
const { resolveLook } = await load<{ resolveLook(look: unknown, art: unknown): Look }>('/src/explore/look.ts');
const { poseAt, STANDING } = await load<{ poseAt(phase: number, speed: number, leg: number): unknown; STANDING: unknown }>('/src/explore/gait.ts');
const manifests = await load<{ parseManifest(raw: unknown): { explorer: Art } }>('/src/explore/manifest.ts');

interface Look {
  figure: string;
  skin: string;
  hair: string;
  eyeColour: string;
}
interface Art {
  figures: { id: string; skinTone: string; hairColour: string; eyeColour: string }[];
}
const BASE = join(SOURCE, 'public/explore');
const art = manifests.parseManifest(JSON.parse(readFileSync(join(BASE, 'manifest.json'), 'utf8'))).explorer;

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const models = new Map<string, unknown>();
const library = {
  async load(file: string, keep: unknown, indexed = false): Promise<unknown> {
    if (!models.has(file)) {
      const bytes = readFileSync(join(BASE, file));
      const gltf = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, '');
      models.set(file, prepareModel(gltf, file, keep, indexed));
    }
    return models.get(file);
  },
  get: (file: string): unknown => models.get(file),
};

await MeshoptSimplifier.ready;
const random = seeded(20);
const parts: Buffer[] = [];
let triangles = 0;
for (let person = 0; person < PEOPLE; person++) {
  const look = resolveLook(pedestrianLook(art, random), art);
  await loadLook(art, look, library);
  const figure = new ExplorerFigure();
  if (!figure.dress(art, look, library)) throw new Error(`No figure for ${look.figure}`);
  figure.compact(false);
  const entry = art.figures.find((f) => f.id === look.figure)!;
  const scales = new Map([[22, colourScale(entry.skinTone, look.skin)], [24, colourScale(entry.skinTone, look.skin)], [25, colourScale(entry.hairColour, look.hair)], [26, colourScale(entry.eyeColour, look.eyeColour)]]);
  const joints = new Map<string, unknown>();
  figure.root.traverse((o) => o.name.startsWith('joint-') && joints.set(o.name.slice(6), o));
  const carry = (figure as unknown as { carry: unknown }).carry;

  const meshes: Mesh[] = [];
  figure.root.traverseVisible((o) => {
    const m = o as Mesh;
    if (m.isMesh && m.geometry.attributes['surface'] && m.renderOrder !== 2) meshes.push(m);
  });
  // Every pose of every vertex, then one light mesh shared by all of them.
  const poses: Float32Array[] = [];
  for (let f = 0; f <= FRAMES; f++) {
    const pose = f === 0 ? STANDING : poseAt((f - 1) / FRAMES, 1.4, figure.buildEntry.legLength);
    poseJoints((n) => joints.get(n), pose, carry, figure.buildEntry);
    figure.root.updateMatrixWorld(true);
    const all: number[] = [];
    for (const m of meshes) {
      const pos = (m.geometry as BufferGeometry).attributes['position'];
      const nor = (m.geometry as BufferGeometry).attributes['normal'];
      const kind = (m.geometry as BufferGeometry).attributes['surface'];
      const v = new Vector3();
      const n = new Vector3();
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        if (Math.round(kind.getW(i)) === 22) v.addScaledVector(n.fromBufferAttribute(nor, i), -SKIN_IN);
        if (m instanceof SkinnedMesh || (m as SkinnedMesh).isSkinnedMesh) (m as SkinnedMesh).applyBoneTransform(i, v);
        v.applyMatrix4(m.matrixWorld);
        all.push(v.x, v.y, v.z);
      }
    }
    // Keep the lower foot on the ground.
    let low = Infinity;
    for (let i = 1; i < all.length; i += 3) low = Math.min(low, all[i]);
    for (let i = 1; i < all.length; i += 3) all[i] -= low;
    poses.push(Float32Array.from(all));
  }
  const colors: number[] = [];
  /** Bare skin, which is kept a little inside the clothes so it never shows through them. */
  const shell: number[] = [];
  const index: number[] = [];
  for (const m of meshes) {
    const g = m.geometry as BufferGeometry;
    const start = colors.length / 3;
    const c = g.attributes['color'];
    const s = g.attributes['surface'];
    for (let i = 0; i < c.count; i++) {
      shell.push(Math.round(s.getW(i)) === 22 ? 1 : 0);
      const by = scales.get(Math.round(s.getW(i))) ?? new Color(1, 1, 1);
      colors.push(c.getX(i) * by.r, c.getY(i) * by.g, c.getZ(i) * by.b);
    }
    for (let i = 0; i < (g.index?.count ?? c.count); i++) index.push(start + (g.index ? g.index.getX(i) : i));
  }
  // Weld by place alone, so that no seam can open, and give every corner the paint most of its
  // triangles have. Triangles are painted one by one at the end.
  const ids = new Map<string, number>();
  const kept: number[] = [];
  const welded = index.map((i) => {
    const key = [0, 1, 2].map((k) => Math.round(poses[0][i * 3 + k] * 800)).join() + ((shell[i] ?? 0) ? 'b' : 'c');
    let at = ids.get(key);
    if (at === undefined) {
      ids.set(key, (at = kept.length));
      kept.push(i);
    }
    return at;
  });
  const paints = new Map<string, number>();
  const palette: number[][] = [];
  const paintOf = (i: number): number => {
    const rgb = [0, 1, 2].map((k) => Math.round(Math.sqrt(Math.min(1, Math.max(0, colors[i * 3 + k]))) * 21) / 21);
    const key = rgb.join();
    if (!paints.has(key)) {
      paints.set(key, palette.length);
      palette.push(rgb);
    }
    return paints.get(key)!;
  };
  const votes = kept.map(() => new Map<number, number>());
  const solid: number[] = [];
  for (let i = 0; i < welded.length; i += 3) {
    const [x, y, z] = [welded[i], welded[i + 1], welded[i + 2]];
    if (x === y || y === z || x === z) continue;
    solid.push(x, y, z);
    const paint = paintOf(index[i]);
    for (const v of [x, y, z]) votes[v].set(paint, (votes[v].get(paint) ?? 0) + 1);
  }
  const paint = votes.map((v) => [...v].sort((x, y) => y[1] - x[1])[0]?.[0] ?? 0);
  const at = new Float32Array(kept.flatMap((i) => [poses[0][i * 3], poses[0][i * 3 + 1], poses[0][i * 3 + 2]]));
  const tone = new Float32Array(paint.flatMap((c) => palette[c]));
  // One copy for close up, one for further away.
  for (const [target, error] of [[TRIANGLES, 0.03], [300, 0.075]]) {
    const [light] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(solid), at, 3, tone, 3, [0.12, 0.12, 0.12], null, target * 3, error, ['ErrorAbsolute', 'Prune']);
    // Corners split where triangles of different paint meet.
    const split = new Map<string, number>();
    const used: [vertex: number, paint: number][] = [];
    const simple: number[] = [];
    for (let i = 0; i < light.length; i += 3) {
      const [p, q, r] = [paint[light[i]], paint[light[i + 1]], paint[light[i + 2]]];
      const one = q === r ? q : p;
      for (let k = 0; k < 3; k++) {
        const key = `${light[i + k]},${one}`;
        if (!split.has(key)) {
          split.set(key, used.length);
          used.push([light[i + k], one]);
        }
        simple.push(split.get(key)!);
      }
    }
    // Header: vertices, indices. Then colours (square roots, as bytes), indices, and positions in
    // millimetres for each pose.
    const head = Buffer.alloc(4);
    head.writeUInt16LE(used.length, 0);
    head.writeUInt16LE(simple.length, 2);
    const tint = Buffer.from(used.flatMap(([, c]) => palette[c].map((v) => Math.round(v * 255))));
    const order = Buffer.from(Uint16Array.from(simple).buffer);
    const steps = poses.map((p) => Buffer.from(Int16Array.from(used.flatMap(([v]) => [0, 1, 2].map((k) => Math.round(p[kept[v] * 3 + k] * 1000)))).buffer));
    parts.push(head, tint, order, ...steps);
    triangles += simple.length / 6;
  }
}
const start = Buffer.alloc(4);
start.writeUInt16LE(PEOPLE, 0);
start.writeUInt16LE(FRAMES + 1, 2);
const out = Buffer.concat([start, ...parts]);
writeFileSync(join(here, 'public/models/people.bin'), gzipSync(out, { level: 9 }));
console.log(`${PEOPLE} people, ${Math.round(triangles / PEOPLE)} triangles each, ${(out.length / 1e3).toFixed(0)} kB`);
await server.close();
