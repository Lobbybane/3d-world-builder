/** Population, date, demand, speed and money, always in view. */
import { SPEEDS } from '../config/balance.ts';
import { ZONE_COLORS } from '../config/palette.ts';
import type { World } from '../sim/world.ts';
import type { Clock } from './clock.ts';
import { button, el, rove } from './dom.ts';
import { count, date, money, signed } from './words.ts';

export interface TopBarActions {
  budget(): void;
  overlays(): void;
  settings(): void;
  photo?(): void;
  menu?(): void;
}

const DEMAND = ['', 'Homes', 'Shops', 'Industry'] as const;

export class TopBar {
  private readonly people = el('strong', { data: { testid: 'population' } });
  private readonly mood = el('span', { class: 'soft' });
  private readonly day = el('span', { data: { testid: 'date' } });
  private readonly cash = el('strong', { data: { testid: 'money' } });
  private readonly change = el('span', { class: 'soft' });
  private readonly cashButton: HTMLButtonElement;
  private readonly bars: { up: HTMLElement; meter: HTMLElement }[] = [];
  private readonly speeds: HTMLButtonElement[];
  readonly buttons: Record<'overlays' | 'settings', HTMLButtonElement>;
  private readonly clock: Clock;

  constructor(parent: HTMLElement, clock: Clock, actions: TopBarActions) {
    this.clock = clock;
    const demand = el('div', { class: 'demand', attr: { role: 'group', 'aria-label': 'Demand' } });
    for (let z = 1; z <= 3; z++) {
      const up = el('i');
      up.style.background = ZONE_COLORS[z];
      const meter = el('span', { class: 'demand-bar', attr: { role: 'meter', 'aria-label': DEMAND[z], 'aria-valuemin': '-100', 'aria-valuemax': '100' }, data: { testid: `demand-${z}` } }, up);
      this.bars.push({ up, meter });
      demand.append(el('div', {}, meter, el('small', { text: DEMAND[z] })));
    }
    const names = ['Pause', 'Normal speed', 'Double speed', 'Four times speed'];
    const marks = ['❚❚', '▶', '▶▶', '▶▶▶'];
    this.speeds = SPEEDS.map((s, k) =>
      button({ class: 'speed', title: s === 0 ? 'Pause (Space)' : names[k], attr: { 'aria-label': names[k], 'aria-pressed': 'false' }, data: { testid: `speed-${s}` }, on: { click: () => clock.set(s) } }, marks[k]),
    );
    const speeds = el('div', { class: 'speeds', attr: { role: 'toolbar', 'aria-label': 'Speed' } }, ...this.speeds);
    rove(speeds);
    this.cashButton = button({ class: 'cash', title: 'Budget', data: { testid: 'open-budget' }, on: { click: actions.budget } }, this.cash, this.change);
    const plain = (text: string, title: string, id: string, run: () => void): HTMLButtonElement => button({ class: 'top-button', title, data: { testid: id }, on: { click: run } }, text);
    this.buttons = { overlays: plain('Maps', 'Map overlays (O)', 'open-overlays', actions.overlays), settings: plain('Settings', 'City settings', 'open-settings', actions.settings) };
    parent.append(
      el(
        'header',
        { class: 'top-bar panel', attr: { 'aria-label': 'City' } },
        el('div', { class: 'stat' }, el('span', { class: 'soft', text: 'People' }), el('div', {}, this.people, ' ', this.mood)),
        demand,
        this.cashButton,
        el('div', { class: 'stat date' }, this.day, speeds),
        el('div', { class: 'top-buttons' }, this.buttons.overlays, this.buttons.settings, actions.photo ? plain('Photo', 'Photo mode (P)', 'open-photo', actions.photo) : null, actions.menu ? plain('Menu', 'Save, load and new city', 'open-menu', actions.menu) : null),
      ),
    );
    clock.onChange = () => this.drawSpeed();
    this.drawSpeed();
  }

  private drawSpeed(): void {
    this.speeds.forEach((b, k) => (b.ariaPressed = String(SPEEDS[k] === this.clock.speed)));
  }

  update(world: World): void {
    const { stats, demand } = world;
    this.people.textContent = count(stats.population);
    this.mood.textContent = stats.population > 0 ? `${stats.happiness}% happy` : '';
    this.day.textContent = date(world.tick);
    this.bars.forEach(({ up, meter }, k) => {
      const d = demand[k + 1];
      up.style.height = `${Math.abs(d) / 2}%`;
      up.style.bottom = d >= 0 ? '50%' : `${50 - Math.abs(d) / 2}%`;
      up.style.opacity = d >= 0 ? '1' : '0.45';
      meter.setAttribute('aria-valuenow', String(d));
      meter.title = `${DEMAND[k + 1]}: ${d > 60 ? 'wanted badly' : d > 15 ? 'wanted' : d > -15 ? 'in balance' : 'too many'}`;
    });
    const budget = world.settings.money === 'budget';
    this.cashButton.hidden = !budget;
    if (budget) {
      const last = world.history.at(-1);
      this.cash.textContent = money(world.money);
      this.cash.classList.toggle('bad-text', world.money < 0);
      this.change.textContent = last ? `${signed(last.income - last.spending)} a month` : 'Budget';
    }
  }
}
