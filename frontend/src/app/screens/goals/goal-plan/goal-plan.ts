import { Component, inject, input } from '@angular/core';
import { shortDay } from '../../../core/format';
import type { GoalDto } from '../../../model/api.types';
import { PLAN_FIELDS } from '../../../model/labels';
import { Icon } from '../../../ui/icon/icon';
import { ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';
import { GoalForm } from '../goal-form/goal-form';

/** O plano de ação inteiro, para ler ou imprimir. */
@Component({
  selector: 'sigo-goal-plan',
  imports: [Icon, ModalHead],
  template: `
    <sigo-modal-head heading="Plano de ação" [sub]="goal().title" />
    <div class="grid g2">
      @for (field of fields; track field.key) {
        <div class="card gl-planbox"><div class="flabel mb8">{{ field.label }}</div><div class="small pre">{{ goal().action_plan[field.key] }}@if (!goal().action_plan[field.key]) {<span class="dim">—</span>}</div></div>
      }
      <div class="card gl-planbox">
        <div class="flabel mb8">Ações</div>
        @for (action of goal().actions; track action.id) { <div class="small" [class.muted]="action.status === 'done'">{{ action.status === 'done' ? '✓' : '•' }} {{ action.title }}{{ action.due_day ? ' · ' + shortDay(action.due_day) : '' }}</div> }
        @empty { <span class="dim small">—</span> }
      </div>
    </div>
    <div class="row mt16 end"><button class="btn" (click)="print()">Imprimir</button><button class="btn pri" (click)="edit()"><sigo-icon name="edit" [size]="14" /> Editar plano</button></div>`,
})
export class GoalPlan {
  readonly goal = input.required<GoalDto>();
  private readonly modal = inject(ModalService);
  protected readonly fields = PLAN_FIELDS;
  protected readonly shortDay = shortDay;
  protected edit(): void { this.modal.open(GoalForm, { inputs: { goal: this.goal() }, wide: true, sticky: true }); }
  protected print(): void { window.print(); }
}
