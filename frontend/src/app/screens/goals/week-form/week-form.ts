import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { Day } from '../../../model/api.types';
import { GoalService } from '../../../service/goal.service';
import { StateService } from '../../../service/state.service';
import { ToastService } from '../../../service/toast.service';
import { AreaTag } from '../../../ui/area-tag/area-tag';
import { Field } from '../../../ui/field/field';
import { ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';

/** Escolhe as metas em foco e a frase da semana. */
@Component({
  selector: 'sigo-week-form',
  imports: [AreaTag, Field, FormsModule, ModalHead],
  template: `
    <sigo-modal-head heading="Prioridades da semana" sub="No máximo 3 metas. Menos é mais." />
    <div class="col">
      @for (goal of life().activeGoals; track goal.id) {
        <label class="item gl-pick"><input type="checkbox" [checked]="priorities().includes(goal.id)" (change)="toggle(goal.id)"><span class="lbl fill">{{ goal.title }}</span><sigo-area-tag [area]="goal.area" /></label>
      } @empty { <p class="muted">Crie uma meta primeiro.</p> }
    </div>
    <sigo-field class="mt16" label="Foco da semana" note="(opcional)"><input class="input" [(ngModel)]="focus" placeholder="Uma frase que guia a semana"></sigo-field>
    <div class="row end"><button class="btn" (click)="modal.close()">Cancelar</button><button class="btn pri" (click)="save()">Salvar</button></div>`,
})
export class WeekForm {
  readonly week = input.required<Day>();
  protected readonly modal = inject(ModalService);
  private readonly goals = inject(GoalService);
  private readonly toast = inject(ToastService);
  protected readonly life = inject(StateService).life;
  private readonly plan = computed(() => this.life().weeks.find(plan => plan.week_start === this.week()));
  protected readonly priorities = linkedSignal(() => this.plan()?.priorities ?? []);
  protected readonly focus = linkedSignal(() => this.plan()?.focus ?? '');
  protected toggle(id: string): void { this.priorities.update(list => (list.includes(id) ? list.filter(other => other !== id) : [...list, id])); }
  protected save(): void {
    const chosen = this.life().activeGoals.filter(goal => this.priorities().includes(goal.id)).map(goal => goal.id);
    if (chosen.length > this.life().rules.max_weekly_priorities) return this.toast.show('No máximo 3 prioridades.');
    void this.modal.closeAfter(this.goals.saveWeek(this.week(), chosen, this.focus().trim()));
  }
}
