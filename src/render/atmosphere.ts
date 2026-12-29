/**
 * The hour, the weather and the season. It blends smoothly from one to the next and hands the
 * result to the light, the shared material, the clouds and the rain. It only changes how the city
 * looks.
 */
import { Color, MathUtils, Vector3 } from 'three';
import { sceneUniforms } from '../assets/material.ts';
import { SEASON_GRASS, SKY, WEATHER_TINT, type SkyName } from '../config/palette.ts';
import {
  CHANCES, DAY_SECONDS, FIXED_HOURS, FOLIAGE, HOURS, SEASON_HOLD, SEASON_ORDER, SNOW, SPELL, START_HOUR, SUNRISE, SUNSET, TURN, WEATHER, WET,
  type SeasonName, type WeatherLook, type WeatherName,
} from '../config/sky.ts';
import type { World } from '../sim/world.ts';
import { skyState, type Backdrop, type SkyState } from './backdrop.ts';
import { waterUniforms } from './terrain.ts';

const LOOKS = Object.fromEntries(Object.entries(SKY).map(([k, look]) => [k, skyState(look)])) as Record<SkyName, SkyState>;
const TINTS = Object.fromEntries(Object.entries(WEATHER_TINT).map(([k, c]) => [k, new Color(c)])) as Record<WeatherName, Color>;
const GRASS = Object.fromEntries(
  Object.entries(SEASON_GRASS).map(([k, g]) => [k, { grass: new Color(g.grass), light: new Color(g.light), dark: new Color(g.dark) }]),
) as Record<SeasonName, { grass: Color; light: Color; dark: Color }>;

const COLORS = ['sun', 'fillSky', 'fillGround', 'zenith', 'horizon', 'table'] as const;
const NUMBERS = ['sunPower', 'fillPower', 'environment', 'exposure'] as const;

function blend(out: SkyState, a: SkyState, b: SkyState, t: number): void {
  for (const k of COLORS) out[k].lerpColors(a[k], b[k], t);
  for (const k of NUMBERS) out[k] = MathUtils.lerp(a[k], b[k], t);
}
const luminance = (c: Color): number => c.r * 0.25 + c.g * 0.6 + c.b * 0.15;
/** Moves a value towards another at a steady rate. */
const step = (from: number, to: number, by: number): number => (from < to ? Math.min(to, from + by) : Math.max(to, from - by));

/** Season by the calendar. The year starts on 1 March. */
export const seasonAt = (tick: number, year = 360): SeasonName => SEASON_ORDER[Math.floor(((tick % year) / year) * 4)];

export class Atmosphere {
  hour = START_HOUR;
  weather: WeatherName = 'clear';
  season: SeasonName = 'spring';
  /** The weather as it looks now, on its way from one kind to the next. */
  readonly look: WeatherLook = { ...WEATHER.clear };
  /** Snow on the ground, 0 to 1. */
  snow = 0;
  /** 1 at night. */
  night = 0;
  onSeason: (season: SeasonName, atOnce: boolean) => void = () => {};
  private readonly backdrop: Backdrop;
  private readonly sky = skyState(SKY.day);
  private readonly tint = new Color(1, 1, 1);
  private readonly reflected = new Color(-1, -1, -1);
  private spell: number = SPELL[1];
  private held = 1e9;
  private wet = 0;
  private started = false;

  constructor(backdrop: Backdrop) {
    this.backdrop = backdrop;
  }

  /** Starts again, skipping straight to whatever the settings ask for. */
  reset(): void {
    this.started = false;
    this.hour = START_HOUR;
    this.weather = 'clear';
    this.spell = SPELL[1];
    this.held = 1e9;
    this.snow = this.wet = 0;
  }

  private nextWeather(): WeatherName {
    const list = Object.entries(CHANCES[this.season]).filter(([k]) => k !== this.weather || k === 'clear') as [WeatherName, number][];
    let left = Math.random() * list.reduce((n, [, w]) => n + w, 0);
    for (const [name, weight] of list) if ((left -= weight) <= 0) return name;
    return 'clear';
  }

  /** `dt` is real seconds, and 0 while the city is paused. `quick` seconds are used for what the player has just picked. */
  update(world: World, dt: number, quick: number): void {
    const { settings } = world;
    const first = !this.started;
    this.started = true;

    // The hour.
    if (settings.time === 'auto') this.hour = (this.hour + (dt * 24) / DAY_SECONDS) % 24;
    else {
      const aim = FIXED_HOURS[settings.time];
      const away = ((aim - this.hour + 36) % 24) - 12;
      this.hour = first ? aim : (this.hour + Math.sign(away) * Math.min(Math.abs(away), quick * 7) + 24) % 24;
    }

    // The season follows the calendar, one at a time and never too fast to enjoy.
    this.held += dt;
    const calendar = seasonAt(world.tick);
    let season = this.season;
    if (settings.season !== 'auto') season = settings.season;
    else if (first) season = calendar;
    else if (calendar !== this.season && this.held >= SEASON_HOLD) season = SEASON_ORDER[(SEASON_ORDER.indexOf(this.season) + 1) % 4];
    const turned = season !== this.season;
    if (turned || first) {
      this.season = season;
      this.held = 0;
      this.onSeason(season, first);
      // Weather that cannot happen in the new season ends soon.
      if (settings.weather === 'auto' && !(this.weather in CHANCES[season])) this.spell = 0;
    }

    // The weather.
    if (settings.weather !== 'auto') this.weather = settings.weather;
    else {
      this.spell -= dt;
      if (this.spell <= 0) {
        this.weather = this.nextWeather();
        this.spell = SPELL[0] + Math.random() * (SPELL[1] - SPELL[0]);
      }
    }
    const turn = first ? 1 : 1 - Math.exp((-3 * quick) / TURN);
    const aim = WEATHER[this.weather];
    for (const k of Object.keys(aim) as (keyof WeatherLook)[]) this.look[k] += (aim[k] - this.look[k]) * turn;
    this.tint.lerp(TINTS[this.weather], turn);

    const falling = this.weather === 'snow';
    const lying = falling ? 1 : this.season === 'winter' && this.weather !== 'rain' ? SNOW.lying : 0;
    this.snow = first ? lying : step(this.snow, lying, quick / (falling ? SNOW.fall : lying > 0 ? SNOW.settle : SNOW.melt));
    const wet = Math.max(this.look.rain, this.look.fog * 0.25);
    this.wet = first ? wet : step(this.wet, wet, quick / (wet > this.wet ? WET.fall : WET.dry));

    this.paint(first ? 1 : 1 - Math.exp(-quick * 0.9), quick);
  }

  private paint(turn: number, dt: number): void {
    const { hour, look, sky } = this;
    let k = 1;
    while (HOURS[k][0] < hour) k++;
    const [from, a] = HOURS[k - 1];
    const [to, b] = HOURS[k];
    blend(sky, LOOKS[a], LOOKS[b], MathUtils.smoothstep(hour, from, to));

    // Weather greys the sky without changing how bright the hour is.
    const mix = new Color();
    for (const c of ['zenith', 'horizon', 'table', 'fillSky', 'sun'] as const) {
      const l = luminance(sky[c]) / Math.max(0.01, luminance(this.tint));
      mix.copy(this.tint).multiplyScalar(l * (c === 'zenith' ? 1.12 : c === 'horizon' ? 0.92 : 1));
      sky[c].lerp(mix, look.grey * (c === 'sun' ? 0.6 : c === 'table' ? 0.7 : 0.85));
    }
    sky.sunPower *= look.sun;
    sky.fillPower *= look.fill;

    // The sun crosses the sky; the moon hangs still. Each fades out before the other takes over.
    const day = hour > SUNRISE && hour < SUNSET;
    const part = (hour - SUNRISE) / (SUNSET - SUNRISE);
    const edge = Math.min(Math.abs(hour - SUNRISE), Math.abs(hour - SUNSET));
    sky.sunPower *= MathUtils.smoothstep(edge, 0, 0.55);
    const azimuth = 2.64 + (day ? (part - 0.5) * 1.7 : 0.35);
    const height = day ? 0.2 + 0.66 * Math.sin(Math.PI * part) : 0.78;
    this.backdrop.direction.set(Math.cos(azimuth) * Math.cos(height), Math.sin(height), Math.sin(azimuth) * Math.cos(height));

    const dark = Math.max(1 - MathUtils.smoothstep(hour, 5.4, 7.2), MathUtils.smoothstep(hour, 18.4, 20.2));
    this.night = dark;
    this.backdrop.apply(sky, dark * dark * (1 - look.grey), look.shadow);

    const u = sceneUniforms;
    u.uNight.value = Math.max(dark, look.gloom * 0.55);
    u.uSnow.value = this.snow;
    u.uWet.value = this.wet * (1 - this.snow * 0.8);
    u.uCloud.value = look.dapple * (1 - dark * 0.7);
    u.uCloudDrift.value.x -= dt * 5.5 * look.wind;
    u.uCloudDrift.value.y -= dt * 2.2 * look.wind;
    u.uWind.value += dt * (0.45 + look.wind * 0.75);
    u.uFog.value = look.fog;
    // The mist is mixed in after tone mapping, so it needs the colour as shown on screen.
    u.uFogColor.value.copy(sky.horizon).lerp(sky.table, 0.35).convertLinearToSRGB();
    waterUniforms.uRain.value = look.rain;
    const grass = GRASS[this.season];
    u.uGrass.value.lerp(grass.grass, turn);
    u.uGrassLight.value.lerp(grass.light, turn);
    u.uGrassDark.value.lerp(grass.dark, turn);
    const [r, g, l] = FOLIAGE[this.season];
    u.uFoliage.value.lerp(new Color(r, g, l), turn);

    // New reflections only once the sky has clearly changed.
    const now = mix.copy(sky.zenith).add(sky.horizon);
    if (Math.abs(now.r - this.reflected.r) + Math.abs(now.g - this.reflected.g) + Math.abs(now.b - this.reflected.b) > 0.09) {
      this.reflected.copy(now);
      this.backdrop.refreshReflections();
    }
  }

  /** Colour of the light on clouds and rain. */
  lightOn(out: Color): Color {
    return out.copy(this.sky.horizon).lerp(this.sky.sun, 0.25);
  }

  get sunDirection(): Vector3 {
    return this.backdrop.direction;
  }
}
