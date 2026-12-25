import { Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { GoalDto } from '../../../model/api.types';
import { GoalService } from '../../../service/goal.service';
import { Field } from '../../../ui/field/field';
import { ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';

/** Um passo do plano: o quê, como e quando. */
@Component({
  selector: 'sigo-action-form',
  imports: [Field, FormsModule, ModalHead],
  template: `
    <sigo-modal-head heading="Nova ação" [sub]="goal().title" />
    <sigo-field label="O quê"><input class="input" [(ngModel)]="title" placeholder="Próximo passo concreto" autofocus></sigo-field>
    <sigo-field label="Como" note="(opcional)"><input class="input" [(ngModel)]="how" placeholder="Onde, com o quê, quanto"></sigo-field>
    <sigo-field label="Quando"><input class="input gl-due" type="date" [(ngModel)]="due"></sigo-field>
    <div class="row end"><button class="btn" (click)="modal.close()">Cancelar</button><button class="btn pri" (click)="save()">Adicionar</button></div>`,
})
export class ActionForm {
  readonly goal = input.required<GoalDto>();
  protected readonly modal = inject(ModalService);
  private readonly goals = inject(GoalService);
  protected readonly title = signal('');
  protected readonly how = signal('');
  protected readonly due = signal('');
  protected save(): void {
    const title = this.title().trim();
    if (title) void this.modal.closeAfter(this.goals.addAction(this.goal(), { title, how: this.how().trim(), due_day: this.due() || undefined }));
  }
}
