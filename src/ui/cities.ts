/** Saving and opening cities: the autosave, the slots and city files. */
import { HOST } from '../assets/root.ts';
import { SaveError, openSnapshot, takeSnapshot, type Snapshot } from '../save/snapshot.ts';
import { store, type Card, type SlotKey } from '../save/store.ts';
import type { Game } from '../sim/game.ts';
import type { World } from '../sim/world.ts';

const AUTOSAVE_SECONDS = 60;
const BIGGEST_FILE = 40e6;

interface Source {
  game(): Game;
  /** A small picture of the city as it looks now. */
  picture(): string;
  open(world: World, name: string): void;
}

export class Cities {
  name: string;
  /** Off for test pages, so that they never replace a player's city. */
  autosave = false;
  /** Whether there is a city the player has chosen or built, rather than an empty table. */
  resumed = false;
  private readonly source: Source;
  private wait = AUTOSAVE_SECONDS;
  /** What the city looked like when it was last put in a slot, a file or the autosave. */
  private kept = '';
  private autoKept = '';
  private busy = false;
  /** Tells one city on the table from the next. */
  private serial = 0;
  /** Whether this city came from a save, so there is something to it even before the first edit. */
  private loaded = false;
  onProblem: (text: string) => void = () => {};

  constructor(source: Source, name: string) {
    this.source = source;
    this.name = name;
    this.markKept();
    document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && void this.saveAuto());
  }

  private stamp(): string {
    const game = this.source.game();
    return `${this.serial}/${this.name}/${game.edits}/${game.world.tick}`;
  }

  /** Land nobody has touched yet is not worth saving. */
  private get blank(): boolean {
    return !this.loaded && this.source.game().edits === 0;
  }

  /** Whether the player has built anything since the city was last saved or opened. */
  get unsaved(): boolean {
    return !this.blank && this.stamp() !== this.kept;
  }

  markKept(): void {
    this.kept = this.stamp();
  }

  frame(dt: number): void {
    if (!this.autosave) return;
    this.wait -= dt;
    if (this.wait <= 0) void this.saveAuto();
  }

  async saveAuto(): Promise<void> {
    this.wait = AUTOSAVE_SECONDS;
    const stamp = this.stamp();
    if (!this.autosave || this.busy || stamp === this.autoKept || this.blank) return;
    this.busy = true;
    try {
      await store.save('auto', this.snapshot(), this.source.picture());
      this.autoKept = stamp;
    } catch {
      this.autosave = false;
      this.onProblem('This browser does not allow saving. Download your city from the menu to keep it');
    } finally {
      this.busy = false;
    }
  }

  private snapshot(): Snapshot {
    return takeSnapshot(this.source.game().world, this.name);
  }

  async list(): Promise<Map<SlotKey, Card>> {
    return store.list().catch(() => new Map<SlotKey, Card>());
  }

  async saveTo(key: SlotKey): Promise<void> {
    const stamp = this.stamp();
    await store.save(key, this.snapshot(), this.source.picture());
    this.kept = stamp;
  }

  async openFrom(key: SlotKey): Promise<void> {
    const saved = await store.load(key);
    if (!saved) throw new SaveError('That city is no longer there');
    this.use(saved, key !== 'auto');
  }

  remove(key: SlotKey): Promise<void> {
    return store.remove(key);
  }

  /** Downloads the city as a file. Resolves to whether that worked. */
  async download(): Promise<boolean> {
    const file = new Blob([JSON.stringify(this.snapshot())], { type: 'application/json' });
    const given = await giveFile(file, `${this.name.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'city'}.city.json`);
    if (given) this.markKept();
    return given;
  }

  async openFile(file: File): Promise<void> {
    if (file.size > BIGGEST_FILE) throw new SaveError('This is not a city file');
    let data: unknown;
    try {
      data = JSON.parse(await file.text());
    } catch {
      throw new SaveError('This is not a city file');
    }
    this.use(data, true);
  }

  /** Takes note of a brand-new city. */
  found(name: string): void {
    this.serial++;
    this.loaded = false;
    this.name = name;
    this.resumed = true;
    this.markKept();
    this.wait = AUTOSAVE_SECONDS;
  }

  private use(data: unknown, kept: boolean): void {
    const { world, name } = openSnapshot(data);
    this.serial++;
    this.loaded = true;
    this.name = name;
    this.source.open(world, name);
    this.resumed = true;
    if (kept) this.markKept();
    else this.kept = '';
    this.wait = AUTOSAVE_SECONDS;
  }
}

export async function giveFile(file: Blob, name: string): Promise<boolean> {
  if (HOST?.give) return HOST.give(file, name);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  return true;
}
