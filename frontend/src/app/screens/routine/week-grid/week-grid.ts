import { afterNextRender, Component, computed, ElementRef, inject, input, output } from '@angular/core';
import { addDays, dayNumber, minutesOf, pad, today, WEEK_ORDER, WEEKDAYS_UPPER, weekStart } from '../../../core/dates';
import type { RoutineBlockDto } from '../../../model/api.types';
import { BLOCK_COLOR } from '../../../model/labels';
import { DAY_END, DAY_START } from '../day-span';

const HOUR_PX = 44, SHORTEST_MIN = 15;
const pixels = (minutes: number) => minutes / 60 * HOUR_PX;

/** A semana de segunda a domingo, com os blocos nas horas deles e a linha de agora. */
@Component({ selector: 'sigo-week-grid', templateUrl: './week-grid.html', host: { class: 'week' } })
export class WeekGrid {
  readonly blocks = input.required<RoutineBlockDto[]>();
  /** minutos desde a meia-noite */
  readonly now = input.required<number>();
  readonly picked = output<RoutineBlockDto>();
  protected readonly hours = Array.from({ length: (DAY_END - DAY_START) / 60 }, (_, i) => `${pad(DAY_START / 60 + i)}:00`);
  protected readonly nowLine = computed(() => pixels(this.now() - DAY_START));

  protected readonly days = computed(() => WEEK_ORDER.map((weekday, i) => {
    const day = addDays(weekStart(today()), i), isToday = day === today(), now = this.now();
    const blocks = this.blocks().filter(block => block.weekdays.includes(weekday)).flatMap(source => {
      const start = minutesOf(source.start), end = Math.max(start + SHORTEST_MIN, minutesOf(source.end));
      if (start < DAY_START) return [];
      return { source, top: pixels(start - DAY_START), height: pixels(end - start) - 2, color: BLOCK_COLOR[source.category], now: isToday && start <= now && now < end, done: isToday && end <= now };
    });
    return { day, blocks, name: WEEKDAYS_UPPER[weekday], number: dayNumber(day), today: isToday, past: day < today() };
  }));

  constructor() {
    const host: HTMLElement = inject(ElementRef).nativeElement;
    // no celular a semana rola para o lado: abre com hoje logo depois da coluna das horas
    afterNextRender(() => {
      const [corner, current] = [host.querySelector<HTMLElement>('.wh')!, host.querySelector<HTMLElement>('.wh.today')];
      if (current && host.scrollWidth > host.clientWidth + 2) host.scrollLeft = current.offsetLeft - corner.offsetWidth;
    });
  }
}
