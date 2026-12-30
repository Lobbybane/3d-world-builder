/** What a page that carries the game may do for it. `scripts/page/host.js` is the only one. */
interface Host {
  /** Where an icon is, when it does not have a file of its own. */
  icon?(name: string): string | undefined;
  /** Hands the player a file, where links that download are not allowed. Resolves to whether it was saved. */
  give?(file: Blob, name: string): Promise<boolean>;
}

export const HOST: Host | undefined = (globalThis as { cityHost?: Host }).cityHost;

/** Where our own files are, seen from the current page. */
export const ROOT = document.documentElement.dataset['root'] ?? import.meta.env.BASE_URL;
