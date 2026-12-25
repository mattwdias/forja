import { Component, computed, inject, input } from '@angular/core';
import { clock } from '../../../core/format';
import type { WorkoutPlanDto } from '../../../model/api.types';
import { WorkoutService } from '../../../service/workout.service';
import { Icon } from '../../../ui/icon/icon';
import { ModalService } from '../../../ui/modal/modal.service';
import { PlanForm } from '../plan-form/plan-form';
import { WorkoutSession } from '../workout-session/workout-session';

/** Uma ficha de treino, com os exercícios e o botão de começar. */
@Component({ selector: 'sigo-plan-card', imports: [Icon], templateUrl: './plan-card.html', host: { class: 'card wk', '[class.did]': 'timesThisWeek() > 0' } })
export class PlanCard {
  readonly plan = input.required<WorkoutPlanDto>();
  readonly timesThisWeek = input(0);
  private readonly modal = inject(ModalService);
  private readonly workouts = inject(WorkoutService);
  protected readonly summary = computed(() => {
    const { exercises, duration_minutes: minutes, rest_seconds: rest } = this.plan(), n = exercises.length;
    return `${n} exercício${n === 1 ? '' : 's'}${minutes ? ` · ~${minutes} min` : ''}${rest ? ` · descanso ${clock(rest)}` : ''}`;
  });
  protected edit(): void { this.modal.open(PlanForm, { inputs: { plan: this.plan() }, wide: true, sticky: true }); }
  protected start(): void { this.modal.open(WorkoutSession, { inputs: { plan: this.plan() }, wide: true, sticky: true }); }
  protected async remove(): Promise<void> {
    const text = `"${this.plan().name}" será apagada. O histórico de treinos continua.`;
    if (await this.modal.confirm({ title: 'Excluir ficha?', text, ok: 'Excluir' })) await this.workouts.removePlan(this.plan());
  }
}
