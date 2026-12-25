import { Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { Frequency, GoalDto } from '../../../model/api.types';
import { FREQUENCIES, WEEKDAY_OPTIONS_FROM_SUNDAY } from '../../../model/labels';
import { GoalService } from '../../../service/goal.service';
import { Field } from '../../../ui/field/field';
import { ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';
import { MultiSegment, Segment } from '../../../ui/segment/segment';

const TIMES_PER_WEEK = 3;

/** Cria no checklist um hábito que sustenta a meta. */
@Component({
  selector: 'sigo-goal-habit-form',
  imports: [Field, FormsModule, ModalHead, MultiSegment, Segment],
  template: `
    <sigo-modal-head heading="Hábito que sustenta a meta" [sub]="goal().title" />
    <sigo-field label="Hábito"><input class="input" [(ngModel)]="label" placeholder="Ex: correr 30 min" autofocus></sigo-field>
    <sigo-field label="Frequência"><sigo-segment [options]="frequencies" [(value)]="frequency" /></sigo-field>
    <sigo-field label="Dias" note="(para dias fixos)"><sigo-multi-segment [options]="weekdayOptions" [(values)]="weekdays" /></sigo-field>
    <div class="row end"><button class="btn" (click)="modal.close()">Cancelar</button><button class="btn pri" (click)="save()">Criar hábito</button></div>`,
})
export class GoalHabitForm {
  readonly goal = input.required<GoalDto>();
  protected readonly modal = inject(ModalService);
  private readonly goals = inject(GoalService);
  protected readonly frequencies = FREQUENCIES.slice(0, 3);
  protected readonly weekdayOptions = WEEKDAY_OPTIONS_FROM_SUNDAY;
  protected readonly label = signal('');
  protected readonly frequency = signal<Frequency>('daily');
  protected readonly weekdays = signal([1, 3, 5]);
  protected save(): void {
    const label = this.label().trim(), frequency = this.frequency();
    if (!label) return;
    void this.modal.closeAfter(this.goals.addHabit(this.goal(), {
      label, frequency, weekdays: frequency === 'weekdays' ? this.weekdays() : undefined, times_per_week: frequency === 'times_per_week' ? TIMES_PER_WEEK : undefined,
    }));
  }
}
