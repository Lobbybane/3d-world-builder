/** Keeps cities in the browser: one autosave and three slots. */
import type { Snapshot } from './snapshot.ts';

export const SLOTS = ['1', '2', '3'] as const;
export type SlotKey = 'auto' | (typeof SLOTS)[number];

/** What a list of saves shows, stored beside the city so that lists open quickly. */
export interface Card {
  key: SlotKey;
  name: string;
  savedAt: string;
  population: number;
  tick: number;
  /** A small picture as a data address. */
  picture: string;
}

const NAME = 'cosy-city';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const ask = indexedDB.open(NAME, 1);
    ask.onupgradeneeded = () => {
      ask.result.createObjectStore('cards', { keyPath: 'key' });
      ask.result.createObjectStore('cities');
    };
    ask.onsuccess = () => resolve(ask.result);
    ask.onerror = () => reject(ask.error);
  });
}

async function run<T>(mode: IDBTransactionMode, work: (t: IDBTransaction) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await open();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const t = db.transaction(['cards', 'cities'], mode);
      const ask = work(t);
      t.oncomplete = () => resolve(ask ? ask.result : undefined);
      t.onerror = t.onabort = () => reject(t.error);
    });
  } finally {
    db.close();
  }
}

export const store = {
  async list(): Promise<Map<SlotKey, Card>> {
    const cards = (await run<Card[]>('readonly', (t) => t.objectStore('cards').getAll() as IDBRequest<Card[]>)) ?? [];
    return new Map(cards.map((c) => [c.key, c]));
  },
  load(key: SlotKey): Promise<Snapshot | undefined> {
    return run<Snapshot | undefined>('readonly', (t) => t.objectStore('cities').get(key) as IDBRequest<Snapshot | undefined>);
  },
  async save(key: SlotKey, city: Snapshot, picture: string): Promise<void> {
    await run('readwrite', (t) => {
      t.objectStore('cities').put(city, key);
      t.objectStore('cards').put({ key, name: city.name, savedAt: city.savedAt, population: city.stats.population, tick: city.tick, picture } satisfies Card);
    });
  },
  async remove(key: SlotKey): Promise<void> {
    await run('readwrite', (t) => {
      t.objectStore('cities').delete(key);
      t.objectStore('cards').delete(key);
    });
  },
};
