import { Component, computed, inject } from '@angular/core';
import { lastDays, today, WEEKDAYS, weekdayOf } from '../../../core/dates';
import { longDay, sum } from '../../../core/format';
import { StateService } from '../../../service/state.service';

/** XP ganho e perdido em cada um dos últimos sete dias. */
@Component({
  selector: 'sigo-xp-week',
  template: `
    <div class="row between"><span class="ctitle m0">Últimos 7 dias</span><span class="small"><b class="num-lg">{{ total() }}</b> XP</span></div>
    <div class="xw">
      @for (bar of bars(); track bar.day) {
        <div class="xw-c" [class.today]="bar.today" [title]="bar.title">
          <span class="xw-n">{{ bar.gained || '' }}</span>
          <div class="xw-bar"><i [style.height.%]="bar.height" [style.animation-delay.ms]="$index * 50"></i>@if (bar.lost) { <em [style.height.%]="bar.lostHeight"></em> }</div>
          <b>{{ bar.weekday }}</b>
        </div>
      }
    </div>`,
})
export class XpWeek {
  private readonly life = inject(StateService).life;
  protected readonly bars = computed(() => {
    const days = lastDays(7, today()).map(day => ({ day, ...this.life().dayXp(day) })), top = Math.max(10, ...days.map(day => day.gained));
    return days.map(({ day, gained, lost, net }) => ({
      day, gained, lost, net, today: day === today(), weekday: WEEKDAYS[weekdayOf(day)][0], title: `${longDay(day)}: +${gained} / −${lost}`,
      height: Math.max(gained ? 6 : 0, gained / top * 100), lostHeight: Math.min(30, lost / top * 100),
    }));
  });
  protected readonly total = computed(() => { const net = sum(this.bars().map(bar => bar.net)); return `${net >= 0 ? '+' : '−'}${Math.abs(net)}`; });
}
