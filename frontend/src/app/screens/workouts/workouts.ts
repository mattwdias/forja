import { Component, ViewEncapsulation, computed, inject, signal } from '@angular/core';
import { addDays, lastDays, today, weekStart } from '../../core/dates';
import { daysAgo, integer, plural, signed, sum } from '../../core/format';
import type { Day, WorkoutSessionDto } from '../../model/api.types';
import type { Option } from '../../model/labels';
import { StateService } from '../../service/state.service';
import { Count } from '../../ui/count/count';
import { DateBlock } from '../../ui/date-block/date-block';
import { type DayMark, DayDots } from '../../ui/day-dots/day-dots';
import { Empty } from '../../ui/empty/empty';
import { Hero } from '../../ui/hero/hero';
import { Icon } from '../../ui/icon/icon';
import { ModalService } from '../../ui/modal/modal.service';
import { PageHead } from '../../ui/page-head/page-head';
import { HeroRing } from '../../ui/rings/hero-ring';
import { Stat } from '../../ui/stat/stat';
import { Tabs } from '../../ui/tabs/tabs';
import { Evolution } from './evolution/evolution';
import { PlanCard } from './plan-card/plan-card';
import { PlanForm } from './plan-form/plan-form';

type WorkoutTab = 'plans' | 'history' | 'evolution';
const volumeOf = (sessions: WorkoutSessionDto[]) => sum(sessions.map(session => session.volume_kg));

/** Fichas de treino, histórico e evolução, com o resumo da semana. */
@Component({
  selector: 'sigo-workouts',
  imports: [Count, DateBlock, DayDots, Empty, Evolution, Hero, HeroRing, Icon, PageHead, PlanCard, Stat, Tabs],
  templateUrl: './workouts.html',
  styleUrl: './workouts.scss',
  encapsulation: ViewEncapsulation.None,
})
export class Workouts {
  private readonly modal = inject(ModalService);
  protected readonly life = inject(StateService).life;
  protected readonly plural = plural;
  protected readonly integer = integer;
  protected readonly daysAgo = daysAgo;

  protected readonly tabs: Option<WorkoutTab>[] = [['plans', 'Fichas'], ['history', 'Histórico'], ['evolution', 'Evolução']];
  protected readonly tab = signal<WorkoutTab>('plans');
  protected readonly plans = computed(() => this.life().plans);
  protected readonly xp = computed(() => this.life().rules.workout_logged);
  protected readonly eyebrow = computed(() => { const n = this.plans().length, s = n === 1 ? '' : 's'; return `${n} ficha${s} montada${s}`; });

  /** Do mais novo para o mais antigo. */
  protected readonly sessions = computed(() => [...this.life().sessions].sort((a, b) => b.ts - a.ts));
  private readonly week = computed(() => weekStart(today()));
  protected readonly thisWeek = computed(() => this.sessions().filter(session => session.day >= this.week()));
  private readonly lastWeek = computed(() => this.sessions().filter(session => session.day < this.week() && session.day >= addDays(this.week(), -7)));
  protected timesThisWeek(planId: string): number { return this.thisWeek().filter(session => session.plan_id === planId).length; }
  protected readonly covered = computed(() => this.plans().filter(plan => this.timesThisWeek(plan.id)).length);
  protected readonly minutes = computed(() => sum(this.thisWeek().map(session => session.duration_minutes || 0)));
  protected readonly volume = computed(() => volumeOf(this.thisWeek()));
  protected readonly comparison = computed(() => {
    const now = this.volume(), before = volumeOf(this.lastWeek());
    if (!before) return 'sem semana anterior para comparar';
    return now ? `${signed(Math.round((now - before) / before * 100))}% contra a semana passada` : `semana passada: ${integer(before)} kg`;
  });

  protected readonly days = computed(() => lastDays(7, today()));
  protected readonly mark = computed(() => (day: Day): DayMark => {
    const names = this.sessions().filter(session => session.day === day).map(session => session.name);
    return names.length ? { look: 'full', note: names.join(', ') } : { look: 'rest', note: 'sem treino' };
  });
  protected setsDone(session: WorkoutSessionDto): number { return session.sets.filter(set => set.done).length; }
  protected add(): void { this.modal.open(PlanForm, { wide: true, sticky: true }); }
}
