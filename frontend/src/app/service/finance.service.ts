import { Injectable, inject } from '@angular/core';
import { StateService } from './state.service';
import type { EntryType, FinanceEntryDto, RecurringDto, SavingsGoalDto } from '../model/api.types';

export type Repeat = 'none' | RecurringDto['every'];
export interface EntryInput { type: EntryType; amount: number; category: string; description: string; day: string; repeat: Repeat }

@Injectable({ providedIn: 'root' })
export class FinanceService {
  private readonly store = inject(StateService);
  addEntry(input: EntryInput) { return this.store.write('POST', '/api/finance/entries', input, 'Lançamento adicionado'); }
  removeEntry(entry: FinanceEntryDto) { return this.store.write('DELETE', `/api/finance/entries/${entry.id}`); }
  stopRecurring(recurring: RecurringDto) { return this.store.write('DELETE', `/api/finance/recurring/${recurring.id}`); }
  addSavingsGoal(name: string, target: number) { return this.store.write('POST', '/api/finance/savings-goals', { name, target }); }
  moveSavings(goal: SavingsGoalDto, direction: 'deposit' | 'withdraw', amount: number) {
    return this.store.write('POST', `/api/finance/savings-goals/${goal.id}/${direction}`, { amount });
  }
  removeSavingsGoal(goal: SavingsGoalDto) { return this.store.write('DELETE', `/api/finance/savings-goals/${goal.id}`); }
}
