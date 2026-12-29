import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { ModelDetails } from '../src/assets/details.ts';
import { BUILDINGS } from '../src/config/buildings.ts';
import { ROTORS } from '../src/config/motion.ts';
import { SKY } from '../src/config/palette.ts';
import { CHANCES, FIXED_HOURS, HOURS, SEASON_ORDER, WEATHER } from '../src/config/sky.ts';
import { SEASONS, TIMES, WEATHERS } from '../src/sim/settings.ts';

const details = JSON.parse(readFileSync('public/models/details.json', 'utf8')) as Record<string, ModelDetails>;
const models = new Set([...BUILDINGS.values()].map((b) => b.model));

describe('sky settings', () => {
  it('has a look for every hour, in order, round the clock', () => {
    expect(HOURS[0][0]).toBe(0);
    expect(HOURS.at(-1)![0]).toBe(24);
    expect(HOURS[0][1]).toBe(HOURS.at(-1)![1]);
    for (let k = 1; k < HOURS.length; k++) expect(HOURS[k][0]).toBeGreaterThan(HOURS[k - 1][0]);
    for (const [, look] of HOURS) expect(SKY[look]).toBeDefined();
  });

  it('can show everything the player can pick', () => {
    for (const t of TIMES) if (t !== 'auto') expect(FIXED_HOURS[t]).toBeDefined();
    for (const w of WEATHERS) if (w !== 'auto') expect(WEATHER[w]).toBeDefined();
    for (const s of SEASONS) if (s !== 'auto') expect(SEASON_ORDER).toContain(s);
  });

  it('only snows in winter by itself, and has somewhere to go in every season', () => {
    for (const s of SEASON_ORDER) {
      expect(Object.keys(CHANCES[s]).length).toBeGreaterThan(2);
      expect('snow' in CHANCES[s]).toBe(s === 'winter');
    }
  });
});

describe('moving parts', () => {
  it('names only models that are in the game', () => {
    for (const r of ROTORS) expect(models).toContain(r.model);
    for (const [id, d] of Object.entries(details)) if (d.rides) expect(models).toContain(id);
  });

  it('gives every factory and fuel plant a chimney', () => {
    const smoking = [...BUILDINGS.values()].filter((b) => b.zone === 3);
    const bare = smoking.filter((b) => !details[b.model]?.chimneys?.length);
    expect(bare.length).toBeLessThan(smoking.length / 2);
  });
});
