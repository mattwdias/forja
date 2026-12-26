import { Component, computed, inject } from '@angular/core';
import { lastDays, today, WEEKDAYS, weekdayOf } from '../../../core/dates';
import { longDay, sum } from '../../../core/format';
import { StateService } from '../../../service/state.service';
import { type Bar, Bars } from '../../../ui/bars/bars';

/** XP ganho e perdido em cada um dos últimos sete dias; sem gamificação, quantas coisas foram feitas. */
@Component({
  selector: 'sigo-xp-week',
  imports: [Bars],
  template: `
    <div class="row between"><span class="ctitle m0">Últimos 7 dias</span><span class="small"><b class="num-lg">{{ total() }}</b> {{ life().gamified ? 'XP' : 'feitos' }}</span></div>
    <sigo-bars [bars]="bars()" />`,
})
export class XpWeek {
  protected readonly life = inject(StateService).life;
  private readonly days = computed(() => lastDays(7, today()).map(day => {
    if (this.life().gamified) return { day, ...this.life().dayXp(day) };
    const done = this.life().doneCount(day);
    return { day, gained: done, lost: 0, net: done };
  }));
  protected readonly bars = computed(() => {
    const { gamified } = this.life(), top = Math.max(gamified ? 10 : 4, ...this.days().map(day => day.gained));
    return this.days().map(({ day, gained, lost }): Bar => ({
      key: day, value: gained, today: day === today(), label: WEEKDAYS[weekdayOf(day)][0], title: `${longDay(day)}: ${gamified ? `+${gained} / −${lost}` : `${gained} feitos`}`,
      height: Math.max(gained ? 6 : 0, gained / top * 100), lost: Math.min(30, lost / top * 100),
    }));
  });
  protected readonly total = computed(() => { const net = sum(this.days().map(day => day.net)); if (!this.life().gamified) return `${net}`; return `${net >= 0 ? '+' : '−'}${Math.abs(net)}`; });
}
