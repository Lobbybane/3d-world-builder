/** F3: frame rate, draw calls, triangles and sim tick time. */
export interface DebugNumbers {
  drawCalls: number;
  triangles: number;
  tickMs: number;
  extra?: string;
}

export class DebugPanel {
  private readonly root = document.createElement('pre');
  private frames = 0;
  private since = 0;
  private fps = 0;

  constructor(parent: HTMLElement) {
    this.root.className = 'debug-panel';
    this.root.hidden = true;
    this.root.dataset['testid'] = 'debug-panel';
    parent.append(this.root);
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'F3') return;
      e.preventDefault();
      this.root.hidden = !this.root.hidden;
    });
  }

  frame(dt: number, numbers: DebugNumbers): void {
    this.frames++;
    this.since += dt;
    if (this.since < 0.5) return;
    this.fps = this.frames / this.since;
    this.frames = 0;
    this.since = 0;
    if (this.root.hidden) return;
    this.root.textContent = [
      `fps        ${this.fps.toFixed(0)}`,
      `draw calls ${numbers.drawCalls}`,
      `triangles  ${(numbers.triangles / 1000).toFixed(0)}k`,
      `tick       ${numbers.tickMs.toFixed(2)} ms`,
      ...(numbers.extra ? [numbers.extra] : []),
    ].join('\n');
  }
}
