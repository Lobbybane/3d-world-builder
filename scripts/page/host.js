/** Runs the built game as a hosted page: serves models and icons out of packs, and saves files the page's way. */
const { main, files } = await (await fetch('./packs.json')).json();
const KEPT = 40;
const packs = new Map();
const plainFetch = globalThis.fetch.bind(globalThis);

/** The files in a pack, as base64 text. The packs used last are kept, as their neighbours are often wanted next. */
function pack(name) {
  const known = packs.get(name);
  packs.delete(name);
  const loaded = known ?? plainFetch(`./packs/${name}`).then((r) => {
    if (!r.ok) throw new Error(`Could not load ${name}`);
    return r.json();
  });
  loaded.catch(() => packs.delete(name));
  packs.set(name, loaded);
  if (packs.size > KEPT) packs.delete(packs.keys().next().value);
  return loaded;
}

const decode = (text) => Uint8Array.fromBase64?.(text) ?? Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

globalThis.fetch = async (what, options) => {
  const path = new URL(what instanceof Request ? what.url : what, document.baseURI).pathname;
  const at = path.lastIndexOf('/models/');
  const file = path.slice(at + 8);
  if (at < 0 || !(file in files)) return plainFetch(what, options);
  const data = new Blob([decode((await pack(files[file]))[file])]);
  // The game unpacks its own .bin files; models were gzipped for the packs.
  return new Response(file.endsWith('.glb') ? data.stream().pipeThrough(new DecompressionStream('gzip')) : data);
};

const icons = Object.entries(await pack('icons.json'));
const pictures = new Map(icons.map(([name, text]) => [name, URL.createObjectURL(new Blob([decode(text)], { type: 'image/webp' }))]));
packs.delete('icons.json');

const downloads = globalThis.claude?.use('downloads').catch(() => null) ?? Promise.resolve(null);
globalThis.cityHost = {
  icon: (name) => pictures.get(name),
  async give(file, name) {
    try {
      const save = await downloads;
      if (!save) return false;
      await save.save({ filename: name, data: file });
      return true;
    } catch {
      return false;
    }
  },
};

await import(main);
document.querySelector('#first')?.remove();
