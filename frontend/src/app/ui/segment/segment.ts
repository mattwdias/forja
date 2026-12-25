import { Component, input, model } from '@angular/core';
import type { Option } from '../../model/labels';

/** Escolha de uma opção entre várias, em botões. */
@Component({
  selector: 'sigo-segment',
  host: { class: 'seg' },
  template: `@for (option of options(); track option[0]) { <button type="button" [class.on]="option[0] === value()" (click)="value.set(option[0])">{{ option[1] }}</button> }`,
})
export class Segment<T extends string | number> {
  readonly options = input.required<Option<T>[]>();
  readonly value = model.required<T>();
}

/** Escolha de várias opções (dias da semana). */
@Component({
  selector: 'sigo-multi-segment',
  host: { class: 'seg' },
  template: `@for (option of options(); track option[0]) { <button type="button" [class.on]="values().includes(option[0])" (click)="toggle(option[0])">{{ option[1] }}</button> }`,
})
export class MultiSegment<T extends string | number> {
  readonly options = input.required<Option<T>[]>();
  readonly values = model.required<T[]>();
  protected toggle(value: T): void {
    this.values.update(values => (values.includes(value) ? values.filter(other => other !== value) : this.options().map(([v]) => v).filter(v => v === value || values.includes(v))));
  }
}
