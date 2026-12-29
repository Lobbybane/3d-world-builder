/**
 * The only place colours are written down. Ground, water and foliage tones are taken from the
 * vendored models' own materials, so what we generate matches what we were given.
 */
export const PALETTE = {
  // From the source art's materials.
  grass: '#8cb65a',
  grassLight: '#a3c56a',
  grassDark: '#74a44e',
  highGrass: '#bcbf72',
  soil: '#8a6a48',
  clay: '#a8794f',
  rock: '#8d857a',
  rockDark: '#6d665e',
  sand: '#e2cf9f',
  bed: '#7d9a86',
  waterShallow: '#86d0d4',
  waterDeep: '#3f93b8',
  foam: '#f1fbfb',
  snow: '#f3f7fc',

  // Selection and placement.
  good: '#5fd08a',
  bad: '#f0705a',
  select: '#fff3cf',
  gridLine: '#ffffff',

  // Zones.
  residential: '#19c98a',
  commercial: '#4a9cf0',
  industrial: '#f2ae34',

  foundation: '#a59c90',
  ballast: '#8f887e',

  // Lit windows and lamps.
  windowWarm: '#ffcf85',
  windowCool: '#dcebff',
  lamp: '#ffd9a0',
  shopLight: '#ffe6c4',
  signLight: '#9fd0ff',
  yardLight: '#ffc27a',

  // Weather and effects.
  cloud: '#ffffff',
  cloudShade: '#cfdcea',
  rain: '#dcebf5',
  smoke: '#d9d6d0',
  soot: '#6f6862',
  dust: '#dccdb0',
  flameCore: '#ffc23d',
  flame: '#ff5a14',
} as const;

/** By zone kind: none, homes, shops, industry. */
export const ZONE_COLORS = [PALETTE.gridLine, PALETTE.residential, PALETTE.commercial, PALETTE.industrial] as const;

/** Map overlays: colours from nothing to most. */
export const OVERLAY = {
  /** Land and buildings with nothing to show. */
  idle: '#d9d6cc',
  power: ['#e2604c', '#f0a24a', '#ffd84d'],
  water: ['#e2604c', '#8fb7c9', '#3e9be0'],
  value: ['#c9785a', '#ecd9a0', '#58b368', '#1f7f6d'],
  dirt: ['#e9e6dc', '#c7a77d', '#8a5a6e', '#54304f'],
  crime: ['#e9e6dc', '#e8b36b', '#cf5a4a', '#7c2443'],
  noise: ['#e9e6dc', '#b9a9d8', '#7a5fc0'],
  traffic: ['#7cc47f', '#f2d45c', '#e88a3c', '#c93a35'],
  service: ['#e08a72', '#eedd9a', '#6cc3a0', '#2380a8'],
} as const;

/** Little signs over buildings that need something. */
export const BADGE = { power: '#f5b301', water: '#2f8fe0', road: '#5c6670', fire: '#e2472f', empty: '#8b7f73', sign: '#fffdf6' } as const;

/** Washes laid over a building's own wall and roof colours, so no two streets match exactly. */
export const WALL_PAINTS = ['#ffffff', '#ffffff', '#fbeed6', '#f6dcc4', '#e3ecdc', '#dbe6ee', '#f4e0dc', '#efe9e2', '#e9d9c2'] as const;

/** Light and backdrop at one time of day. */
export interface SkyLook {
  sun: string;
  sunPower: number;
  fillSky: string;
  fillGround: string;
  fillPower: number;
  /** The dome overhead, the glow at the horizon, and the table the diorama stands on. */
  zenith: string;
  horizon: string;
  table: string;
  environment: number;
  exposure: number;
}

export type SkyName = 'night' | 'dawn' | 'golden' | 'day' | 'dusk';
export const SKY: Record<SkyName, SkyLook> = {
  day: {
    sun: '#fff1dc', sunPower: 3.0, fillSky: '#cfe0f4', fillGround: '#c2b79a', fillPower: 1.55,
    zenith: '#7fb6e6', horizon: '#e4eef2', table: '#d5e2e0', environment: 0.55, exposure: 0.84,
  },
  golden: {
    sun: '#ffc98f', sunPower: 3.1, fillSky: '#c3c6ec', fillGround: '#b09874', fillPower: 1.05,
    zenith: '#8aa9dc', horizon: '#ffdcb4', table: '#ecd3b8', environment: 0.45, exposure: 0.86,
  },
  dawn: {
    sun: '#ffbf9c', sunPower: 2.7, fillSky: '#bdc2ee', fillGround: '#a8959c', fillPower: 1.75,
    zenith: '#7690cf', horizon: '#ffcdbb', table: '#c9b9c4', environment: 0.4, exposure: 0.92,
  },
  dusk: {
    sun: '#ffa283', sunPower: 2.6, fillSky: '#a9aee8', fillGround: '#8f82a6', fillPower: 1.9,
    zenith: '#46549a', horizon: '#e8a59c', table: '#8d83ab', environment: 0.36, exposure: 0.95,
  },
  night: {
    sun: '#c2cff2', sunPower: 1.5, fillSky: '#a3b2de', fillGround: '#6a7093', fillPower: 1.75,
    zenith: '#141d42', horizon: '#33406f', table: '#262f58', environment: 0.3, exposure: 1.0,
  },
};

/** The tint each kind of weather gives the sky, before it takes on the brightness of the hour. */
export const WEATHER_TINT = { clear: '#ffffff', cloudy: '#dfe6ee', rain: '#c3d0de', snow: '#e9eff7', fog: '#e6e6e4' } as const;

/** Grass in its light and dark patches through the year. */
export const SEASON_GRASS = {
  spring: { grass: '#86bd52', light: '#a6d067', dark: '#6aa844' },
  summer: { grass: '#8cb65a', light: '#a3c56a', dark: '#74a44e' },
  autumn: { grass: '#a9a650', light: '#c3b45e', dark: '#8f9a4a' },
  winter: { grass: '#98a46c', light: '#adb27e', dark: '#839460' },
} as const;
