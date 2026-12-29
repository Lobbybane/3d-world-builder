/** Timing and strength of the day, the weather and the seasons. For show: none of it changes the city. */
import type { SkyName } from './palette.ts';

/** Real seconds in a full day and night. */
export const DAY_SECONDS = 360;

/** Which look the sky has at which hour. Between them it blends. */
export const HOURS: readonly (readonly [hour: number, look: SkyName])[] = [
  [0, 'night'], [5.2, 'night'], [6.3, 'dawn'], [7.6, 'golden'], [9.5, 'day'], [16.6, 'day'], [18.3, 'golden'], [19.5, 'dusk'], [20.9, 'night'], [24, 'night'],
];
/** Hours that the settings can hold the sky at. */
export const FIXED_HOURS = { dawn: 6.7, day: 12.9, dusk: 19.2, night: 23 } as const;
export const START_HOUR = 9;
/** The sun is up between these; the moon takes over outside them. */
export const SUNRISE = 5.7;
export const SUNSET = 20.2;

export type WeatherName = 'clear' | 'cloudy' | 'rain' | 'snow' | 'fog';
export type SeasonName = 'spring' | 'summer' | 'autumn' | 'winter';

export interface WeatherLook {
  /** Share of the clouds that are out. */
  cover: number;
  /** Direct light and sky light, against a clear day. */
  sun: number;
  fill: number;
  /** How far the sky takes on the weather's own tint. */
  grey: number;
  /** Darkness of cast shadows. */
  shadow: number;
  /** Strength of drifting cloud shadows. */
  dapple: number;
  rain: number;
  snow: number;
  fog: number;
  /** How early the windows light up. */
  gloom: number;
  wind: number;
}

export const WEATHER: Record<WeatherName, WeatherLook> = {
  clear: { cover: 0.35, sun: 1, fill: 1, grey: 0, shadow: 1, dapple: 0.24, rain: 0, snow: 0, fog: 0, gloom: 0, wind: 1 },
  cloudy: { cover: 0.85, sun: 0.66, fill: 1.14, grey: 0.6, shadow: 0.72, dapple: 0.34, rain: 0, snow: 0, fog: 0, gloom: 0.1, wind: 1.5 },
  rain: { cover: 1, sun: 0.4, fill: 1.1, grey: 0.9, shadow: 0.5, dapple: 0.12, rain: 1, snow: 0, fog: 0.12, gloom: 0.6, wind: 2.2 },
  snow: { cover: 0.85, sun: 0.6, fill: 1.12, grey: 0.75, shadow: 0.6, dapple: 0.08, rain: 0, snow: 1, fog: 0.1, gloom: 0.4, wind: 0.8 },
  fog: { cover: 0.2, sun: 0.55, fill: 1.12, grey: 0.7, shadow: 0.45, dapple: 0, rain: 0, snow: 0, fog: 1, gloom: 0.5, wind: 0.4 },
};

/** Seconds a spell of changing weather lasts, and how likely each kind is by season. */
export const SPELL = [55, 130] as const;
export const CHANCES: Record<SeasonName, Partial<Record<WeatherName, number>>> = {
  spring: { clear: 5, cloudy: 3, rain: 3, fog: 1 },
  summer: { clear: 8, cloudy: 2, rain: 1.5 },
  autumn: { clear: 4, cloudy: 3, rain: 3, fog: 2 },
  winter: { clear: 3, cloudy: 2, snow: 5, fog: 1 },
};
/** Seconds for one kind of weather to turn into another. */
export const TURN = 7;

/** Seconds a season is shown for at least, so that a city at top speed does not flicker. */
export const SEASON_HOLD = 34;
export const SEASON_ORDER: readonly SeasonName[] = ['spring', 'summer', 'autumn', 'winter'];
/** Multiplies the models' leaf colours. */
export const FOLIAGE: Record<SeasonName, [number, number, number]> = {
  spring: [1.38, 1.25, 1.1], summer: [1.35, 1.12, 1.1], autumn: [2.5, 1.05, 0.7], winter: [1.45, 1.0, 1.15],
};
/** Seconds for snow to cover the ground and to melt, and for streets to get wet and dry. */
export const SNOW = { fall: 16, melt: 14, lying: 0.57, settle: 40 } as const;
export const WET = { fall: 5, dry: 20 } as const;
