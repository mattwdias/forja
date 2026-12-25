import { Component, computed, input } from '@angular/core';
import { dayNumber, MONTHS, parseDay, WEEKDAYS, weekdayOf } from '../../core/dates';
import type { Day } from '../../model/api.types';

/** Data grande à esquerda de uma linha: dia, mês e dia da semana. */
@Component({ selector: 'sigo-date-block', host: { class: 'dblk' }, template: `<b>{{ number() }}</b><small>{{ month() }}</small><em>{{ weekday() }}</em>` })
export class DateBlock {
  readonly day = input.required<Day>();
  protected readonly number = computed(() => dayNumber(this.day()));
  protected readonly month = computed(() => MONTHS[parseDay(this.day()).getUTCMonth()].slice(0, 3));
  protected readonly weekday = computed(() => WEEKDAYS[weekdayOf(this.day())]);
}
