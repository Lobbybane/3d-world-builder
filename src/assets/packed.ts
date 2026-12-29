/** Fetches a file that was packed with gzip when it was made, so that any web server sends the small version. */
export async function fetchPacked(url: string): Promise<DataView<ArrayBuffer>> {
  const answer = await fetch(url);
  if (!answer.ok || !answer.body) throw new Error(`Could not load ${url}`);
  return new DataView(await new Response(answer.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
