/** Picks a map overlay and explains its colours. */
import { OVERLAYS, type OverlayView } from '../render/overlay.ts';
import type { World } from '../sim/world.ts';
import { button, el } from './dom.ts';
import type { PanelContent } from './sidePanel.ts';
import { count } from './words.ts';

export function overlayPanel(world: () => World, overlay: OverlayView): PanelContent {
  const legend = el('div', { class: 'legend' });
  const figures = el('p', { class: 'note' });
  const buttons = OVERLAYS.map((o) => {
    const b = button({ class: 'overlay-button', data: { testid: `overlay-${o.id}` }, attr: { 'aria-pressed': 'false' }, on: { click: () => { overlay.show(world(), overlay.shown?.id === o.id ? null : o.id); update(); } } }, o.name);
    return { o, b };
  });
  const update = (): void => {
    const now = overlay.shown;
    for (const { o, b } of buttons) b.ariaPressed = String(o === now);
    legend.hidden = !now;
    if (now && legend.dataset['id'] !== now.id) {
      legend.dataset['id'] = now.id;
      const bar = el('span', { class: 'ramp' });
      bar.style.background = `linear-gradient(to right, ${now.colors.join(', ')})`;
      legend.replaceChildren(el('span', { text: now.ends[0] }), bar, el('span', { text: now.ends[1] }));
    }
    const s = world().stats;
    figures.textContent =
      now?.id === 'power' ? `Using ${count(s.powerUsed)} of ${count(s.powerMade)} power`
      : now?.id === 'water' ? `Using ${count(s.waterUsed)} of ${count(s.waterMade)} water`
      : now?.id === 'transit' ? `${count(s.riders)} trips a day by bus and train`
      : now?.id === 'traffic' ? `Busy roads are ${s.congestion}% full`
      : now ? '' : 'Choose a map to colour the city by.';
    figures.hidden = figures.textContent === '';
  };
  const first = overlay.shown ?? OVERLAYS[0];
  overlay.show(world(), first.id);
  return {
    id: 'overlays', title: 'Maps', update, onClose: () => overlay.show(world(), null),
    body: el('div', {}, el('div', { class: 'overlay-list' }, ...buttons.map((b) => b.b)), legend, figures),
  };
}
