import { Injectable, inject } from '@angular/core';
import { StateService } from './state.service';
import type { ActionStatus, BlockCategory, Day, GoalActionDto, GoalDto, Identity, LifeArea, PlanField } from '../model/api.types';

export interface GoalInput extends Partial<Record<PlanField, string>> {
  title: string; area: LifeArea; why: string; target_date?: string; metric_unit: string;
  metric_start?: number; metric_target?: number; metric_current?: number;
}
export interface ScheduleInput { weekdays: number[]; start: string; end: string; category: BlockCategory }
export interface GoalHabitInput { label: string; frequency: string; weekdays?: number[]; times_per_week?: number }
export interface WeekReview { feeling?: number; went_well?: string; got_stuck?: string; adjust?: string; rethink?: string[] }

/** Metas, ações do plano, identidade e a semana (prioridades e revisão). */
@Injectable({ providedIn: 'root' })
export class GoalService {
  private readonly store = inject(StateService);

  save(input: GoalInput, goal?: GoalDto) {
    return goal
      ? this.store.write('PATCH', `/api/goals/${goal.id}`, input, 'Meta atualizada')
      : this.store.write('POST', '/api/goals', input, { text: 'Meta criada:', name: input.title });
  }
  updateMetric(goal: GoalDto, current: number) { return this.store.write('PATCH', `/api/goals/${goal.id}`, { metric_current: current }, 'Métrica atualizada'); }
  remove(goal: GoalDto) { return this.store.write('DELETE', `/api/goals/${goal.id}`); }
  move(goal: GoalDto, to: 'achieve' | 'drop' | 'reopen') {
    return this.store.write('POST', `/api/goals/${goal.id}/${to}`, undefined, to === 'achieve' ? { text: 'Meta alcançada:', name: goal.title } : undefined);
  }

  addAction(goal: GoalDto, input: { title: string; how: string; due_day?: string }) { return this.store.write('POST', `/api/goals/${goal.id}/actions`, input); }
  setActionStatus(goal: GoalDto, action: GoalActionDto, status: ActionStatus) { return this.store.write('PATCH', `/api/goals/${goal.id}/actions/${action.id}`, { status }); }
  removeAction(goal: GoalDto, action: GoalActionDto) { return this.store.write('DELETE', `/api/goals/${goal.id}/actions/${action.id}`); }
  schedule(goal: GoalDto, action: GoalActionDto, input: ScheduleInput) {
    return this.store.write('POST', `/api/goals/${goal.id}/actions/${action.id}/schedule`, input, 'Bloco criado na rotina');
  }
  addHabit(goal: GoalDto, input: GoalHabitInput) { return this.store.write('POST', `/api/goals/${goal.id}/habits`, input, 'Hábito criado'); }

  saveIdentity(identity: Identity) { return this.store.write('PUT', '/api/identity', identity, 'Identidade salva'); }
  saveWeek(week: Day, priorities: string[], focus: string) { return this.store.write('PUT', `/api/weeks/${week}`, { priorities, focus }, 'Semana definida'); }
  reviewWeek(week: Day, review: WeekReview, done = 'Revisão salva') { return this.store.write('POST', `/api/weeks/${week}/review`, review, done); }
}
