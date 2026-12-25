import { Component, ViewEncapsulation, computed, inject, signal } from '@angular/core';
import { addDays, capitalize, lastDays, Month, MONTHS, pad, today, WEEKDAYS } from '../../core/dates';
import { daysAgo, integer, longDay, plural, sum } from '../../core/format';
import type { Day } from '../../model/api.types';
import { StateService } from '../../service/state.service';
import { ToastService } from '../../service/toast.service';
import { type Bar, Bars } from '../../ui/bars/bars';
import { Count } from '../../ui/count/count';
import { DateBlock } from '../../ui/date-block/date-block';
import { type DayMark, DayDots } from '../../ui/day-dots/day-dots';
import { Empty } from '../../ui/empty/empty';
import { Hero } from '../../ui/hero/hero';
import { Icon } from '../../ui/icon/icon';
import { ModalService } from '../../ui/modal/modal.service';
import { MonthNav } from '../../ui/month-nav/month-nav';
import { PageHead } from '../../ui/page-head/page-head';
import { HeroRing } from '../../ui/rings/hero-ring';
import { Stat } from '../../ui/stat/stat';
import { DiaryEditor } from './diary-editor/diary-editor';
import { DiaryReader } from './diary-reader/diary-reader';
import { canWriteOn } from './diary-window';

/** O diário: hoje, o mês no calendário, o ano em barras e as últimas entradas. */
@Component({
  selector: 'sigo-diary',
  imports: [Bars, Count, DateBlock, DayDots, Empty, Hero, HeroRing, Icon, MonthNav, PageHead, Stat],
  templateUrl: './diary.html',
  styleUrl: './diary.scss',
  encapsulation: ViewEncapsulation.None,
})
export class Diary {
  private readonly modal = inject(ModalService);
  private readonly toast = inject(ToastService);
  protected readonly life = inject(StateService).life;
  protected readonly today = today;
  protected readonly weekdays = WEEKDAYS;
  protected readonly plural = plural;
  protected readonly integer = integer;
  protected readonly longDay = longDay;
  protected readonly daysAgo = daysAgo;

  protected readonly month = signal(Month.current());
  protected readonly canScan = computed(() => this.life().isOn('assistant'));
  protected readonly mine = computed(() => this.life().diary.get(today()));
  protected readonly entries = computed(() => [...this.life().diary.values()].sort((a, b) => b.day.localeCompare(a.day)));
  protected readonly written = computed(() => this.month().days.filter(day => this.life().diary.has(day)).length);
  protected readonly milestones = computed(() => this.entries().filter(entry => entry.milestone).length);
  protected readonly words = computed(() => sum(this.entries().map(entry => entry.text.split(/\s+/).filter(Boolean).length)));
  /** Dias seguidos escritos. Hoje em branco ainda não quebra a sequência. */
  protected readonly streak = computed(() => {
    const diary = this.life().diary;
    let day = diary.has(today()) ? today() : addDays(today(), -1), days = 0;
    for (; diary.has(day); day = addDays(day, -1)) days++;
    return days;
  });

  protected readonly week = computed(() => lastDays(7, today()));
  protected readonly mark = computed(() => (day: Day): DayMark => {
    const entry = this.life().diary.get(day);
    return entry ? { look: 'full', note: entry.milestone ? 'marco' : 'escrito' } : { look: 'rest', note: 'em branco' };
  });
  private readonly yearCounts = computed(() => MONTHS.map((_, i) => this.entries().filter(entry => entry.day.startsWith(`${this.month().year}-${pad(i + 1)}`)).length));
  protected readonly yearTotal = computed(() => sum(this.yearCounts()));
  protected readonly year = computed(() => {
    const top = Math.max(1, ...this.yearCounts()), current = today().slice(0, 7);
    return this.yearCounts().map((value, i): Bar => ({
      key: MONTHS[i], value, label: MONTHS[i].slice(0, 3), title: `${capitalize(MONTHS[i])}: ${value}`, height: value ? Math.max(6, value / top * 100) : 0,
      today: `${this.month().year}-${pad(i + 1)}` === current,
    }));
  });

  protected write(day: Day, scan = false): void { this.modal.open(DiaryEditor, { inputs: { day, scan }, sticky: true }); }
  protected open(day: Day): void {
    if (this.life().diary.has(day)) this.modal.open(DiaryReader, { inputs: { day } });
    else if (canWriteOn(day)) this.write(day);
    else this.toast.show('Só dá para escrever até 3 dias para trás.');
  }
}
