import { Injectable, inject } from '@angular/core';
import { today } from '../../core/dates';
import type { HabitDto } from '../../model/api.types';
import { HabitService } from '../../service/habit.service';
import { StateService } from '../../service/state.service';
import { floatXp } from '../../ui/xp-float';

/** Marcar um hábito de hoje; com gamificação, o "+5 XP" sobe do botão. */
@Injectable({ providedIn: 'root' })
export class HabitActions {
  private readonly habits = inject(HabitService);
  private readonly life = inject(StateService).life;

  toggle(habit: HabitDto, event: Event): void {
    const done = this.life().isDone(habit, today());
    if (!done) { this.celebrate(event); navigator.vibrate?.(12); }
    void this.habits.check(habit, !done);
  }
  increment(habit: HabitDto, amount: number, event: Event): void {
    const life = this.life(), day = today();
    if (!life.isDone(habit, day) && life.amount(habit, day) + amount >= (habit.goal || 1)) this.celebrate(event);
    void this.habits.increment(habit, amount);
  }
  private celebrate(event: Event): void { if (this.life().gamified) floatXp(event.currentTarget as Element, `+${this.life().rules.habit_checked} XP`); }
}
