import { Component, computed, inject } from '@angular/core';
import { lastDays, today, WEEKDAYS, weekdayOf } from '../../../core/dates';
import { longDay, sum } from '../../../core/format';
import { StateService } from '../../../service/state.service';
import { type Bar, Bars } from '../../../ui/bars/bars';

/** XP ganho e perdido em cada um dos últimos sete dias. */
@Component({
  selector: 'sigo-xp-week',
  imports: [Bars],
  template: `
    <div class="row between"><span class="ctitle m0">Últimos 7 dias</span><span class="small"><b class="num-lg">{{ total() }}</b> XP</span></div>
    <sigo-bars [bars]="bars()" />`,
})
export class XpWeek {
  private readonly life = inject(StateService).life;
  private readonly days = computed(() => lastDays(7, today()).map(day => ({ day, ...this.life().dayXp(day) })));
  protected readonly bars = computed(() => {
    const top = Math.max(10, ...this.days().map(day => day.gained));
    return this.days().map(({ day, gained, lost }): Bar => ({
      key: day, value: gained, today: day === today(), label: WEEKDAYS[weekdayOf(day)][0], title: `${longDay(day)}: +${gained} / −${lost}`,
      height: Math.max(gained ? 6 : 0, gained / top * 100), lost: Math.min(30, lost / top * 100),
    }));
  });
  protected readonly total = computed(() => { const net = sum(this.days().map(day => day.net)); return `${net >= 0 ? '+' : '−'}${Math.abs(net)}`; });
}
