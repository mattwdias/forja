import { Component, computed, input } from '@angular/core';
import { clamp } from '../../core/format';

/** Barra de progresso de 0 a 100. */
@Component({ selector: 'sigo-progress', host: { class: 'prog' }, template: `<i [style.width.%]="width()"></i>` })
export class Progress {
  readonly percent = input.required<number>();
  protected readonly width = computed(() => clamp(this.percent() || 0, 0, 100));
}
