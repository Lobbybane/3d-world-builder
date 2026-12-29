/** Mouse and keyboard for the camera. Tools can claim the left button. */
import type { CityView } from './cityView.ts';

export interface ToolPointer {
  /** Whether a tool is using the left button instead of panning. */
  active(): boolean;
  down(x: number, y: number, event: PointerEvent): void;
  move(x: number, y: number, dragging: boolean, event: PointerEvent): void;
  up(x: number, y: number, event: PointerEvent): void;
  /** A click without dragging while no tool is active. */
  click(x: number, y: number): void;
  leave(): void;
}

const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

export class CameraInput {
  private readonly held = new Set<string>();
  private mode: 'none' | 'pan' | 'turn' | 'tool' = 'none';
  private last = { x: 0, y: 0 };
  private travelled = 0;
  private readonly view: CityView;

  constructor(canvas: HTMLCanvasElement, view: CityView, tool: ToolPointer) {
    this.view = view;
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e) => {
      canvas.focus();
      canvas.setPointerCapture(e.pointerId);
      this.last = { x: e.clientX, y: e.clientY };
      this.travelled = 0;
      if (e.button === 0 && tool.active()) {
        this.mode = 'tool';
        tool.down(e.clientX, e.clientY, e);
      } else if (e.button === 0 || e.button === 1) this.mode = 'pan';
      else if (e.button === 2) this.mode = 'turn';
    });
    canvas.addEventListener('pointermove', (e) => {
      const dx = e.clientX - this.last.x;
      const dy = e.clientY - this.last.y;
      this.last = { x: e.clientX, y: e.clientY };
      this.travelled += Math.abs(dx) + Math.abs(dy);
      if (this.mode === 'pan' && this.travelled > 4) view.rig.drag(dx, dy, window.innerHeight);
      else if (this.mode === 'turn') view.rig.rotate(-dx * 0.0055, dy * 0.0032);
      tool.move(e.clientX, e.clientY, this.mode === 'tool', e);
    });
    const end = (e: PointerEvent): void => {
      if (this.mode === 'tool') tool.up(e.clientX, e.clientY, e);
      else if (this.mode === 'pan' && this.travelled <= 4 && e.button === 0) tool.click(e.clientX, e.clientY);
      this.mode = 'none';
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', () => (this.mode = 'none'));
    canvas.addEventListener('pointerleave', () => tool.leave());
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const amount = Math.max(-240, Math.min(240, e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY));
        view.rig.zoom(Math.exp(amount * 0.0013), view.groundUnder(e.clientX, e.clientY));
      },
      { passive: false },
    );
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target) || e.defaultPrevented) return;
      if (MOVE_KEYS.has(e.code)) this.held.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.held.delete(e.code));
    window.addEventListener('blur', () => this.held.clear());
  }

  update(dt: number): void {
    if (this.held.size === 0) return;
    const on = (...codes: string[]): number => (codes.some((c) => this.held.has(c)) ? 1 : 0);
    const speed = (60 + this.view.rig.distance * 0.75) * dt;
    const right = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft');
    const forward = on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown');
    if (right || forward) this.view.rig.slide(right * speed, forward * speed);
    const turn = on('KeyE') - on('KeyQ');
    if (turn) this.view.rig.rotate(turn * dt * 1.7, 0);
  }
}

export function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || target.closest('dialog') !== null || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
}
