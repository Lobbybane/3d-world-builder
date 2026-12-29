/** Strength and size of smoke, fire, lamplight and rides. For show only. */
import type { BuildingGroup } from './buildings.ts';
import { PALETTE } from './palette.ts';

export const SMOKE = {
  /** Most puffs in the air, puffs per chimney, and how many chimneys are drawn. */
  most: 2000, each: 13, chimneys: 110,
  /** Seconds a puff lives, metres it climbs, and how far the wind carries it for each metre up. */
  life: 7.5, rise: 21, wind: [0.42, 0.16],
  /** Anything wider than this on a roof is a tank or a dome, not a chimney. */
  widest: 1.4,
} as const;

/** Where lamplight falls: radius in metres and strength. */
export const STREET_LAMP = { radius: 14, strength: 0.95, color: PALETTE.lamp, out: 2.6 } as const;
export const BUILDING_LIGHT: Partial<Record<BuildingGroup, { radius: number; strength: number; color: string; whole?: boolean }>> = {
  homes: { radius: 6, strength: 0.2, color: PALETTE.windowWarm },
  shops: { radius: 9.5, strength: 0.55, color: PALETTE.shopLight },
  industry: { radius: 9, strength: 0.26, color: PALETTE.yardLight },
  fire: { radius: 9, strength: 0.45, color: PALETTE.shopLight },
  police: { radius: 9, strength: 0.45, color: PALETTE.signLight },
  health: { radius: 9, strength: 0.45, color: PALETTE.windowCool },
  education: { radius: 8, strength: 0.32, color: PALETTE.shopLight },
  transport: { radius: 10, strength: 0.5, color: PALETTE.shopLight },
  parks: { radius: 9, strength: 0.24, color: PALETTE.lamp, whole: true },
  leisure: { radius: 12, strength: 0.48, color: PALETTE.shopLight, whole: true },
  landmarks: { radius: 13, strength: 0.6, color: PALETTE.lamp, whole: true },
};
export const FIRE_LIGHT = { radius: 20, strength: 0.6, color: PALETTE.flame } as const;

export const RIDES = {
  /** Coaster speeds in metres a second, and seconds spent in the station. */
  slow: 2.4, lift: 4.2, wait: 6,
  drop: { climb: 9, hang: 1.6, fall: 1.7, rest: 5 },
} as const;
