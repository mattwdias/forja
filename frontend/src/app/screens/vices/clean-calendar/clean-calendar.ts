import { Component, computed, input } from '@angular/core';
import { dayNumber, today } from '../../../core/dates';
import { longDay } from '../../../core/format';
import type { CleanDay, DayLook } from '../../../model/vice-progress';

const NOTE: Partial<Record<DayLook, string>> = { bad: ' · recaída', cur: ' · limpo', ok: ' · limpo' };

/** As últimas cinco semanas, com os dias limpos emendados. */
@Component({
  selector: 'sigo-clean-calendar',
  host: { class: 'vc-cal' },
  template: `
    @for (name of weekdays; track $index) { <span class="vc-dow">{{ name }}</span> }
    @for (cell of cells(); track cell.day) {
      <span class="vc-day {{ cell.look }}" [class.join]="cell.joined" [class.today]="cell.today" [title]="cell.title"><i>{{ cell.number }}</i></span>
    }`,
})
export class CleanCalendar {
  readonly days = input.required<CleanDay[]>();
  protected readonly weekdays = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
  protected readonly cells = computed(() => this.days().map(day => ({
    ...day, number: dayNumber(day.day), today: day.day === today(), title: longDay(day.day) + (NOTE[day.look] ?? ''),
  })));
}
