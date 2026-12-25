import { Component, ElementRef, type OnInit, inject, input, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { today } from '../../../core/dates';
import type { Frequency, HabitDto, HabitType } from '../../../model/api.types';
import { FREQUENCIES, type Option, WEEKDAY_OPTIONS_FROM_SUNDAY } from '../../../model/labels';
import { type HabitInput, HabitService } from '../../../service/habit.service';
import { Field } from '../../../ui/field/field';
import { Icon } from '../../../ui/icon/icon';
import { ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';
import { MultiSegment, Segment } from '../../../ui/segment/segment';

/** Criar ou editar um hábito. */
@Component({ selector: 'sigo-habit-form', imports: [Field, FormsModule, Icon, ModalHead, MultiSegment, Segment], templateUrl: './habit-form.html' })
export class HabitForm implements OnInit {
  readonly habit = input<HabitDto>();
  protected readonly modal = inject(ModalService);
  private readonly habits = inject(HabitService);
  private readonly labelField = viewChild.required<ElementRef<HTMLInputElement>>('labelField');

  protected readonly frequencies = FREQUENCIES;
  protected readonly weekdayOptions = WEEKDAY_OPTIONS_FROM_SUNDAY;
  protected readonly types: Option<HabitType>[] = [['check', 'Marcar'], ['number', 'Número'], ['minutes', 'Minutos']];

  protected readonly label = signal('');
  protected readonly description = signal('');
  protected readonly frequency = signal<Frequency>('daily');
  protected readonly timesPerWeek = signal(3);
  protected readonly weekdays = signal([1, 2, 3, 4, 5]);
  protected readonly everyDays = signal(2);
  protected readonly date = signal(today());
  protected readonly type = signal<HabitType>('check');
  protected readonly goal = signal(10);
  protected readonly unit = signal('');
  protected readonly dueTime = signal('');

  ngOnInit(): void {
    const habit = this.habit();
    if (!habit) return;
    this.label.set(habit.label);
    this.description.set(habit.description);
    this.frequency.set(habit.frequency);
    this.timesPerWeek.set(habit.times_per_week || 3);
    this.weekdays.set(habit.weekdays ?? []);
    this.everyDays.set(habit.every_n_days || 2);
    this.date.set(habit.on_date || today());
    this.type.set(habit.type);
    this.goal.set(habit.goal || 10);
    this.unit.set(habit.unit || '');
    this.dueTime.set(habit.due_time || '');
  }

  protected save(): void {
    const label = this.label().trim();
    if (!label) return this.labelField().nativeElement.focus();
    void this.modal.closeAfter(this.habits.save(this.read(label), this.habit()));
  }

  private read(label: string): HabitInput {
    const frequency = this.frequency(), type = this.type();
    return {
      label, description: this.description().trim(), frequency, type, unit: this.unit().trim(), due_time: this.dueTime() || undefined,
      times_per_week: frequency === 'times_per_week' ? this.timesPerWeek() || 3 : undefined,
      weekdays: frequency === 'weekdays' ? this.weekdays() : undefined,
      every_n_days: frequency === 'every_n_days' ? this.everyDays() || 2 : undefined,
      on_date: frequency === 'on_date' ? this.date() : undefined,
      goal: type === 'check' ? undefined : this.goal() || 1,
    };
  }
}
