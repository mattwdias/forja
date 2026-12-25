import { Component, computed, input } from '@angular/core';
import { clamp } from '../../core/format';

/** Barra de progresso de 0 a 100. `busy`: falta pouco, mas não dá para medir (um brilho passa pela barra). */
@Component({ selector: 'sigo-progress', host: { class: 'prog', role: 'progressbar', '[class.busy]': 'busy()', '[attr.aria-valuenow]': 'width()' }, template: `<i [style.width.%]="width()"></i>` })
export class Progress {
  readonly percent = input.required<number>();
  readonly busy = input(false);
  protected readonly width = computed(() => clamp(this.percent() || 0, 0, 100));
}
