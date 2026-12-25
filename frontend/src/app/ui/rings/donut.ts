import { Component, computed, input } from '@angular/core';
import { sum } from '../../core/format';

export interface Slice { value: number; color: string; label: string }

/** Rosca com fatias coloridas (gastos por categoria). */
@Component({
  selector: 'sigo-donut',
  host: { class: 'hx-ring dn anim', '[style.width.px]': 'size()' },
  template: `
    <svg [attr.viewBox]="'0 0 ' + size() + ' ' + size()" aria-hidden="true">
      <circle [attr.cx]="center()" [attr.cy]="center()" [attr.r]="radius()" fill="none" stroke="rgba(255,255,255,.07)" [attr.stroke-width]="width()" />
      @for (arc of arcs(); track $index) {
        <circle [attr.cx]="center()" [attr.cy]="center()" [attr.r]="radius()" fill="none" [attr.stroke]="arc.color" [attr.stroke-width]="width()"
          [attr.stroke-dasharray]="arc.dash" [attr.stroke-dashoffset]="arc.offset" [attr.transform]="'rotate(-90 ' + center() + ' ' + center() + ')'"><title>{{ arc.label }}</title></circle>
      }
    </svg>
    <div class="hx-ringin"><ng-content /></div>`,
})
export class Donut {
  readonly slices = input.required<Slice[]>();
  readonly size = input(210);
  protected readonly center = computed(() => this.size() / 2);
  protected readonly width = computed(() => Math.round(this.size() * .11));
  protected readonly radius = computed(() => this.center() - this.width() / 2 - 4);
  protected readonly arcs = computed(() => {
    const slices = this.slices(), length = 2 * Math.PI * this.radius(), total = sum(slices.map(slice => slice.value)) || 1, gap = slices.length > 1 ? 3 : 0;
    let start = 0;
    return slices.map(({ value, color, label }) => {
      const size = value / total * length, arc = { color, label, dash: `${Math.max(0, size - gap).toFixed(1)} ${length.toFixed(1)}`, offset: (-start).toFixed(1) };
      start += size;
      return arc;
    });
  });
}
