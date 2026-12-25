import { Component, computed, input, linkedSignal } from '@angular/core';
import { Arc } from './arc';

interface Tick { x1: string; y1: string; x2: string; y2: string; big: boolean }
let nextId = 0;

/** Anel grande com marcas em volta. O número e a legenda vão dentro (conteúdo). */
@Component({
  selector: 'sigo-hero-ring',
  host: { class: 'hx-ring', '[class.anim]': 'arc().from !== arc().offset', '[style.width.px]': 'size()', '[style.--C]': 'arc().dash', '[style.--from]': 'arc().from', '[style.--off]': 'arc().offset' },
  template: `
    <svg [attr.viewBox]="'0 0 ' + size() + ' ' + size()" aria-hidden="true">
      @for (tick of ticks(); track $index) {
        <line [attr.x1]="tick.x1" [attr.y1]="tick.y1" [attr.x2]="tick.x2" [attr.y2]="tick.y2" [attr.stroke]="tick.big ? 'rgba(255,255,255,.26)' : 'rgba(255,255,255,.11)'"
          [attr.stroke-width]="tick.big ? 2 : 1.2" stroke-linecap="round" />
      }
      <circle [attr.cx]="center()" [attr.cy]="center()" [attr.r]="arc().radius" fill="none" stroke="rgba(255,255,255,.07)" [attr.stroke-width]="width()" />
      <circle class="hx-arc" [attr.cx]="center()" [attr.cy]="center()" [attr.r]="arc().radius" fill="none" [attr.stroke]="'url(#' + gradient + ')'" [attr.stroke-width]="width()"
        stroke-linecap="round" [attr.stroke-dasharray]="arc().dash" [attr.stroke-dashoffset]="arc().offset" [attr.transform]="'rotate(-90 ' + center() + ' ' + center() + ')'" />
      @if (arc().value > 0 && arc().value < 1) { <circle class="hx-tip" [attr.cx]="tip().x" [attr.cy]="tip().y" [attr.r]="width() * .55" fill="#fff" /> }
      <defs><linearGradient [id]="gradient" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--accent-2)" /><stop offset="1" stop-color="var(--accent)" /></linearGradient></defs>
    </svg>
    <div class="hx-ringin"><ng-content /></div>`,
})
export class HeroRing {
  /** de 0 a 1 */
  readonly value = input.required<number>();
  readonly size = input(210);
  protected readonly gradient = `ring-${nextId++}`;
  protected readonly center = computed(() => this.size() / 2);
  protected readonly width = computed(() => Math.round(this.size() * .065));
  protected readonly arc = linkedSignal<{ value: number; radius: number }, Arc>({
    source: () => ({ value: this.value(), radius: this.center() - this.width() / 2 - Math.round(this.size() * .08) }),
    computation: ({ value, radius }, previous) => new Arc(radius, value, previous?.value.value ?? 0),
  });
  protected readonly tip = computed(() => this.arc().tip(this.center()));
  protected readonly ticks = computed(() => {
    const size = this.size(), center = this.center(), inner = this.arc().radius + this.width() / 2 + size * .025;
    return Array.from({ length: 48 }, (_, i): Tick => {
      const angle = i / 48 * 2 * Math.PI - Math.PI / 2, big = i % 4 === 0, outer = inner + size * (big ? .04 : .022);
      const at = (radius: number, turn: (a: number) => number) => (center + radius * turn(angle)).toFixed(1);
      return { x1: at(inner, Math.cos), y1: at(inner, Math.sin), x2: at(outer, Math.cos), y2: at(outer, Math.sin), big };
    });
  });
}
