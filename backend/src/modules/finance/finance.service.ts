import type { Day, EntryType, FinanceEntryDto, RecurringDto, SavingsGoalDto } from '../../../../shared/api.types.ts';
import { insert, owned, remove, rowsOf, run } from '../../db/db.ts';
import type { FinanceEntryRow, RecurringRow, SavingsRow } from '../../db/tables.ts';
import { runRecurring } from '../../game/day-close.ts';
import { today, type User } from '../../game/user.ts';
import { isMonth, type Every } from '../../lib/dates.ts';
import { badRequest } from '../../lib/errors.ts';
import { sum, uid } from '../../lib/util.ts';

export const entryDto = ({ id, type, amount, category, description, day, recurring_id }: FinanceEntryRow): FinanceEntryDto =>
  ({ id, type, amount, category, description, day, recurring_id });
export const recurringDto = ({ id, type, amount, category, description, every, start_day, last_day }: RecurringRow): RecurringDto =>
  ({ id, type, amount, category, description, every, start_day, last_day });
export const savingsDto = ({ id, name, target, saved }: SavingsRow): SavingsGoalDto =>
  ({ id, name, target, saved, remaining: Math.max(0, target - saved), reached: saved >= target });

const cents = (amount: number): number => +amount.toFixed(2);

/* ---------- lançamentos ---------- */
const monthOf = (user: User, month?: string): string => isMonth(month) ? month : today(user).slice(0, 7);
export const entries = (user: User, month?: string): FinanceEntryDto[] =>
  rowsOf('finance_entries', user, 'AND day LIKE ? ORDER BY day DESC', monthOf(user, month) + '%').map(entryDto);

export function summary(user: User, wanted?: string) {
  const month = monthOf(user, wanted), rows = rowsOf('finance_entries', user, 'AND day LIKE ?', month + '%'), expenses = rows.filter(row => row.type === 'expense');
  const income = sum(rows.filter(row => row.type === 'income').map(row => row.amount)), expense = sum(expenses.map(row => row.amount)), byCategory = new Map<string, number>();
  for (const { category, amount } of expenses) byCategory.set(category, (byCategory.get(category) ?? 0) + amount);
  return {
    month, income: cents(income), expense: cents(expense), balance: cents(income - expense), entries: rows.length,
    expense_by_category: [...byCategory].sort((a, b) => b[1] - a[1]).map(([category, amount]) => ({ category, amount: cents(amount) })),
  };
}

export interface EntryInput { type: EntryType; amount: number; category: string; description?: string; day?: Day; repeat?: 'none' | Every }
/** Com repeat, vira recorrente e já lança o que venceu. */
export function addEntry(user: User, { type, amount, category, description = '', day = today(user), repeat = 'none' }: EntryInput): FinanceEntryDto | { recurring: RecurringDto } {
  if (amount <= 0) throw badRequest('amount must be > 0');
  const id = uid(), entry = { id, user_id: user.id, type, amount, category };
  if (repeat === 'none') {
    insert('finance_entries', { ...entry, description, day });
    return entryDto(owned('finance_entries', id, user));
  }
  insert('finance_recurring', { ...entry, description: description || category, every: repeat, start_day: day });
  runRecurring(user);
  return { recurring: recurringDto(owned('finance_recurring', id, user)) };
}

/* ---------- recorrentes e caixinhas ---------- */
export const recurring = (user: User): RecurringDto[] => rowsOf('finance_recurring', user).map(recurringDto);
export const savings = (user: User): SavingsGoalDto[] => rowsOf('savings_goals', user).map(savingsDto);

export function createSavings(user: User, { name, target, saved }: { name: string; target: number; saved?: number }): SavingsGoalDto {
  if (target <= 0) throw badRequest('target must be > 0');
  const id = uid();
  insert('savings_goals', { id, user_id: user.id, name, target, saved });
  return savingsDto(owned('savings_goals', id, user));
}
/** Guarda (positivo) ou retira (negativo). */
export function moveSavings(user: User, id: string, amount: number): SavingsGoalDto {
  run('UPDATE savings_goals SET saved=MAX(0, saved + ?) WHERE id=?', amount, owned('savings_goals', id, user).id);
  return savingsDto(owned('savings_goals', id, user));
}

export function destroy(table: 'finance_entries' | 'finance_recurring' | 'savings_goals', user: User, id: string) {
  remove(table, owned(table, id, user).id);
  return { deleted: id };
}
