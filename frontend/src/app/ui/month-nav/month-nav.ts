import { Component, input, model } from '@angular/core';
import type { Month } from '../../core/dates';
import { Icon } from '../icon/icon';

/** Setas de mês anterior e próximo. O título entre elas vai no conteúdo. */
@Component({
  selector: 'sigo-month-nav',
  imports: [Icon],
  host: { class: 'row' },
  template: `
    <button class="iconbtn" (click)="month.set(month().plus(-1))" aria-label="Mês anterior"><sigo-icon name="chevl" [size]="size()" /></button>
    <ng-content />
    <button class="iconbtn" (click)="month.set(month().plus(1))" aria-label="Próximo mês"><sigo-icon name="chev" [size]="size()" /></button>`,
})
export class MonthNav {
  readonly month = model.required<Month>();
  readonly size = input(20);
}
