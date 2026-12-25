import { Component, input } from '@angular/core';

/** Campo de formulário: nome em cima, observação ao lado do nome e o controle no conteúdo. */
@Component({
  selector: 'sigo-field',
  host: { class: 'field' },
  template: `@if (label()) { <label>{{ label() }} @if (note()) { <span class="dim">{{ note() }}</span> }</label> }<ng-content />`,
})
export class Field {
  readonly label = input('');
  readonly note = input('');
}
