import { Component, computed, input } from '@angular/core';
import { Arc } from './arc';

const WIDTH = 5;

/** Anel pequeno com um texto curto no meio. */
@Component({
  selector: 'sigo-mini-ring',
  host: { class: 'mini-ring', '[style.width.px]': 'size()', '[style.height.px]': 'size()' },
  template: `
    <svg [attr.viewBox]="'0 0 ' + size() + ' ' + size()" aria-hidden="true">
      <circle [attr.cx]="size() / 2" [attr.cy]="size() / 2" [attr.r]="arc().radius" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="5" />
      <circle [attr.cx]="size() / 2" [attr.cy]="size() / 2" [attr.r]="arc().radius" fill="none" [attr.stroke]="color()" stroke-width="5" stroke-linecap="round"
        [attr.stroke-dasharray]="arc().dash" [attr.stroke-dashoffset]="arc().offset" [attr.transform]="'rotate(-90 ' + size() / 2 + ' ' + size() / 2 + ')'"
        [style.filter]="'drop-shadow(0 0 4px ' + color() + ')'" />
    </svg>
    <b>{{ text() }}</b>`,
})
export class MiniRing {
  /** de 0 a 1 */
  readonly value = input.required<number>();
  readonly text = input('');
  readonly color = input('var(--accent)');
  readonly size = input(52);
  protected readonly arc = computed(() => new Arc((this.size() - WIDTH) / 2, this.value(), 0));
}
