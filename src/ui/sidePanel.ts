/** The panel on the right. One thing at a time: a building, the budget, map overlays or settings. */
import { button, el } from './dom.ts';

export interface PanelContent {
  id: string;
  title: string;
  body: HTMLElement;
  /** Called a few times a second while open. */
  update?(): void;
  onClose?(): void;
}

export class SidePanel {
  readonly root: HTMLElement;
  private readonly heading = el('h2', { attr: { tabindex: '-1' } });
  private readonly holder = el('div', { class: 'side-body' });
  private content: PanelContent | null = null;
  private opener: Element | null = null;
  onChange: (id: string | null) => void = () => {};

  constructor(parent: HTMLElement) {
    this.root = el(
      'section',
      { class: 'side-panel panel', attr: { 'aria-labelledby': 'side-title' }, data: { testid: 'side-panel' } },
      el('header', {}, this.heading, button({ class: 'close', attr: { 'aria-label': 'Close' }, title: 'Close (Esc)', on: { click: () => this.close() } }, '✕')),
      this.holder,
    );
    this.heading.id = 'side-title';
    this.root.hidden = true;
    this.root.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      this.close();
    });
    parent.append(this.root);
  }

  get open(): string | null {
    return this.content?.id ?? null;
  }

  show(content: PanelContent): void {
    const same = this.content?.id === content.id;
    if (!same) {
      this.content?.onClose?.();
      this.opener = document.activeElement;
      this.root.classList.remove('arrive');
      void this.root.offsetWidth;
      this.root.classList.add('arrive');
    }
    this.content = content;
    this.heading.textContent = content.title;
    this.holder.replaceChildren(content.body);
    this.root.hidden = false;
    content.update?.();
    // Keyboard users who opened it from a button carry on inside it.
    if (!same && this.opener instanceof HTMLButtonElement && this.opener.matches(':focus-visible')) this.heading.focus();
    this.onChange(content.id);
  }

  toggle(content: () => PanelContent, id: string): void {
    if (this.open === id) this.close();
    else this.show(content());
  }

  close(): void {
    if (!this.content) return;
    const inside = this.root.contains(document.activeElement);
    this.content.onClose?.();
    this.content = null;
    this.root.hidden = true;
    if (inside && this.opener instanceof HTMLElement) this.opener.focus();
    this.onChange(null);
  }

  update(): void {
    this.content?.update?.();
  }
}
