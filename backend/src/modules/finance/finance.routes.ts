// Tela Finanças: lançamentos, extrato, recorrentes e caixinhas.
import { FINANCE_CATEGORIES } from '../../game/catalog.ts';
import { moduleRoutes } from '../../http/router.ts';
import { day, list, number, oneOf, read, required, text } from '../../http/validate.ts';
import { badRequest } from '../../lib/errors.ts';
import * as finance from './finance.service.ts';
import { importStatement } from './statement.service.ts';

const route = moduleRoutes('finance');

/* ---------- lançamentos ---------- */
route('GET', '/api/finance/summary', {
  tag: 'Finance', summary: 'Resumo do mês: receitas, despesas, saldo e gastos por categoria.', query: { month: 'YYYY-MM (padrão: mês atual)' },
}, ({ user, query }) => finance.summary(user, query.month));

route('GET', '/api/finance/entries', {
  tag: 'Finance', summary: 'Lançamentos do mês, mais recentes primeiro.', query: { month: 'YYYY-MM (padrão: mês atual)' },
}, ({ user, query }) => finance.entries(user, query.month));

route('POST', '/api/finance/entries', {
  status: 201, tag: 'Finance', summary: 'Lança uma receita ou despesa. Com "repeat" (week, month, year) vira recorrente e entra sozinha nos próximos períodos.',
  body: { type: 'expense', amount: 45.9, category: 'Alimentação', description: 'Mercado', day: '2026-12-12', repeat: 'none' },
}, ({ user, body }) => finance.addEntry(user, read(body, {
  type: required(oneOf(['income', 'expense'])), amount: required(number), category: required(text), description: text, day, repeat: oneOf(['none', 'week', 'month', 'year']),
})));

route('POST', '/api/finance/import', {
  tag: 'Finance',
  summary: `Lança um extrato inteiro de uma vez (ex.: lido de um print ou PDF do app do banco): todas as linhas em "items", numa chamada só. Não mande transferência entre contas da própria pessoa. Sem ano no extrato, use o ano mais recente que não deixa a data no futuro. type: income (entrada) ou expense (saída); amount positivo; category: ${FINANCE_CATEGORIES.join(', ')} (outra vira Outros). O que já está lançado não entra de novo (mesmo dia, tipo e valor; o que veio de conta recorrente vale com até 3 dias de diferença) e volta em "already_there". Ficam de fora, em "left_out" com o motivo: data no futuro, valor zero, pagamento de fatura do cartão, aplicação ou resgate de investimento e linha de saldo (para lançar mesmo assim, use POST /api/finance/entries). "statement_totals" soma as entradas e saídas do extrato (novas e já lançadas), para conferir com o banco.`,
  body: {
    items: [
      { day: '2026-12-10', type: 'expense', amount: 32.5, description: 'Padaria Pão Quente', category: 'Alimentação' },
      { day: '2026-12-11', type: 'income', amount: 150, description: 'Pix recebido', category: 'Freela' },
    ],
  },
}, ({ user, body }) => importStatement(user, read(body, { items: required(list) }).items));

route('DELETE', '/api/finance/entries/:id', { tag: 'Finance', summary: 'Apaga um lançamento.' }, ({ user, params }) => finance.destroy('finance_entries', user, params.id));

/* ---------- recorrentes ---------- */
route('GET', '/api/finance/recurring', { tag: 'Finance', summary: 'Contas e receitas recorrentes.' }, ({ user }) => finance.recurring(user));

route('DELETE', '/api/finance/recurring/:id', {
  tag: 'Finance', summary: 'Para uma recorrência (os lançamentos já feitos ficam).',
}, ({ user, params }) => finance.destroy('finance_recurring', user, params.id));

/* ---------- caixinhas ---------- */
const amountOf = (body: Record<string, unknown>): number => {
  const { amount } = read(body, { amount: required(number) });
  if (amount <= 0) throw badRequest('amount must be > 0');
  return amount;
};

route('GET', '/api/finance/savings-goals', { tag: 'Finance', summary: 'Caixinhas (metas de poupança).' }, ({ user }) => finance.savings(user));

route('POST', '/api/finance/savings-goals', {
  status: 201, tag: 'Finance', summary: 'Cria uma caixinha.', body: { name: 'Viagem', target: 3000 },
}, ({ user, body }) => finance.createSavings(user, read(body, { name: required(text), target: required(number), saved: number })));

route('POST', '/api/finance/savings-goals/:id/deposit', {
  tag: 'Finance', summary: 'Guarda um valor na caixinha.', body: { amount: 100 },
}, ({ user, params, body }) => finance.moveSavings(user, params.id, amountOf(body)));

route('POST', '/api/finance/savings-goals/:id/withdraw', {
  tag: 'Finance', summary: 'Retira um valor na caixinha.', body: { amount: 100 },
}, ({ user, params, body }) => finance.moveSavings(user, params.id, -amountOf(body)));

route('DELETE', '/api/finance/savings-goals/:id', { tag: 'Finance', summary: 'Apaga uma caixinha.' }, ({ user, params }) => finance.destroy('savings_goals', user, params.id));
