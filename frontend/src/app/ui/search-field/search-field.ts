import { Component, ElementRef, input, output, viewChild } from '@angular/core';
import { Icon } from '../icon/icon';

/** Campo de busca com a lupa dentro. `searched` avisa no Enter; `typed`, a cada tecla. */
@Component({
  selector: 'sigo-search-field',
  imports: [Icon],
  host: { class: 'search-field' },
  template: `
    <span class="dim"><sigo-icon name="search" [size]="15" /></span>
    <input #field class="input" [placeholder]="placeholder()" [value]="value()" (input)="typed.emit(field.value)" (keydown.enter)="searched.emit(field.value.trim())">`,
})
export class SearchField {
  readonly placeholder = input.required<string>();
  readonly value = input('');
  readonly searched = output<string>();
  readonly typed = output<string>();
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');
  focus(): void { this.field().nativeElement.focus(); }
}
