// Extrato: vários lançamentos de uma vez (lidos pela IA de um print ou PDF do banco), sem repetir o que já está lançado.
import type { Day, EntryType } from '../../../../shared/api.types.ts';
import { insert, owned, rowsOf } from '../../db/db.ts';
import type { FinanceEntryRow } from '../../db/tables.ts';
import { FINANCE_CATEGORIES } from '../../game/catalog.ts';
import { today, type User } from '../../game/user.ts';
import { addDays, diffDays, isDay } from '../../lib/dates.ts';
import { badRequest } from '../../lib/errors.ts';
import { isObject, plain, sum, uid } from '../../lib/util.ts';
import { entryDto } from './finance.service.ts';

const MAX_LINES = 300;
const TYPES: Record<string, EntryType> = { income: 'income', expense: 'expense', entrada: 'income', saida: 'expense' };
const CATEGORIES = new Map(FINANCE_CATEGORIES.map(category => [plain(category), category]));
/** Linhas de extrato que não são gasto nem receita: entrariam em dobro ou inflariam o mês. */
const NOT_SPENDING: [pattern: RegExp, reason: string][] = [
  [/pagamento (d[aeo] )?fatura|pgto\.? (d[aeo] )?fatura|pag\.? fatura|fatura (d[oe] )?cart[aã]o/i, 'pagamento de fatura do cartão (os gastos entram pelo extrato do cartão)'],
  [/\baplic(a[cç][aã]o|\.)|\bresgate\b|\bcaixinha\b|dinheiro guardado|\bcdb\b|tesouro direto/i, 'aplicação ou resgate de investimento'],
  [/^\s*saldo\b/i, 'linha de saldo'],
];

interface StatementLine { line: number; type: EntryType; amount: number; category: string; description: string; day: Day }
interface LeftOut { line: number; day: unknown; amount: unknown; description: string; reason: string }

const cents = (amount: number): number => Math.round(amount * 100) / 100;
/** "R$ 1.234,56", "-45,90" ou 45.9 → número. */
function toMoney(value: unknown): number {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string') return NaN;
  const text = value.replace(/[R$\s]/g, '').replace(/[−–]/g, '-').replace(/^\+/, '');
  return text ? Number(text.includes(',') ? text.replace(/\./g, '').replace(',', '.') : text) : NaN;
}

export function importStatement(user: User, items: unknown[]) {
  if (!items.length) throw badRequest('items must not be empty');
  if (items.length > MAX_LINES) throw badRequest(`items: at most ${MAX_LINES} per call`);
  const lines: StatementLine[] = [], leftOut: LeftOut[] = [], now = today(user);
  items.forEach((item, index) => {
    const result = readLine(isObject(item) ? item : {}, index + 1, now);
    if ('reason' in result) leftOut.push(result); else lines.push(result);
  });
  const known = alreadyThere(user, lines), added = lines.filter(line => !known.has(line)).map(({ line, ...entry }) => {
    const id = uid();
    insert('finance_entries', { id, user_id: user.id, ...entry });
    return entryDto(owned('finance_entries', id, user));
  });
  const total = (type: EntryType) => cents(sum(lines.filter(line => line.type === type).map(line => line.amount)));
  return {
    added: added.length,
    already_there: lines.filter(line => known.has(line)).map(({ line, day, type, amount, description }) => ({ line, day, type, amount, description })),
    left_out: leftOut, statement_totals: { income: total('income'), expense: total('expense') }, entries: added,
  };
}

function readLine(item: Record<string, unknown>, line: number, now: Day): StatementLine | LeftOut {
  const { day } = item, amount = toMoney(item.amount), description = String(item.description ?? '').trim().slice(0, 200);
  const type = TYPES[plain(item.type)] ?? (amount < 0 ? 'expense' : null);
  const leaveOut = (reason: string): LeftOut => ({ line, day: day ?? null, amount: Number.isFinite(amount) ? cents(Math.abs(amount)) : item.amount ?? null, description, reason });
  if (!isDay(day)) return leaveOut('data inválida (use YYYY-MM-DD)');
  if (day > now) return leaveOut('data no futuro');
  if (!Number.isFinite(amount)) return leaveOut('valor inválido');
  if (Math.abs(amount) < 0.005) return leaveOut('valor zero');
  if (!type) return leaveOut('sem tipo (income ou expense)');
  const notSpending = NOT_SPENDING.find(([pattern]) => pattern.test(description));
  if (notSpending) return leaveOut(notSpending[1]);
  return { line, type, amount: cents(Math.abs(amount)), category: CATEGORIES.get(plain(item.category)) ?? 'Outros', description, day };
}

/**
 * As linhas que já estão lançadas: primeiro no mesmo dia; depois, conta recorrente com até 3 dias de diferença (o banco paga
 * o salário no dia útil, a recorrência lança no dia marcado). Cada lançamento casa uma vez só: duas compras iguais no dia são duas.
 */
function alreadyThere(user: User, lines: StatementLine[]): Set<StatementLine> {
  const known = new Set<StatementLine>(), taken = new Set<string>(), days = lines.map(line => line.day).sort();
  if (!lines.length) return known;
  const pool = rowsOf('finance_entries', user, 'AND day BETWEEN ? AND ?', addDays(days[0]!, -3), addDays(days.at(-1)!, 3));
  const matchBy = (sameDate: (entry: FinanceEntryRow, line: StatementLine) => boolean) => {
    for (const line of lines.filter(candidate => !known.has(candidate))) {
      const entry = pool.find(row => !taken.has(row.id) && row.type === line.type && Math.abs(row.amount - line.amount) < 0.005 && sameDate(row, line));
      if (!entry) continue;
      taken.add(entry.id);
      known.add(line);
    }
  };
  matchBy((entry, line) => entry.day === line.day);
  matchBy((entry, line) => entry.recurring_id !== null && Math.abs(diffDays(entry.day, line.day)) <= 3);
  return known;
}
