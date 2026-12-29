/** The bottom toolbar: groups of tools, the open group's tools, and the active tool's options. */
import { button, el, icon, rove } from './dom.ts';
import type { ToolSet } from './toolSets.ts';
import { BULLDOZE, type Tool, type ToolController, type ToolOption } from './tools.ts';

const FEW = 6;

/** Long lists cover part of the map, so they fold away once a tool is picked. */
const isLong = (set: ToolSet): boolean => !set.ready && set.tools.length > FEW;

export class Toolbar {
  private readonly controller: ToolController;
  private readonly sets: ToolSet[];
  private readonly canvas: HTMLElement;
  private readonly tray = el('div', { class: 'tray panel' });
  private readonly options = el('div', { class: 'tool-options panel' });
  private readonly hint = el('p', { class: 'tool-hint' });
  private readonly cards = new Map<string, HTMLButtonElement>();
  private readonly setButtons = new Map<string, HTMLButtonElement>();
  private readonly bulldoze: HTMLButtonElement;
  private readonly undo: HTMLButtonElement;
  readonly root: HTMLElement;
  private open: ToolSet | null = null;
  /** Long lists fold away once something is picked, to leave the view clear. */
  private folded = false;
  /** Whether prices matter. */
  showCost: () => boolean = () => false;
  /** Last tool used in each group. */
  private readonly recent = new Map<string, Tool>();

  constructor(parent: HTMLElement, canvas: HTMLElement, controller: ToolController, sets: ToolSet[], onUndo: () => void) {
    this.controller = controller;
    this.sets = sets;
    this.canvas = canvas;
    const bar = el('div', { class: 'toolbar panel', attr: { role: 'toolbar', 'aria-label': 'Building tools' } });
    for (const set of sets) {
      const b = button(
        { class: 'tool-button', data: { testid: `set-${set.id}` }, attr: { 'aria-pressed': 'false', 'aria-keyshortcuts': set.key }, on: { click: (e) => this.toggleSet(set, e) } },
        icon(set.icon, 44),
        el('span', { text: set.name }),
        el('kbd', { text: set.key }),
      );
      this.setButtons.set(set.id, b);
      bar.append(b);
    }
    this.bulldoze = button(
      { class: 'tool-button', data: { testid: 'tool-bulldoze' }, attr: { 'aria-pressed': 'false', 'aria-keyshortcuts': 'X' }, on: { click: (e) => this.pickBulldoze(e) } },
      icon('bulldoze', 44),
      el('span', { text: 'Bulldoze' }),
      el('kbd', { text: 'X' }),
    );
    this.undo = button(
      { class: 'tool-button undo', data: { testid: 'undo' }, title: 'Undo (Ctrl+Z)', attr: { 'aria-disabled': 'true', 'aria-keyshortcuts': 'Control+Z' }, on: { click: () => this.undo.ariaDisabled !== 'true' && onUndo() } },
      el('span', { class: 'glyph', text: '↶', attr: { 'aria-hidden': 'true' } }),
      el('span', { text: 'Undo' }),
    );
    bar.append(el('div', { class: 'rule', attr: { role: 'separator', 'aria-orientation': 'vertical' } }), this.bulldoze, this.undo);
    rove(bar);
    this.tray.setAttribute('role', 'toolbar');
    rove(this.tray);
    this.tray.hidden = this.options.hidden = true;
    this.root = el('div', { class: 'tool-dock' }, el('div', { class: 'tray-row' }, this.tray, this.options), this.hint, bar);
    parent.append(this.root);
    controller.onChange = () => this.draw();
    this.draw();
  }

  setUndo(possible: boolean): void {
    this.undo.ariaDisabled = String(!possible);
  }

  private toggleSet(set: ToolSet, event?: MouseEvent): void {
    if (this.open === set) {
      if (!this.folded) return this.close();
      this.folded = false;
      this.controller.pick(null);
      return this.backToCanvas(event);
    }
    this.open = set;
    this.folded = false;
    const tool = set.ready ? set.tools[0] : isLong(set) ? null : (this.recent.get(set.id) ?? set.tools[0]);
    this.controller.pick(tool);
    this.backToCanvas(event);
  }

  private pickBulldoze(event?: MouseEvent): void {
    const on = this.controller.tool === BULLDOZE;
    this.open = null;
    this.controller.pick(on ? null : BULLDOZE);
    this.backToCanvas(event);
  }

  /** After a mouse click the keyboard goes back to the camera; keyboard users keep their place. */
  private backToCanvas(event?: MouseEvent): void {
    if (event && event.detail > 0) this.canvas.focus();
  }

  close(): void {
    this.open = null;
    this.controller.pick(null);
  }

  /** Handles a key press; returns whether it meant something. */
  key(event: KeyboardEvent): boolean {
    if (event.code === 'KeyX') {
      this.pickBulldoze();
      return true;
    }
    if (event.code === 'Escape') {
      if (this.controller.cancel()) return true;
      if (!this.open && !this.controller.tool) return false;
      this.close();
      return true;
    }
    const set = this.sets.find((s) => s.key === event.key);
    if (set) {
      if (this.open !== set || isLong(set)) this.toggleSet(set);
      else {
        const at = this.controller.tool ? set.tools.indexOf(this.controller.tool) : -1;
        this.choose(set, set.tools[(at + (event.shiftKey ? set.tools.length - 1 : 1)) % set.tools.length]);
      }
      return true;
    }
    const action = this.controller.tool?.actions?.find((a) => a.code === event.code);
    if (!action) return false;
    action.run();
    this.controller.refresh();
    return true;
  }

  private choose(set: ToolSet, tool: Tool): void {
    this.recent.set(set.id, tool);
    this.folded = isLong(set);
    this.controller.pick(tool);
  }

  private draw(): void {
    const { tool } = this.controller;
    for (const [id, b] of this.setButtons) b.ariaPressed = String(this.open?.id === id);
    this.bulldoze.ariaPressed = String(tool === BULLDOZE);
    const set = this.open;
    this.tray.hidden = !set || set.tools.length < 2 || this.folded;
    if (set && !this.tray.hidden) {
      if (this.tray.dataset['set'] !== set.id) {
        this.tray.dataset['set'] = set.id;
        this.tray.setAttribute('aria-label', set.name);
        this.cards.clear();
        const parts: HTMLElement[] = [];
        let section = '';
        for (const t of set.tools) {
          if (t.section && t.section !== section) {
            section = t.section;
            parts.push(set.ready ? el('span', { class: 'rule' }) : el('h2', { text: section }));
          }
          const card = button(
            { class: 'tool-card', data: { testid: `tool-${t.id}` }, title: t.about ?? '', attr: { 'aria-pressed': 'false' }, on: { click: (e) => { this.choose(set, t); this.backToCanvas(e); } } },
            icon(t.icon, 48),
            el('span', { text: t.name }),
          );
          this.cards.set(t.id, card);
          parts.push(card);
        }
        this.tray.classList.toggle('many', isLong(set));
        this.tray.classList.toggle('slim', !!set.ready);
        this.tray.replaceChildren(...parts);
        this.tray.scrollTop = 0;
      }
      for (const [id, card] of this.cards) card.ariaPressed = String(id === tool?.id);
    } else this.tray.dataset['set'] = '';
    this.drawOptions(tool);
    this.hint.textContent = tool?.hint ?? '';
    this.hint.hidden = !tool;
  }

  private drawOptions(tool: Tool | null): void {
    const parts: HTMLElement[] = [];
    if (tool?.about)
      parts.push(
        el(
          'div',
          { class: 'tool-about' },
          icon(tool.icon, 48),
          el('div', {}, el('strong', { text: tool.name }), el('span', { text: tool.about }), this.showCost() && tool.price ? el('span', { class: 'price', text: `$${tool.price.toLocaleString('en')}` }) : null),
        ),
      );
    for (const option of tool?.options ?? []) parts.push(this.optionRow(option));
    if (tool?.actions)
      parts.push(
        el(
          'div',
          { class: 'choices' },
          ...tool.actions.map((a) =>
            button({ class: 'choice', attr: { 'aria-keyshortcuts': a.key }, on: { click: (e) => { a.run(); this.controller.refresh(); this.backToCanvas(e); } } }, `${a.name} `, el('kbd', { text: a.key })),
          ),
        ),
      );
    this.options.hidden = parts.length === 0;
    // Several rows of choices can fold; the tools beside them keep their room.
    this.options.classList.toggle('fold', (tool?.options?.length ?? 0) > 1);
    this.options.replaceChildren(...parts);
  }

  private optionRow(option: ToolOption): HTMLElement {
    return el(
      'div',
      { class: 'option', attr: { role: 'group', 'aria-label': option.label } },
      el('span', { class: 'option-label', text: option.label }),
      el(
        'div',
        { class: 'choices' },
        ...option.choices.map((c) =>
          button(
            {
              class: `choice${c.icon ? ' with-icon' : ''}`,
              title: c.name,
              data: { testid: `choice-${c.id}` },
              attr: { 'aria-pressed': String(option.get() === c.id), 'aria-label': c.name },
              on: { click: (e) => { option.set(c.id); this.drawOptions(this.controller.tool); this.controller.refresh(); this.backToCanvas(e); } },
            },
            c.icon ? icon(c.icon, 34) : c.swatch ? swatch(c.swatch) : c.name,
          ),
        ),
      ),
    );
  }
}

function swatch(color: string): HTMLElement {
  const s = el('span', { class: 'swatch' });
  s.style.background = color;
  return s;
}
