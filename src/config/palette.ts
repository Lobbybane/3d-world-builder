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

  // Seasonal grass.
  grassSpring: '#7dbb4a',
  grassAutumn: '#a69a4a',
  grassWinter: '#8d9a62',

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

export const SKY: Record<'day' | 'golden' | 'dusk' | 'night', SkyLook> = {
  day: {
    sun: '#fff1dc', sunPower: 3.0, fillSky: '#cfe0f4', fillGround: '#c2b79a', fillPower: 1.55,
    zenith: '#7fb6e6', horizon: '#e4eef2', table: '#d5e2e0', environment: 0.55, exposure: 0.84,
  },
  golden: {
    sun: '#ffc98f', sunPower: 2.9, fillSky: '#c9c6e6', fillGround: '#a08a6a', fillPower: 0.85,
    zenith: '#8aa5d8', horizon: '#ffdcb4', table: '#ecd3b8', environment: 0.42, exposure: 0.86,
  },
  dusk: {
    sun: '#c79ad0', sunPower: 0.8, fillSky: '#8c93cf', fillGround: '#55507a', fillPower: 1.0,
    zenith: '#3f4c8c', horizon: '#d99aa0', table: '#77759f', environment: 0.34, exposure: 0.95,
  },
  night: {
    sun: '#9db8f2', sunPower: 0.75, fillSky: '#5570b8', fillGround: '#28325a', fillPower: 0.95,
    zenith: '#141d42', horizon: '#33406f', table: '#262f58', environment: 0.3, exposure: 1.0,
  },
};
