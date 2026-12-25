import { Component, computed, input } from '@angular/core';
import { dayNumber, today, WEEKDAYS, weekdayOf } from '../../core/dates';
import { longDay } from '../../core/format';
import type { Day } from '../../model/api.types';

/** full = feito, part = em parte (com %), miss = zerado, rest = nada nesse dia, none = antes do começo. */
export interface DayMark { look: 'full' | 'part' | 'miss' | 'rest' | 'none' | 'eg-g' | 'eg-b'; percent?: number; note?: string }

/** Faixa de dias em bolinhas. */
@Component({
  selector: 'sigo-day-dots',
  host: { class: 'day-dots', '[class.dd]': '!folds()', '[style.--n]': 'days().length', '[attr.data-week]': 'days().length === 7 || null' },
  template: `@for (dot of dots(); track dot.day) {
    <span class="day-dot {{ dot.look }}" [class.today]="dot.today" [style.--p]="dot.percent ?? 0" [title]="dot.title"><i>{{ dot.number }}</i><b>{{ dot.weekday }}</b></span>
  }`,
})
export class DayDots {
  readonly days = input.required<Day[]>();
  readonly mark = input.required<(day: Day) => DayMark>();
  /** no celular mostra só os últimos 7 */
  readonly folds = input(false);
  protected readonly dots = computed(() => this.days().map(day => {
    const mark = this.mark()(day);
    return { ...mark, day, number: dayNumber(day), weekday: WEEKDAYS[weekdayOf(day)][0], today: day === today(), title: longDay(day) + (mark.note ? ` · ${mark.note}` : '') };
  }));
}
