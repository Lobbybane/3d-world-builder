/** Tiny helpers for building the interface. */
import { HOST, ROOT } from '../assets/root.ts';

type Child = Node | string | null | undefined | false;

interface Props {
  class?: string;
  text?: string;
  title?: string;
  data?: Record<string, string>;
  attr?: Record<string, string>;
  on?: { [K in keyof HTMLElementEventMap]?: (event: HTMLElementEventMap[K]) => void };
}

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (props.class) node.className = props.class;
  if (props.text !== undefined) node.textContent = props.text;
  if (props.title) node.title = props.title;
  Object.assign(node.dataset, props.data);
  for (const [k, v] of Object.entries(props.attr ?? {})) node.setAttribute(k, v);
  for (const [k, f] of Object.entries(props.on ?? {})) node.addEventListener(k, f as EventListener);
  node.append(...children.filter((c): c is Node | string => c !== null && c !== undefined && c !== false));
  return node;
}

export function button(props: Props, ...children: Child[]): HTMLButtonElement {
  const node = el('button', props, ...children);
  node.type = 'button';
  return node;
}

export function icon(name: string, size = 40): HTMLImageElement {
  const img = el('img', { attr: { src: HOST?.icon?.(name) ?? `${ROOT}icons/${name}.webp`, alt: '', width: String(size), height: String(size), draggable: 'false' } });
  img.decoding = 'async';
  return img;
}

/** One tab stop for a group of buttons; arrow keys move between them. */
export function rove(bar: HTMLElement): void {
  const items = (): HTMLElement[] => [...bar.querySelectorAll<HTMLElement>('button')].filter((b) => b.offsetParent !== null);
  const set = (to: HTMLElement): void => {
    for (const b of bar.querySelectorAll<HTMLElement>('button')) b.tabIndex = b === to ? 0 : -1;
  };
  new MutationObserver(() => {
    const list = items();
    if (list.length && !list.some((b) => b.tabIndex === 0)) set(list[0]);
    else if (list.filter((b) => b.tabIndex === 0).length > 1) set(list[0]);
  }).observe(bar, { childList: true, subtree: true });
  bar.addEventListener('focusin', (e) => e.target instanceof HTMLButtonElement && set(e.target));
  bar.addEventListener('keydown', (e) => {
    const list = items();
    const at = list.indexOf(document.activeElement as HTMLElement);
    if (at < 0) return;
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: list.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    list[(to + list.length) % list.length].focus();
  });
}
