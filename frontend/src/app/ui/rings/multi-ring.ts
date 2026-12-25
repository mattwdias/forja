import { Component, computed, input, linkedSignal } from '@angular/core';
import { Arc } from './arc';

export interface RingItem { value: number; color: string; label: string }

/** Anéis concêntricos, um por item (uma meta por anel, na cor da área), até quatro. */
@Component({
  selector: 'sigo-multi-ring',
  host: { class: 'hx-ring', '[style.width.px]': 'size()' },
  template: `
    <svg [attr.viewBox]="'0 0 ' + size() + ' ' + size()" aria-hidden="true">
      @for (ring of rings(); track $index) {
        <circle [attr.cx]="center()" [attr.cy]="center()" [attr.r]="ring.arc.radius" fill="none" [attr.stroke]="ring.color" stroke-opacity=".14" [attr.stroke-width]="width()" />
        <circle class="mr-arc" [class.anim]="ring.arc.from !== ring.arc.offset" [attr.cx]="center()" [attr.cy]="center()" [attr.r]="ring.arc.radius" fill="none" [attr.stroke]="ring.color"
          [attr.stroke-width]="width()" stroke-linecap="round" [attr.stroke-dasharray]="ring.arc.dash" [attr.stroke-dashoffset]="ring.arc.offset"
          [attr.transform]="'rotate(-90 ' + center() + ' ' + center() + ')'" [style.--C]="ring.arc.dash" [style.--from]="ring.arc.from" [style.--off]="ring.arc.offset"
          [style.filter]="'drop-shadow(0 0 6px ' + ring.color + '88)'"><title>{{ ring.label }}</title></circle>
      } @empty {
        <circle [attr.cx]="center()" [attr.cy]="center()" [attr.r]="center() - width()" fill="none" stroke="rgba(255,255,255,.07)" [attr.stroke-width]="width()" />
      }
    </svg>
    <div class="hx-ringin"><ng-content /></div>`,
})
export class MultiRing {
  readonly items = input.required<RingItem[]>();
  readonly size = input(210);
  protected readonly center = computed(() => this.size() / 2);
  protected readonly width = computed(() => Math.round(this.size() * .075));
  protected readonly rings = linkedSignal<RingItem[], (RingItem & { arc: Arc })[]>({
    source: () => this.items().slice(0, 4),
    computation: (items, previous) => items.map((item, i) => {
      const radius = this.center() - this.width() / 2 - Math.round(this.size() * .03) - i * (this.width() + Math.round(this.width() * .5));
      return { ...item, arc: new Arc(radius, item.value, previous?.value[i]?.arc.value ?? 0) };
    }),
  });
}
