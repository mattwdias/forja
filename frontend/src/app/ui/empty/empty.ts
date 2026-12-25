import { Component, input } from '@angular/core';
import { Icon } from '../icon/icon';
import type { IconName } from '../icon/icons';

/** Aviso de lista vazia, com o próximo passo (botão no conteúdo). */
@Component({
  selector: 'sigo-empty',
  imports: [Icon],
  host: { class: 'empty' },
  template: `<div class="ico"><sigo-icon [name]="icon()" [size]="24" /></div><h3>{{ heading() }}</h3><p>{{ text() }}</p><ng-content />`,
})
export class Empty {
  readonly icon = input.required<IconName>();
  readonly heading = input.required<string>();
  readonly text = input.required<string>();
}
