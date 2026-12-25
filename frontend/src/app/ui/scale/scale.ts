import { Component, model } from '@angular/core';

/** Nota de 0 a 10. */
@Component({
  selector: 'sigo-scale',
  host: { class: 'scale' },
  template: `@for (n of numbers; track n) { <button type="button" [class.on]="n === value()" (click)="value.set(n)">{{ n }}</button> }`,
})
export class Scale {
  readonly value = model.required<number>();
  protected readonly numbers = Array.from({ length: 11 }, (_, n) => n);
}
