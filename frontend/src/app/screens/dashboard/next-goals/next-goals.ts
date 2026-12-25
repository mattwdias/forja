import { Component, computed, inject } from '@angular/core';
import { today } from '../../../core/dates';
import { shortDay } from '../../../core/format';
import type { GoalDto } from '../../../model/api.types';
import { StateService } from '../../../service/state.service';
import { Icon } from '../../../ui/icon/icon';
import { Progress } from '../../../ui/progress/progress';

const NO_DATE = '9999';
const nextAction = (goal: GoalDto) =>
  goal.actions.filter(action => action.status !== 'done').sort((a, b) => (a.due_day ?? NO_DATE).localeCompare(b.due_day ?? NO_DATE))[0];

/** Até três metas ativas, cada uma com a próxima ação do plano. */
@Component({
  selector: 'sigo-next-goals',
  imports: [Icon, Progress],
  template: `
    @for (goal of goals(); track goal.id) {
      <div class="hg">
        <div class="row between small"><span class="lbl hg-t">{{ goal.title }}</span><b>{{ goal.progress_percent }}%</b></div>
        <sigo-progress [percent]="goal.progress_percent" />
        @if (goal.next; as next) {
          <div class="tiny muted mt8"><sigo-icon name="chev" [size]="11" /> {{ next.title }}@if (next.due_day) {&ngsp;· <span [class.bad]="next.due_day < today">{{ shortDay(next.due_day) }}</span>}{{ next.status === 'doing' ? ' · fazendo' : '' }}</div>
        }
      </div>
    } @empty { <div class="muted small">Nenhuma meta ativa. É o porquê de todo o resto: comece por uma.</div> }`,
})
export class NextGoals {
  private readonly life = inject(StateService).life;
  protected readonly today = today();
  protected readonly shortDay = shortDay;
  protected readonly goals = computed(() => this.life().activeGoals.slice(0, 3).map(goal => ({ ...goal, next: nextAction(goal) })));
}
