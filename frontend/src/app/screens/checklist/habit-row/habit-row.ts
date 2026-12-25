import { Component, computed, inject, input } from '@angular/core';
import { today } from '../../../core/dates';
import { clamp } from '../../../core/format';
import { justTurnedOn } from '../../../core/just-turned-on';
import type { Day, HabitDto } from '../../../model/api.types';
import { frequencyText } from '../../../model/labels';
import { StateService } from '../../../service/state.service';
import { Check } from '../../../ui/check/check';
import { HabitActions } from '../habit-actions.service';

/** Um hábito do dia: marcar ou, nos que têm número, somar e tirar. Só o dia de hoje muda; `compact` é a versão do Início. */
@Component({
  selector: 'sigo-habit-row',
  imports: [Check],
  templateUrl: './habit-row.html',
  host: { class: 'item hb', '[class.done]': 'done()', '[class.late]': 'late()', '[class.just]': 'just()' },
})
export class HabitRow {
  readonly habit = input.required<HabitDto>();
  readonly day = input.required<Day>();
  readonly compact = input(false);
  protected readonly actions = inject(HabitActions);
  protected readonly life = inject(StateService).life;

  protected readonly editable = computed(() => this.day() === today());
  protected readonly done = computed(() => this.life().isDone(this.habit(), this.day()));
  protected readonly just = justTurnedOn(this.done);
  protected readonly late = computed(() => this.editable() && this.life().isLate(this.habit()));
  protected readonly counts = computed(() => this.habit().type !== 'check');
  protected readonly amount = computed(() => this.life().amount(this.habit(), this.day()));
  protected readonly unit = computed(() => (this.habit().type === 'minutes' ? 'min' : this.habit().unit));
  protected readonly percent = computed(() => clamp(this.amount() / (this.habit().goal || 1) * 100, 0, 100));
  protected readonly step = computed(() => (this.habit().type === 'minutes' ? 5 : Math.max(1, Math.round((this.habit().goal || 10) / 10))));
  protected readonly details = computed(() => {
    const habit = this.habit();
    return this.compact() ? '' : [frequencyText(habit), habit.due_time && `até ${habit.due_time}`, habit.description].filter(Boolean).join(' · ');
  });
}
