/** Photo mode: hides everything but the city, frees the camera and saves pictures. */
import type { CityView } from '../render/cityView.ts';
import { TIMES, WEATHERS, type Settings } from '../sim/settings.ts';
import { giveFile } from './cities.ts';
import { button, el } from './dom.ts';

interface Host {
  name(): string;
  settings(): Settings;
  change(change: Partial<Settings>): void;
  onShutter(): void;
  onLeave(): void;
}

export class PhotoMode {
  private readonly view: CityView;
  private readonly host: Host;
  private readonly bar: HTMLElement;
  private readonly time = choose('Time of day', 'photo-time', TIMES, (v) => this.host.change({ time: v }));
  private readonly weather = choose('Weather', 'photo-weather', WEATHERS, (v) => this.host.change({ weather: v }));
  private readonly flash = el('div', { class: 'flash', attr: { 'aria-hidden': 'true' } });
  private before: Pick<Settings, 'time' | 'weather'> | null = null;
  private saving = false;

  constructor(parent: HTMLElement, view: CityView, host: Host) {
    this.view = view;
    this.host = host;
    this.bar = el(
      'div',
      { class: 'photo-bar panel', attr: { role: 'group', 'aria-label': 'Photo mode' } },
      button({ class: 'solid', data: { testid: 'take-photo' }, attr: { 'aria-keyshortcuts': 'Enter' }, on: { click: () => void this.take() } }, 'Save picture ', el('kbd', { text: 'Enter' })),
      this.time.label,
      this.weather.label,
      button({ class: 'outlined', data: { testid: 'hide-bar' }, attr: { 'aria-keyshortcuts': 'H' }, on: { click: () => this.toggleBar() } }, 'Hide this bar ', el('kbd', { text: 'H' })),
      button({ class: 'outlined', data: { testid: 'leave-photo' }, attr: { 'aria-keyshortcuts': 'Escape' }, on: { click: () => this.leave() } }, 'Done ', el('kbd', { text: 'Esc' })),
    );
    this.bar.hidden = true;
    parent.append(this.bar, this.flash);
  }

  get on(): boolean {
    return this.before !== null;
  }

  enter(): void {
    const { time, weather } = this.host.settings();
    this.before = { time, weather };
    this.time.select.value = time;
    this.weather.select.value = weather;
    document.body.classList.add('photo');
    this.bar.hidden = false;
    this.view.setPhoto(true);
  }

  leave(): void {
    if (!this.before) return;
    this.host.change(this.before);
    this.before = null;
    document.body.classList.remove('photo');
    this.bar.hidden = true;
    this.view.setPhoto(false);
    this.host.onLeave();
  }

  toggleBar(): void {
    this.bar.hidden = !this.bar.hidden;
  }

  /** Handles a key press; returns whether it meant something. */
  key(e: KeyboardEvent): boolean {
    if (e.code === 'Escape' || e.code === 'KeyP') this.leave();
    else if (e.code === 'KeyH') this.toggleBar();
    else if (e.code === 'Enter' && !(e.target instanceof HTMLButtonElement)) void this.take();
    else return false;
    return true;
  }

  async take(): Promise<void> {
    if (this.saving) return;
    this.saving = true;
    this.host.onShutter();
    const picture = await this.view.picture();
    if (picture) await giveFile(picture, `${this.host.name()} ${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`);
    this.flash.classList.remove('go');
    void this.flash.offsetWidth;
    this.flash.classList.add('go');
    this.saving = false;
  }
}

function choose<T extends string>(name: string, id: string, values: readonly T[], set: (v: T) => void): { label: HTMLElement; select: HTMLSelectElement } {
  const select = el('select', { data: { testid: id } }, ...values.map((v) => el('option', { text: v === 'auto' ? 'Changes' : v[0].toUpperCase() + v.slice(1), attr: { value: v } })));
  select.addEventListener('change', () => set(select.value as T));
  return { label: el('label', { class: 'pick' }, el('span', { class: 'soft', text: name }), select), select };
}
