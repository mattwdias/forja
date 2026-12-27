import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { daysBetween, today, WEEKDAYS } from '../../../core/dates';
import { shortDay } from '../../../core/format';
import type { GoalActionDto, GoalDto } from '../../../model/api.types';
import { goalPace } from '../../../model/goal-pace';
import { AREA_COLOR } from '../../../model/labels';
import { GoalService } from '../../../service/goal.service';
import { SoundService } from '../../../service/sound.service';
import { StateService } from '../../../service/state.service';
import { AreaTag } from '../../../ui/area-tag/area-tag';
import { Check } from '../../../ui/check/check';
import { Count } from '../../../ui/count/count';
import { Icon } from '../../../ui/icon/icon';
import { ModalService } from '../../../ui/modal/modal.service';
import { LinkChip } from '../../notes/link-chip/link-chip';
import { ActionForm } from '../action-form/action-form';
import { GoalForm } from '../goal-form/goal-form';
import { GoalHabitForm } from '../goal-habit-form/goal-habit-form';
import { GoalPlan } from '../goal-plan/goal-plan';
import { MetricForm } from '../metric-form/metric-form';
import { ScheduleForm } from '../schedule-form/schedule-form';

/** Uma meta: progresso, ritmo, ações do plano e o que a sustenta (hábitos, rotina e notas). */
@Component({
  selector: 'sigo-goal-card',
  imports: [AreaTag, Check, Count, Icon, LinkChip, RouterLink],
  templateUrl: './goal-card.html',
  host: { class: 'card hl gl-card', '[style.--c]': 'color()' },
})
export class GoalCard {
  readonly goal = input.required<GoalDto>();
  protected readonly goals = inject(GoalService);
  private readonly modal = inject(ModalService);
  private readonly sound = inject(SoundService);
  private readonly life = inject(StateService).life;
  protected readonly round = Math.round;

  protected readonly color = computed(() => AREA_COLOR[this.goal().area]);
  protected readonly active = computed(() => this.goal().status === 'active');
  protected readonly pace = computed(() => goalPace(this.goal()));
  protected readonly rethinking = computed(() => this.active() && !!this.life().lastReview?.review.rethink.includes(this.goal().id));
  protected readonly deadline = computed(() => {
    const day = this.goal().target_date;
    if (!day || !this.active()) return null;
    const left = daysBetween(today(), day);
    return left < 0 ? { late: true, text: `prazo passou há ${-left}d` } : { late: false, text: `faltam ${left}d · ${shortDay(day)}` };
  });
  protected describe({ id, how, due_day }: GoalActionDto): string {
    const scheduled = this.life().blocks.some(block => block.action_id === id);
    return `${how ? how + ' · ' : ''}${due_day ? shortDay(due_day) : 'sem data'}${scheduled ? ' · na rotina' : ''}`;
  }
  protected weekdaysOf(weekdays: number[]): string { return weekdays.map(day => WEEKDAYS[day]).join(', '); }

  protected showPlan(): void { this.modal.open(GoalPlan, { inputs: { goal: this.goal() }, wide: true }); }
  protected edit(): void { this.modal.open(GoalForm, { inputs: { goal: this.goal() }, wide: true, sticky: true }); }
  protected updateMetric(): void { this.modal.open(MetricForm, { inputs: { goal: this.goal() } }); }
  protected addAction(): void { this.modal.open(ActionForm, { inputs: { goal: this.goal() } }); }
  protected addHabit(): void { this.modal.open(GoalHabitForm, { inputs: { goal: this.goal() } }); }
  protected schedule(action: GoalActionDto): void { this.modal.open(ScheduleForm, { inputs: { goal: this.goal(), action } }); }

  /** Pensou de novo e ainda quer: o aviso sai. */
  protected keep(): void {
    const { week_start, review } = this.life().lastReview!;
    void this.goals.reviewWeek(week_start, { rethink: review.rethink.filter(id => id !== this.goal().id) }, 'A meta continua');
  }
  protected async achieve(): Promise<void> { if (await this.goals.move(this.goal(), 'achieve')) this.sound.play('prestige'); }
  protected async drop(): Promise<void> {
    const text = (this.life().gamified ? 'Sem perder XP: metas mudam, e tudo bem.' : 'Metas mudam, e tudo bem.') + ' Dá para reabrir depois.';
    if (await this.modal.confirm({ title: 'Deixar a meta de lado?', text, ok: 'Deixar de lado', danger: false })) await this.goals.move(this.goal(), 'drop');
  }
  protected async remove(): Promise<void> {
    const text = `"${this.goal().title}" e suas ações serão apagadas. Hábitos e blocos de rotina ligados continuam, só perdem o vínculo.`;
    if (await this.modal.confirm({ title: 'Apagar meta?', text, ok: 'Apagar' })) await this.goals.remove(this.goal());
  }
}
