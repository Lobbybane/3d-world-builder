/**
 * Copies the chosen art out of adrianeyre/city-builder (art CC0 1.0, code MIT) into
 * `public/models`, unchanged, with a trimmed manifest. Always from the pinned commit.
 *
 *   node scripts/vendor-assets.ts <path to a clone of the pinned commit>
 */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const PINNED_COMMIT = '3141c8f107e1e74415e1121d2188da8c1fb69aeb';
const OUT = resolve(import.meta.dirname, '../public/models');

/** Families we ship. Sprites, tunnels and the full people wardrobe are left out (see PLAN.md). */
const FAMILIES: readonly RegExp[] = [
  /^trees\//,
  /^roads\//,
  /^bridges\//,
  /^buildings\//,
  /^motorway\//,
  /^rail\//,
  /^utilities\//,
  /^rides\//,
  /^effects\//,
  /^vehicles\/.*_xp$/,
];

interface SourceEntry {
  file: string;
  lod?: string;
  yaw: number;
  bounds: [[number, number, number], [number, number, number]];
  triangles: number;
  lodTriangles?: number;
  footprint: [number, number];
  wheels?: unknown;
  [key: string]: unknown;
}

const source = process.argv[2];
if (!source) throw new Error('Usage: node scripts/vendor-assets.ts <path to the clone>');
const head = execFileSync('git', ['-C', source, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
if (head !== PINNED_COMMIT) throw new Error(`Expected commit ${PINNED_COMMIT}, found ${head}`);

const only = process.argv[3] ? new RegExp(process.argv[3]) : null;
const manifest = JSON.parse(readFileSync(join(source, 'public/explore/manifest.json'), 'utf8')) as {
  models: Record<string, SourceEntry>;
};

const models: Record<string, unknown> = {};
let copied = 0;
let bytes = 0;
if (!only) rmSync(OUT, { recursive: true, force: true });
for (const [id, entry] of Object.entries(manifest.models)) {
  if (!FAMILIES.some((re) => re.test(id))) continue;
  const copy = (file: string): string => {
    const short = file.replace(/^models\//, '');
    const to = join(OUT, short);
    if (!existsSync(to) && (!only || only.test(id))) {
      mkdirSync(dirname(to), { recursive: true });
      cpSync(join(source, 'public/explore', file), to);
      copied++;
      bytes += readFileSync(to).length;
    }
    return short;
  };
  if (entry.yaw !== 0) throw new Error(`${id} shares a turned file; expected yaw 0`);
  models[id] = {
    file: copy(entry.file),
    ...(entry.lod ? { lod: copy(entry.lod) } : {}),
    bounds: entry.bounds,
    triangles: entry.triangles,
    ...(entry.lodTriangles ? { lodTriangles: entry.lodTriangles } : {}),
    footprint: entry.footprint,
    ...(entry.wheels ? { wheels: entry.wheels } : {}),
  };
}
writeFileSync(join(OUT, 'manifest.json'), JSON.stringify({ source: PINNED_COMMIT, models }));
// Toolbar icons: the double-size copies only, which stay sharp on every screen.
const ICONS = resolve(OUT, '../icons');
rmSync(ICONS, { recursive: true, force: true });
mkdirSync(ICONS, { recursive: true });
for (const file of readdirSync(join(source, 'assets/icons')))
  if (file.endsWith('@2x.webp')) cpSync(join(source, 'assets/icons', file), join(ICONS, file.replace('@2x', '')));
cpSync(join(source, 'LICENSE'), join(OUT, 'LICENSE-city-builder-code.txt'));
console.log(`${Object.keys(models).length} models, ${copied} files copied, ${(bytes / 1e6).toFixed(1)} MB`);
