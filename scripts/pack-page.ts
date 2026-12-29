/**
 * Turns the built game (`dist`) into a page of few files, for hosts that take a limited number:
 * `npm run build && node scripts/pack-page.ts <empty folder>`. Such hosts
 * often serve no binary files, so models are gzipped and kept as text in JSON packs.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const PACK_SIZE = 700_000;
const DIST = 'dist';
const out = process.argv[2] ?? '';
if (!out) throw new Error('Say which folder to write to');
if (existsSync(out) && readdirSync(out).length > 0) throw new Error(`${out} is not empty`);
mkdirSync(join(out, 'packs'), { recursive: true });
mkdirSync(join(out, 'models'));

const models = join(DIST, 'models');
const all = readdirSync(models, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.glb')).sort();
/** Which pack each file is in. */
const files: Record<string, string> = {};
let count = 0;
let pack: Record<string, string> = {};
let size = 0;
function close(): void {
  if (size) writeFileSync(join(out, 'packs', `m${count++}.json`), JSON.stringify(pack));
  pack = {};
  size = 0;
}
function add(file: string, data: Buffer): void {
  if (size > 0 && size + data.length > PACK_SIZE) close();
  files[file] = `m${count}.json`;
  pack[file] = data.toString('base64');
  size += data.length;
}
// Light copies and full ones are wanted at different zooms, and folders by different views.
const group = (file: string): string => `${file.split('/')[0]} ${file.endsWith('.lod.glb')}`;
let last = '';
for (const file of all.sort((a, b) => group(a).localeCompare(group(b)) || a.localeCompare(b))) {
  if (group(file) !== last) close();
  last = group(file);
  add(file, gzipSync(readFileSync(join(models, file)), { level: 9 }));
}
for (const file of ['far.bin', 'people.bin']) {
  close();
  add(file, readFileSync(join(models, file)));
}
close();

const pictures = readdirSync(join(DIST, 'icons'), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.webp')).sort();
const icons = Object.fromEntries(pictures.map((file) => [file.slice(0, -5), readFileSync(join(DIST, 'icons', file)).toString('base64')]));
writeFileSync(join(out, 'packs', 'icons.json'), JSON.stringify(icons));

for (const file of ['manifest.json', 'far.json', 'details.json', 'LICENSE-city-builder-code.txt']) cpSync(join(models, file), join(out, 'models', file));
cpSync('CREDITS.md', join(out, 'credits.txt'));
cpSync('scripts/page/host.js', join(out, 'host.js'));
const built = readdirSync(join(DIST, 'assets')).filter((f) => !f.startsWith('gallery'));
for (const file of built) cpSync(join(DIST, 'assets', file), join(out, 'assets', file));

const html = readFileSync(join(DIST, 'index.html'), 'utf8');
const main = /<script type="module" crossorigin src="([^"]+)"><\/script>/.exec(html);
if (!main) throw new Error('The built page has no main script');
writeFileSync(join(out, 'packs.json'), JSON.stringify({ main: main[1], files }));
const about =
  'A cozy low-poly 3D city builder sandbox game. Shape the land, lay roads and railways, zone homes, shops and industry, and watch a small town grow through day and night, weather and seasons on a tabletop. Has a photo mode and saved cities. Similar to a relaxed SimCity.';
writeFileSync(
  join(out, 'index.html'),
  html
    .replace(main[0], '<script type="module" src="./host.js"></script>')
    .replace('</title>', `</title>\n    <meta name="claude:search" content="${about}">`)
    .replace('<div id="ui"></div>', '<div id="ui"></div>\n    <div id="first" class="loading">Unpacking the city…</div>'),
);
console.log(`${count} packs of models, ${pictures.length} icons, ${readdirSync(out, { recursive: true }).length} entries in ${out}`);
