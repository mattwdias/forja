import { Component, computed, input } from '@angular/core';

export interface ChartPoint { label: string; value: number }
const WIDTH = 460, HEIGHT = 180, MARGIN = 30;

/** Linha com um ponto por registro e os extremos marcados à esquerda. */
@Component({
  selector: 'sigo-line-chart',
  template: `
    <svg class="chart" viewBox="0 0 460 180" width="100%">
      <path [attr.d]="path()" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round" />
      @for (dot of dots(); track $index) { <circle [attr.cx]="dot.x" [attr.cy]="dot.y" r="3.5" fill="var(--accent)"><title>{{ dot.title }}</title></circle> }
      <text x="30" y="172">{{ points()[0].label }}</text>
      <text x="430" y="172" text-anchor="end">{{ points().at(-1)?.label }}</text>
      <text x="4" [attr.y]="y(top()) + 4">{{ top() }}</text>
      <text x="4" [attr.y]="y(bottom()) + 4">{{ bottom() }}</text>
    </svg>`,
})
export class LineChart {
  /** dois pontos ou mais */
  readonly points = input.required<ChartPoint[]>();
  readonly unit = input('');
  protected readonly top = computed(() => Math.max(...this.points().map(point => point.value)));
  protected readonly bottom = computed(() => Math.min(...this.points().map(point => point.value)));
  protected y(value: number): number {
    const low = this.bottom() * .95, high = this.top() * 1.05 || 1;
    return HEIGHT - MARGIN - (value - low) / (high - low || 1) * (HEIGHT - MARGIN * 2);
  }
  protected readonly dots = computed(() => this.points().map(({ label, value }, i) => ({
    x: MARGIN + i * (WIDTH - MARGIN * 2) / (this.points().length - 1), y: this.y(value), title: `${label}: ${value} ${this.unit()}`,
  })));
  protected readonly path = computed(() => this.dots().map((dot, i) => `${i ? 'L' : 'M'}${dot.x.toFixed(1)},${dot.y.toFixed(1)}`).join(''));
}
