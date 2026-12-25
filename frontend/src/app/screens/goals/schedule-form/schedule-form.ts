import { Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { BlockCategory, GoalActionDto, GoalDto } from '../../../model/api.types';
import { BLOCK_CATEGORIES, WEEKDAY_OPTIONS } from '../../../model/labels';
import { GoalService } from '../../../service/goal.service';
import { ToastService } from '../../../service/toast.service';
import { Field } from '../../../ui/field/field';
import { Icon } from '../../../ui/icon/icon';
import { ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';
import { MultiSegment, Segment } from '../../../ui/segment/segment';

/** Leva uma ação do plano para a rotina, como um bloco da semana. */
@Component({
  selector: 'sigo-schedule-form',
  imports: [Field, FormsModule, Icon, ModalHead, MultiSegment, Segment],
  template: `
    <sigo-modal-head heading="Levar para a rotina" [sub]="action().title + ' · ' + goal().title" />
    <sigo-field label="Em quais dias"><sigo-multi-segment [options]="weekdayOptions" [(values)]="weekdays" /></sigo-field>
    <div class="row">
      <sigo-field class="fill" label="Começa"><input class="input" type="time" [(ngModel)]="start"></sigo-field>
      <sigo-field class="fill" label="Termina"><input class="input" type="time" [(ngModel)]="end"></sigo-field>
    </div>
    <sigo-field label="Categoria"><sigo-segment [options]="categories" [(value)]="category" /></sigo-field>
    <div class="row end"><button class="btn" (click)="modal.close()">Cancelar</button><button class="btn pri" (click)="save()"><sigo-icon name="clock" [size]="14" /> Criar bloco</button></div>`,
})
export class ScheduleForm {
  readonly goal = input.required<GoalDto>();
  readonly action = input.required<GoalActionDto>();
  protected readonly modal = inject(ModalService);
  private readonly goals = inject(GoalService);
  private readonly toast = inject(ToastService);
  protected readonly weekdayOptions = WEEKDAY_OPTIONS;
  protected readonly categories = BLOCK_CATEGORIES;
  protected readonly weekdays = signal<number[]>([]);
  protected readonly start = signal('19:00');
  protected readonly end = signal('20:00');
  protected readonly category = signal<BlockCategory>('study');
  protected save(): void {
    if (!this.weekdays().length) return this.toast.show('Escolha pelo menos um dia.');
    void this.modal.closeAfter(this.goals.schedule(this.goal(), this.action(), { weekdays: this.weekdays(), start: this.start(), end: this.end(), category: this.category() }));
  }
}
