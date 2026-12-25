import { Component, input, output } from '@angular/core';
import type { Option } from '../../model/labels';
import { Icon } from '../icon/icon';
import type { IconName } from '../icon/icons';

/** Abas dentro da tela (Ativas, Concluídas…). `width` limita a largura em px. */
@Component({
  selector: 'sigo-tabs',
  imports: [Icon],
  template: `<div class="tabs mt16" [style.max-width.px]="width()">
    @for (option of options(); track option[0]) { <button [class.on]="option[0] === value()" (click)="valueChange.emit(option[0])">@if (icons()?.[option[0]]; as icon) { <sigo-icon [name]="icon" [size]="14" /> }{{ option[1] }}</button> }
  </div>`,
})
export class Tabs<T extends string> {
  readonly options = input.required<Option<T>[]>();
  /** A tela é quem troca: se ela não puder (nota por salvar, sem conexão), a aba marcada continua a mesma. */
  readonly value = input.required<T>();
  readonly valueChange = output<T>();
  readonly width = input<number>();
  readonly icons = input<Partial<Record<T, IconName>>>();
}
