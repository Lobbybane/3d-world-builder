/** The main menu: new city, saved cities, files and help. A dialog with one page at a time. */
import { DEFAULT_MAP_SIZE, MAP_SIZES } from '../config/terrain.ts';
import { SaveError } from '../save/snapshot.ts';
import { SLOTS, type Card, type SlotKey } from '../save/store.ts';
import { seedFromText } from '../sim/rng.ts';
import { DEFAULT_SETTINGS, type Settings } from '../sim/settings.ts';
import { createWorld } from '../sim/terrain.ts';
import { TERRAIN_TYPES, type TerrainType, type World } from '../sim/world.ts';
import type { Cities } from './cities.ts';
import { button, el } from './dom.ts';
import { drawMap } from './mapPreview.ts';
import { cityName } from './names.ts';
import { settingRows } from './settingsPanel.ts';
import { count, date } from './words.ts';

const LAND: Record<TerrainType, string> = { flat: 'Plains', hills: 'Hills', islands: 'Islands', river: 'River' };
const SIZES: Record<number, string> = { 48: 'Small', 64: 'Medium', 96: 'Large', 128: 'Huge' };

export interface MenuHost {
  /** Opens a new city, which replaces the one on the table. */
  found(world: World, name: string): void;
  onToggle(open: boolean): void;
}

export class Menu {
  private readonly dialog = el('dialog', { class: 'menu', attr: { 'aria-labelledby': 'menu-title' }, data: { testid: 'menu' } });
  private readonly note = el('p', { class: 'menu-note', attr: { role: 'status' } });
  private readonly file = el('input', { attr: { type: 'file', accept: '.json,application/json', 'aria-label': 'City file' }, data: { testid: 'city-file' } });
  private readonly cities: Cities;
  private readonly host: MenuHost;
  /** The start page before the first city has been chosen. */
  private starting = false;
  private seed = freshSeed();

  constructor(parent: HTMLElement, cities: Cities, host: MenuHost) {
    this.cities = cities;
    this.host = host;
    this.file.hidden = true;
    this.file.addEventListener('change', () => {
      const [file] = this.file.files ?? [];
      this.file.value = '';
      if (file) this.leaving(() => this.attempt(() => this.cities.openFile(file)));
    });
    this.dialog.addEventListener('close', () => {
      this.starting = false;
      this.host.onToggle(false);
    });
    parent.append(this.dialog);
  }

  get open(): boolean {
    return this.dialog.open;
  }

  show(starting = false): void {
    this.starting = starting;
    this.home();
    if (this.dialog.open) return;
    this.dialog.showModal();
    this.host.onToggle(true);
  }

  close(): void {
    this.dialog.close();
  }

  private page(id: string, title: string, back: (() => void) | null, ...body: (HTMLElement | null)[]): void {
    this.note.textContent = '';
    this.dialog.dataset['page'] = id;
    const heading = el('h1', { text: title, attr: { id: 'menu-title', tabindex: '-1' } });
    this.dialog.replaceChildren(
      el('header', {}, back ? button({ class: 'outlined', data: { testid: 'menu-back' }, on: { click: back } }, '‹ Back') : null, heading),
      el('div', { class: 'menu-body' }, ...body),
      this.note,
      this.file,
    );
    this.dialog.scrollTop = 0;
    (this.dialog.querySelector<HTMLElement>('[autofocus]') ?? heading).focus();
  }

  private item(id: string, text: string, about: string, run: () => void, main = false): HTMLButtonElement {
    return button({ class: `menu-item${main ? ' solid' : ''}`, data: { testid: `menu-${id}` }, attr: main ? { autofocus: '' } : {}, on: { click: run } }, el('strong', { text }), el('small', { text: about }));
  }

  private home(): void {
    const { name } = this.cities;
    const carryOn = !this.starting || this.cities.resumed;
    this.page(
      'home', this.starting ? 'Tabletop City' : name, null,
      carryOn ? this.item('continue', this.starting ? 'Continue' : 'Back to the city', this.starting ? name : 'Esc does the same', () => this.close(), true) : null,
      this.item('new', 'New city', 'Choose the land and the rules', () => this.newCity(), !carryOn),
      this.item('saves', 'Saved cities', this.starting ? 'Open one of your three slots' : 'Save to a slot or open another city', () => void this.saves()),
      this.item('import', 'Open a city file', 'From a file you downloaded before', () => this.file.click()),
      this.starting && !this.cities.resumed ? null : this.item('export', 'Download this city', 'A file to keep, or to give to a friend', () => void this.cities.download().then((given) => { this.note.textContent = given ? 'Downloaded' : 'The file was not saved'; })),
      this.item('help', 'How to play', 'Controls, and what makes a city grow', () => this.help()),
    );
  }

  /** Runs something that replaces the city, asking first if that would lose work. */
  private leaving(go: () => void): void {
    if (!this.cities.unsaved) return go();
    this.page(
      'leaving', `Keep ${this.cities.name}?`, () => this.home(),
      el('p', { text: 'This city has changes that are not in a slot or a file. Opening another one replaces it.' }),
      el(
        'div', { class: 'row' },
        button({ class: 'solid', data: { testid: 'keep-first' }, attr: { autofocus: '' }, on: { click: () => void this.saves() } }, 'Save it first'),
        button({ class: 'outlined', data: { testid: 'let-go' }, on: { click: go } }, 'Go on without saving'),
      ),
    );
  }

  private async attempt(work: () => Promise<void>): Promise<void> {
    try {
      await work();
      this.close();
    } catch (problem) {
      this.home();
      this.note.textContent = problem instanceof SaveError ? problem.message : 'That did not work. The city could not be opened';
    }
  }

  private newCity(): void {
    let terrain: TerrainType = 'river';
    let size: number = DEFAULT_MAP_SIZE;
    const settings: Settings = { ...DEFAULT_SETTINGS };
    const name = el('input', { attr: { type: 'text', id: 'city-name', maxlength: '40', autocomplete: 'off' }, data: { testid: 'city-name' } });
    const seed = el('input', { attr: { type: 'text', id: 'city-seed', maxlength: '40', autocomplete: 'off', spellcheck: 'false' }, data: { testid: 'city-seed' } });
    let named = false;
    const maps = new Map<TerrainType, HTMLCanvasElement>();
    const make = (type: TerrainType): World => createWorld({ width: size, height: size, seed: seedFromText(seed.value.trim() || '1'), terrain: type });
    const draw = (): void => {
      for (const [type, canvas] of maps) drawMap(canvas, make(type));
      if (!named) name.value = cityName(seedFromText(seed.value.trim() || '1'));
    };
    name.addEventListener('input', () => (named = name.value.trim() !== ''));
    let wait = 0;
    seed.addEventListener('input', () => {
      clearTimeout(wait);
      wait = window.setTimeout(draw, 250);
    });
    const roll = (): void => {
      this.seed = freshSeed();
      seed.value = this.seed;
      draw();
    };
    const cards = TERRAIN_TYPES.map((type) => {
      const canvas = el('canvas', { attr: { 'aria-hidden': 'true' } });
      maps.set(type, canvas);
      const input = el('input', { attr: { type: 'radio', name: 'terrain', value: type }, data: { testid: `terrain-${type}` }, on: { change: () => (terrain = type) } });
      input.checked = type === terrain;
      return el('label', { class: 'land-card' }, input, el('span', {}, canvas, LAND[type]));
    });
    const sizes = MAP_SIZES.map((n) => {
      const input = el('input', { attr: { type: 'radio', name: 'size', value: String(n) }, data: { testid: `size-${n}` }, on: { change: () => { size = n; draw(); } } });
      input.checked = n === size;
      return el('label', {}, input, el('span', { text: `${SIZES[n]} ${n} × ${n}` }));
    });
    const set = (change: Partial<Settings>): void => void Object.assign(settings, change);
    const start = (): void => {
      const world = make(terrain);
      Object.assign(world.settings, settings);
      this.host.found(world, name.value.trim() || cityName(world.seed));
      this.close();
    };
    const form = el(
      'form', { class: 'new-city', on: { submit: (e) => { e.preventDefault(); this.leaving(start); } } },
      el('fieldset', { class: 'setting' }, el('legend', { text: 'Land' }), el('div', { class: 'land-cards' }, ...cards)),
      el('div', { class: 'pair' },
        el('div', { class: 'setting' }, el('label', { text: 'Name', attr: { for: 'city-name' } }), name),
        el('div', { class: 'setting' }, el('label', { text: 'Seed', attr: { for: 'city-seed' } }), el('div', { class: 'with-button' }, seed, button({ class: 'outlined', data: { testid: 'roll-seed' }, on: { click: roll } }, 'New land'))),
      ),
      el('fieldset', { class: 'setting' }, el('legend', { text: 'Size' }), el('div', { class: 'segments' }, ...sizes)),
      el('details', {},
        el('summary', { text: 'Rules and weather', data: { testid: 'new-rules' } }),
        el('p', { class: 'soft', text: 'All of this can be changed later, at any time.' }),
        el('div', { class: 'pair' },
          el('div', {}, ...settingRows(() => settings, set, 'new', 'rules').rows),
          el('div', {}, ...settingRows(() => settings, set, 'new', 'looks').rows)),
      ),
      el('div', { class: 'form-end' }, (() => {
        const go = button({ class: 'solid big', data: { testid: 'start-city' }, attr: { autofocus: '' } }, 'Start building');
        go.type = 'submit';
        return go;
      })()),
    );
    seed.value = this.seed;
    this.page('new', 'New city', () => this.home(), form);
    draw();
  }

  private async saves(): Promise<void> {
    const cards = await this.cities.list();
    const name = el('input', { attr: { type: 'text', id: 'save-name', maxlength: '40', autocomplete: 'off' }, data: { testid: 'save-name' } });
    name.value = this.cities.name;
    name.addEventListener('input', () => (this.cities.name = name.value.trim() || this.cities.name));
    const canSave = !this.starting || this.cities.resumed;
    this.page(
      'saves', 'Saved cities', () => this.home(),
      canSave ? el('div', { class: 'setting' }, el('label', { text: 'Name of this city', attr: { for: 'save-name' } }), name) : null,
      el('ul', { class: 'slots' }, ...SLOTS.map((key, k) => this.slot(key, `Slot ${k + 1}`, cards.get(key), canSave)), cards.has('auto') ? this.slot('auto', 'Autosave', cards.get('auto'), false) : null),
    );
  }

  private slot(key: SlotKey, title: string, card: Card | undefined, canSave: boolean): HTMLElement {
    const save = async (): Promise<void> => {
      try {
        await this.cities.saveTo(key);
        await this.saves();
        this.note.textContent = `Saved in ${title.toLowerCase()}`;
      } catch {
        this.note.textContent = 'This browser does not allow saving here. Download the city as a file to keep it';
      }
    };
    const picture = el('img', { attr: { alt: '' } });
    if (card?.picture) picture.src = card.picture;
    return el(
      'li', { data: { testid: `slot-${key}` } },
      card ? picture : el('div', { class: 'no-picture' }),
      el('div', { class: 'slot-words' },
        el('strong', { text: card ? card.name : 'Empty' }),
        el('small', { text: card ? `${title}. ${count(card.population)} people, ${date(card.tick)}` : title }),
        card ? el('small', { text: `Saved ${new Date(card.savedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}` }) : null),
      el('div', { class: 'slot-buttons' },
        card ? button({ class: 'outlined', data: { testid: `open-${key}` }, attr: { 'aria-label': `Open ${card.name}` }, on: { click: () => this.leaving(() => void this.attempt(() => this.cities.openFrom(key))) } }, 'Open') : null,
        canSave ? button({ class: 'outlined', data: { testid: `save-${key}` }, attr: { 'aria-label': `Save to ${title.toLowerCase()}` }, on: { click: () => (card && card.name !== this.cities.name ? this.sure(`Replace ${card.name}?`, 'The city in this slot will be gone for good.', 'Replace it', save) : void save()) } }, card ? 'Save over' : 'Save here') : null,
        card && key !== 'auto' ? button({ class: 'outlined', data: { testid: `delete-${key}` }, attr: { 'aria-label': `Delete ${card.name}` }, on: { click: () => this.sure(`Delete ${card.name}?`, 'It will be gone for good.', 'Delete it', async () => { await this.cities.remove(key); await this.saves(); }) } }, 'Delete') : null),
    );
  }

  private sure(title: string, text: string, action: string, run: () => Promise<void>): void {
    this.page(
      'sure', title, null, el('p', { text }),
      el('div', { class: 'row' },
        button({ class: 'solid', data: { testid: 'sure-no' }, attr: { autofocus: '' }, on: { click: () => void this.saves() } }, 'Keep it'),
        button({ class: 'outlined bad-text', data: { testid: 'sure-yes' }, on: { click: () => void run() } }, action)),
    );
  }

  private help(): void {
    const keys = (rows: [string, string][]): HTMLElement => el('dl', { class: 'keys' }, ...rows.flatMap(([k, what]) => [el('dt', { text: k }), el('dd', { text: what })]));
    this.page(
      'help', 'How to play', () => this.home(),
      el('div', { class: 'pair' },
        el('div', {},
          el('h2', { text: 'A first street' }),
          el('ol', {}, ...[
            'Draw a road with Roads (1).',
            'Paint homes, shops and industry beside it with Zones (2).',
            'Put a power station and a water tower on the same road with Utilities (4).',
            'Wait a moment. Buildings go up by themselves, and grow as the area gets nicer.',
          ].map((text) => el('li', { text }))),
          el('h2', { text: 'Good to know' }),
          el('ul', {}, ...[
            'Click any building to see how it is doing and why. You can also lock it, so that it never changes.',
            'Industry is noisy and smoky: keep it away from homes.',
            'Parks, schools and clinics raise land value, and with it the size of the buildings.',
            'Maps (O) shows power, traffic, land value and more.',
            'There is no way to lose. Every rule can be switched in Settings.',
          ].map((text) => el('li', { text }))),
        ),
        el('div', {},
          el('h2', { text: 'Moving around' }),
          keys([['Drag', 'Move'], ['Wheel', 'Zoom to the pointer'], ['Right-drag', 'Turn and tilt'], ['W A S D', 'Move'], ['Q E', 'Turn']]),
          el('h2', { text: 'Building' }),
          keys([['1 to 9, 0', 'Tool groups'], ['X', 'Bulldoze'], ['R', 'Turn the building'], ['V', 'New paint'], ['Ctrl Z', 'Undo'], ['Esc', 'Put the tool down']]),
          el('h2', { text: 'City' }),
          keys([['Space', 'Pause'], ['O', 'Maps'], ['P', 'Photo mode'], ['F3', 'Drawing speed']]),
        ),
      ),
    );
  }
}

function freshSeed(): string {
  return String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000);
}
