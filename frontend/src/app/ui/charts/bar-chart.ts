import { Component, computed, input } from '@angular/core';
import { integer } from '../../core/format';
import type { ChartPoint } from './line-chart';

const WIDTH = 460, HEIGHT = 180, MARGIN = 24;

/** Barras com o nome embaixo; quanto maior o valor, mais forte a cor. */
@Component({
  selector: 'sigo-bar-chart',
  template: `
    <svg class="chart" viewBox="0 0 460 180" width="100%">
      @for (bar of bars(); track $index) {
        <rect [attr.x]="bar.x" [attr.y]="bar.y" [attr.width]="bar.width" [attr.height]="bar.height" rx="5" fill="var(--accent)" [attr.opacity]="bar.opacity"><title>{{ bar.title }}</title></rect>
        <text [attr.x]="bar.middle" y="172" text-anchor="middle">{{ bar.label }}</text>
      }
    </svg>`,
})
export class BarChart {
  readonly points = input.required<ChartPoint[]>();
  protected readonly bars = computed(() => {
    const points = this.points(), top = Math.max(...points.map(point => point.value)) || 1, slot = (WIDTH - MARGIN * 2) / points.length;
    return points.map(({ label, value }, i) => {
      const height = value / top * (HEIGHT - MARGIN * 2 - 10), x = MARGIN + i * slot;
      return { label, x: x + 6, y: HEIGHT - MARGIN - height, width: slot - 12, height, opacity: .45 + .55 * value / top, middle: x + slot / 2, title: `${label}: ${integer(value)}` };
    });
  });
}
