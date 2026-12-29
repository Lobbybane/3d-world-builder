/** Decides what the city sounds like from where the camera is, and gives each action its sound. */
import { Sound, type Effect } from '../assets/sound.ts';
import { TILE } from '../config/scale.ts';
import type { CityView } from '../render/cityView.ts';
import type { Command } from '../sim/commands/index.ts';
import { el } from './dom.ts';

const EFFECTS: Partial<Record<Command['type'], Effect>> = { zone: 'zone', bulldoze: 'bulldoze' };

export class Soundscape {
  readonly sound = new Sound();
  private readonly view: CityView;
  private wait = 0;

  constructor(view: CityView) {
    this.view = view;
  }

  done(command: Command): void {
    if (command.type !== 'settings') this.sound.play(EFFECTS[command.type] ?? 'build');
  }

  update(dt: number): void {
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = 0.2;
    const { world, rig, atmosphere, cars } = this.view;
    const { look, night, season } = atmosphere;
    // 1 right down in the streets, 0 high above the map.
    const close = Math.min(1, Math.max(0, 1.12 - Math.log2(Math.max(60, rig.distance) / 60) / 4));
    let trees = 0;
    let fire = 0;
    const cx = Math.floor(rig.target.x / TILE);
    const cy = Math.floor(rig.target.z / TILE);
    for (let y = cy - 6; y <= cy + 6; y++) for (let x = cx - 6; x <= cx + 6; x++) if (world.inside(x, y) && world.trees[world.index(x, y)]) trees++;
    if (world.stats.burning)
      for (const b of world.buildings.values()) if (b.burning) fire = Math.max(fire, 1 - Math.hypot((b.x + b.w / 2) * TILE - rig.target.x, (b.y + b.h / 2) * TILE - rig.target.z) / 180);
    const traffic = Math.min(1, cars.near(rig.target.x, rig.target.z, 90 + rig.distance * 0.3) / 14);
    const calm = (1 - look.rain) * (1 - look.snow);
    const city = Math.min(1, world.stats.population / 4000);
    this.sound.setAmbience({
      birds: calm * (1 - night) * (season === 'winter' ? 0.15 : 1) * (0.25 + 0.75 * close) * Math.min(1, 0.25 + trees / 24),
      crickets: calm * night * (season === 'summer' ? 1 : season === 'winter' ? 0 : 0.35) * close,
      hum: city * (0.4 + 0.4 * (1 - close)),
      traffic: traffic * (0.25 + 0.75 * close),
      rain: look.rain,
      wind: Math.min(1, 0.15 + (1 - close) * 0.5 + look.snow * 0.4 + (look.wind - 1) * 0.12),
      fire: Math.max(0, fire) * close,
    });
  }

  /** Volume sliders for the settings panel. */
  controls(): HTMLElement[] {
    const slider = (key: 'effects' | 'background', name: string): HTMLElement => {
      const out = el('output', { text: `${Math.round(this.sound.volumes[key] * 100)}%` });
      const input = el('input', {
        attr: { type: 'range', min: '0', max: '100', step: '5', value: String(Math.round(this.sound.volumes[key] * 100)) }, data: { testid: `sound-${key}` },
        on: {
          input: () => {
            this.sound.setVolumes({ [key]: Number(input.value) / 100 });
            out.textContent = `${input.value}%`;
          },
          change: () => key === 'effects' && this.sound.play('build'),
        },
      });
      return el('label', { class: 'slider' }, el('span', { text: name }), input, out);
    };
    return [el('h3', { text: 'Sound' }), slider('effects', 'Effects'), slider('background', 'Background')];
  }
}
