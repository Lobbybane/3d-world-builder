/** What the player has switched on. All of it can change at any time. */
export const TIMES = ['auto', 'dawn', 'day', 'dusk', 'night'] as const;
export const WEATHERS = ['auto', 'clear', 'cloudy', 'rain', 'snow', 'fog'] as const;
export const SEASONS = ['auto', 'spring', 'summer', 'autumn', 'winter'] as const;

export interface Settings {
  money: 'unlimited' | 'budget';
  demand: 'real' | 'high';
  /** Whether buildings need power and water. */
  utilities: boolean;
  pollution: boolean;
  crime: boolean;
  fire: boolean;
  time: (typeof TIMES)[number];
  weather: (typeof WEATHERS)[number];
  season: (typeof SEASONS)[number];
}

export const DEFAULT_SETTINGS: Settings = {
  money: 'unlimited', demand: 'real', utilities: true, pollution: true, crime: true, fire: true,
  time: 'auto', weather: 'auto', season: 'auto',
};
