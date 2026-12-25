import { Injectable, inject } from '@angular/core';
import { StateService } from './state.service';
import type { Frequency, HabitDto, HabitType } from '../model/api.types';

export interface HabitInput {
  label: string; description: string; frequency: Frequency; type: HabitType; unit: string; due_time?: string;
  times_per_week?: number; weekdays?: number[]; every_n_days?: number; on_date?: string; goal?: number;
}

@Injectable({ providedIn: 'root' })
export class HabitService {
  private readonly store = inject(StateService);

  save(input: HabitInput, habit?: HabitDto) {
    return habit
      ? this.store.write('PATCH', `/api/habits/${habit.id}`, input, 'Hábito atualizado')
      : this.store.write('POST', '/api/habits', input, { text: 'Hábito criado:', name: input.label });
  }
  remove(habit: HabitDto) { return this.store.write('DELETE', `/api/habits/${habit.id}`); }
  check(habit: HabitDto, done: boolean) { return this.store.write('POST', `/api/habits/${habit.id}/${done ? 'check' : 'uncheck'}`); }
  increment(habit: HabitDto, amount: number) { return this.store.write('POST', `/api/habits/${habit.id}/increment`, { amount }); }
}
