import { Component, ViewEncapsulation, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { addDays, today, weekStart } from '../../core/dates';
import { shortDay, sum } from '../../core/format';
import type { Day } from '../../model/api.types';
import { AREA_COLOR, FEELING_LABEL, type Option } from '../../model/labels';
import { StateService } from '../../service/state.service';
import { Count } from '../../ui/count/count';
import { Empty } from '../../ui/empty/empty';
import { Icon } from '../../ui/icon/icon';
import { ModalService } from '../../ui/modal/modal.service';
import { PageHead } from '../../ui/page-head/page-head';
import { MultiRing } from '../../ui/rings/multi-ring';
import { Tabs } from '../../ui/tabs/tabs';
import { GoalCard } from './goal-card/goal-card';
import { GoalForm } from './goal-form/goal-form';
import { WeekForm } from './week-form/week-form';
import { WeekReview } from './week-review/week-review';

type GoalTab = 'active' | 'achieved' | 'all';
const FEATURED = 3;

/** Prioridades da semana e as metas com o plano de cada uma. */
@Component({
  selector: 'sigo-goals',
  imports: [Count, Empty, GoalCard, Icon, MultiRing, PageHead, RouterLink, Tabs],
  templateUrl: './goals.html',
  styleUrl: './goals.scss',
  encapsulation: ViewEncapsulation.None,
})
export class Goals {
  private readonly modal = inject(ModalService);
  protected readonly life = inject(StateService).life;
  protected readonly colors = AREA_COLOR;
  protected readonly shortDay = shortDay;

  protected readonly identity = computed(() => this.life().settings.identity);
  protected readonly week = weekStart(today());
  protected readonly plan = computed(() => this.life().weeks.find(plan => plan.week_start === this.week));
  protected readonly feeling = computed(() => FEELING_LABEL[this.plan()?.review.feeling ?? 0] ?? '');
  protected readonly lastPlan = computed(() => this.life().weeks.find(plan => plan.week_start === addDays(this.week, -7)));
  protected readonly priorities = computed(() => (this.plan()?.priorities ?? []).flatMap(id => this.life().goal(id) ?? []));

  /** As da semana; sem prioridades, as primeiras ativas. */
  protected readonly featured = computed(() => (this.priorities().length ? this.priorities() : this.life().activeGoals).slice(0, FEATURED));
  protected readonly rings = computed(() => this.featured().map(goal => ({ value: goal.progress_percent / 100, color: AREA_COLOR[goal.area], label: goal.title })));
  protected readonly average = computed(() => { const goals = this.life().activeGoals; return goals.length ? Math.round(sum(goals.map(goal => goal.progress_percent)) / goals.length) : 0; });

  protected readonly tab = signal<GoalTab>('active');
  private in(tab: GoalTab) { return this.life().goals.filter(goal => tab === 'all' || goal.status === tab); }
  protected readonly list = computed(() => this.in(this.tab()));
  protected readonly tabs = computed(() => ([['active', 'Ativas'], ['achieved', 'Alcançadas'], ['all', 'Todas']] as Option<GoalTab>[]).map(([id, label]): Option<GoalTab> => [id, `${label} · ${this.in(id).length}`]));

  protected add(): void { this.modal.open(GoalForm, { wide: true, sticky: true }); }
  protected editWeek(): void { this.modal.open(WeekForm, { inputs: { week: this.week } }); }
  protected review(week: Day): void { this.modal.open(WeekReview, { inputs: { week }, wide: true, sticky: true }); }
}
