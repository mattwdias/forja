import { Component, ViewEncapsulation, computed, inject, signal } from '@angular/core';
import { Month, today, WEEKDAYS_UPPER } from '../../core/dates';
import { longDay, plural, shortDay, sum } from '../../core/format';
import type { Day, EgoSide } from '../../model/api.types';
import { StateService } from '../../service/state.service';
import { Count } from '../../ui/count/count';
import { Hero } from '../../ui/hero/hero';
import { Icon } from '../../ui/icon/icon';
import { MonthNav } from '../../ui/month-nav/month-nav';
import { PageHead } from '../../ui/page-head/page-head';
import { HeroRing } from '../../ui/rings/hero-ring';
import { Stat } from '../../ui/stat/stat';
import { DayDetail } from './day-detail/day-detail';

/** Quanto um dia precisa para ser forte ou bom: em XP ou, sem gamificação, em coisas feitas. */
const LEVELS = { xp: { strong: 100, fair: 40, top: 10 }, done: { strong: 8, fair: 4, top: 4 } };

/** Histórico do mês: dias ativos, XP (ou coisas feitas) por dia e o que aconteceu no dia escolhido. */
@Component({
  selector: 'sigo-calendar',
  imports: [Count, DayDetail, Hero, HeroRing, Icon, MonthNav, PageHead, Stat],
  templateUrl: './calendar.html',
  styleUrl: './calendar.scss',
  encapsulation: ViewEncapsulation.None,
})
export class Calendar {
  protected readonly life = inject(StateService).life;
  protected readonly weekdays = WEEKDAYS_UPPER;
  protected readonly longDay = longDay;
  protected readonly shortDay = shortDay;
  protected readonly plural = plural;
  protected readonly abs = Math.abs;
  protected readonly max = Math.max;
  protected readonly min = Math.min;

  protected readonly month = signal(Month.current());
  protected readonly chosen = signal<Day | null>(null);
  /** o dia escolhido só vale no mês dele */
  protected readonly selected = computed(() => (this.chosen()?.startsWith(this.month().key) ? this.chosen() : null));

  private readonly levels = computed(() => (this.life().gamified ? LEVELS.xp : LEVELS.done));
  protected readonly days = computed(() => this.month().days.map(day => {
    const life = this.life(), { strong, fair } = this.levels(), done = life.doneCount(day), xp = life.dayXp(day);
    const { gained, lost, net } = life.gamified ? xp : { gained: done, lost: 0, net: done }, active = (life.gamified ? xp.events.length : done) > 0 || life.diary.has(day);
    return {
      day, gained, lost, net, active, strength: !active ? 0 : gained >= strong ? 3 : gained >= fair ? 2 : 1,
      winner: life.reflections.get(day), today: day === today(), future: day > today(),
    };
  }));
  protected readonly active = computed(() => this.days().filter(day => day.active).length);
  protected readonly net = computed(() => sum(this.days().map(day => day.net)));
  protected readonly lost = computed(() => this.days().some(day => day.lost));
  protected readonly top = computed(() => Math.max(this.levels().top, ...this.days().map(day => day.gained)));
  protected readonly best = computed(() => { const best = this.days().reduce((a, b) => (b.gained > a.gained ? b : a)); return best.gained ? best : null; });

  protected readonly egos = computed(() => this.life().isOn('egos'));
  protected readonly egoNames = computed(() => `${this.life().egoName('good')} × ${this.life().egoName('bad')}`);
  protected readonly streak = computed(() => this.life().progress.streak);
  protected wins(side: EgoSide): number { return this.days().filter(day => day.winner === side).length; }
}
