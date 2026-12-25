import { Component, input, model } from '@angular/core';
import type { Option } from '../../model/labels';

/** Abas dentro da tela (Ativas, Concluídas…). `width` limita a largura em px. */
@Component({
  selector: 'sigo-tabs',
  template: `<div class="tabs mt16" [style.max-width.px]="width()">
    @for (option of options(); track option[0]) { <button [class.on]="option[0] === value()" (click)="value.set(option[0])">{{ option[1] }}</button> }
  </div>`,
})
export class Tabs<T extends string> {
  readonly options = input.required<Option<T>[]>();
  readonly value = model.required<T>();
  readonly width = input<number>();
}
