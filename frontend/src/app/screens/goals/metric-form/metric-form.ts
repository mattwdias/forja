import { Component, inject, input, linkedSignal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { GoalDto } from '../../../model/api.types';
import { GoalService } from '../../../service/goal.service';
import { Field } from '../../../ui/field/field';
import { ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';

@Component({
  selector: 'sigo-metric-form',
  imports: [Field, FormsModule, ModalHead],
  template: `
    <sigo-modal-head heading="Atualizar métrica" [sub]="goal().title" />
    <sigo-field [label]="'Valor atual (' + goal().metric.unit + ')'"><input class="input" type="number" step="any" [(ngModel)]="value" autofocus></sigo-field>
    <div class="row end"><button class="btn" (click)="modal.close()">Cancelar</button><button class="btn pri" (click)="save()">Salvar</button></div>`,
})
export class MetricForm {
  readonly goal = input.required<GoalDto>();
  protected readonly modal = inject(ModalService);
  private readonly goals = inject(GoalService);
  protected readonly value = linkedSignal(() => this.goal().metric.current);
  protected save(): void { void this.modal.closeAfter(this.goals.updateMetric(this.goal(), this.value() ?? 0)); }
}
