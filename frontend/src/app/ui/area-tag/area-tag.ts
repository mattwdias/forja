import { Component, computed, inject, input } from '@angular/core';
import type { LifeArea } from '../../model/api.types';
import { AREA_COLOR } from '../../model/labels';
import { StateService } from '../../service/state.service';

/** Etiqueta da área da vida, na cor dela. */
@Component({ selector: 'sigo-area-tag', host: { class: 'tag', '[style.color]': 'color()', '[style.background]': 'color() + "22"' }, template: `{{ name() }}` })
export class AreaTag {
  readonly area = input.required<LifeArea>();
  private readonly life = inject(StateService).life;
  protected readonly color = computed(() => AREA_COLOR[this.area()]);
  protected readonly name = computed(() => this.life().catalog.life_areas[this.area()]);
}
