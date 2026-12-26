import { Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { shortDay } from '../../../core/format';
import type { Day } from '../../../model/api.types';
import { GoalService } from '../../../service/goal.service';
import { StateService } from '../../../service/state.service';
import { Field } from '../../../ui/field/field';
import { ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';

/** Revisão da semana: o que avançou, o que travou e o que ajustar. */
@Component({
  selector: 'sigo-week-review',
  imports: [Field, FormsModule, ModalHead],
  template: `
    <sigo-modal-head heading="Revisão semanal" [sub]="'Semana de ' + shortDay(week()) + (life().gamified ? ' · vale +20 XP' : '')" />
    <sigo-field label="O que avançou"><textarea class="input" rows="3" autofocus [(ngModel)]="wentWell"></textarea></sigo-field>
    <sigo-field label="O que travou"><textarea class="input" rows="3" [(ngModel)]="gotStuck"></textarea></sigo-field>
    <sigo-field label="O que ajustar"><textarea class="input" rows="3" [(ngModel)]="adjust"></textarea></sigo-field>
    <div class="row end"><button class="btn" (click)="modal.close()">Cancelar</button><button class="btn pri" (click)="save()">Salvar revisão</button></div>`,
})
export class WeekReview {
  readonly week = input.required<Day>();
  protected readonly modal = inject(ModalService);
  private readonly goals = inject(GoalService);
  protected readonly life = inject(StateService).life;
  protected readonly shortDay = shortDay;
  protected readonly wentWell = signal('');
  protected readonly gotStuck = signal('');
  protected readonly adjust = signal('');
  protected save(): void {
    void this.modal.closeAfter(this.goals.reviewWeek(this.week(), { went_well: this.wentWell().trim(), got_stuck: this.gotStuck().trim(), adjust: this.adjust().trim() }));
  }
}
