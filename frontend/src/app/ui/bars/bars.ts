import { Component, input } from '@angular/core';

export interface Bar { key: string; label: string; value: number; title: string; /** % da altura */ height: number; /** % em vermelho, por baixo */ lost?: number; today: boolean }

/** Barras com o número em cima: XP da semana, dias escritos no ano. */
@Component({
  selector: 'sigo-bars',
  host: { class: 'xw', '[class.y12]': 'bars().length > 7' },
  template: `@for (bar of bars(); track bar.key) {
    <div class="xw-c" [class.today]="bar.today" [title]="bar.title">
      <span class="xw-n">{{ bar.value || '' }}</span>
      <div class="xw-bar"><i [style.height.%]="bar.height" [style.animation-delay.ms]="$index * 45"></i>@if (bar.lost) { <em [style.height.%]="bar.lost"></em> }</div>
      <b>{{ bar.label }}</b>
    </div>
  }`,
})
export class Bars { readonly bars = input.required<Bar[]>(); }
