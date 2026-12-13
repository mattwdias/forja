// Módulo finance. Tela Finanças: entradas, recorrências, caixinhas e extrato.
const route = require('../app').moduleRoute('finance');
const { db } = require('../db');
const E = require('../engine');
const X = require('../serialize');
const { uid, pick, bad, notFound, isMonth, isDay, sum, addDays, diffDays } = require('../util');
const own = (table, id, u, what) => { const r = db.prepare(`SELECT * FROM ${table} WHERE id=? AND user_id=?`).get(id, u.id); if (!r) throw notFound(what); return r; };

/* ================= FINANÇAS ================= */
const monthOf = (u, m) => isMonth(m) ? m : E.today(u).slice(0, 7);
route('GET', '/api/finance/summary', { tag: 'Finance', summary: 'Resumo do mês: receitas, despesas, saldo e gastos por categoria.', query: { month: 'YYYY-MM (padrão: mês atual)' } }, ({ u, query }) => {
  const m = monthOf(u, query.month), rows = db.prepare('SELECT * FROM finance_entries WHERE user_id=? AND day LIKE ?').all(u.id, m + '%');
  const income = sum(rows.filter(r => r.type === 'income').map(r => r.amount)), expense = sum(rows.filter(r => r.type === 'expense').map(r => r.amount));
  const cats = {}; rows.filter(r => r.type === 'expense').forEach(r => cats[r.category] = (cats[r.category] || 0) + r.amount);
  return { month: m, income: +income.toFixed(2), expense: +expense.toFixed(2), balance: +(income - expense).toFixed(2), entries: rows.length, expense_by_category: Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([category, amount]) => ({ category, amount: +amount.toFixed(2) })) };
});
route('GET', '/api/finance/entries', { tag: 'Finance', summary: 'Lançamentos do mês, mais recentes primeiro.', query: { month: 'YYYY-MM (padrão: mês atual)' } }, ({ u, query }) => db.prepare('SELECT * FROM finance_entries WHERE user_id=? AND day LIKE ? ORDER BY day DESC').all(u.id, monthOf(u, query.month) + '%').map(X.entry));
route('POST', '/api/finance/entries', { status: 201, tag: 'Finance', summary: 'Lança uma receita ou despesa. Com "repeat" (week, month, year) vira recorrente e entra sozinha nos próximos períodos.', body: { type: 'expense', amount: 45.9, category: 'Alimentação', description: 'Mercado', day: '2026-12-12', repeat: 'none' } }, ({ u, body }) => {
  const b = pick(body, { type: 'enum:income|expense!', amount: 'number!', category: 'string!', description: 'string', day: 'day', repeat: 'enum:none|week|month|year' });
  if (b.amount <= 0) throw bad('amount must be > 0');
  const day = b.day || E.today(u);
  if (b.repeat && b.repeat !== 'none') {
    const id = uid(); db.prepare('INSERT INTO finance_recurring (id,user_id,type,amount,category,description,every,start_day) VALUES (?,?,?,?,?,?,?,?)').run(id, u.id, b.type, b.amount, b.category, b.description || b.category, b.repeat, day);
    E.runRecurring(u); return { recurring: X.recurring(own('finance_recurring', id, u, 'Recurring')) };
  }
  const id = uid(); db.prepare('INSERT INTO finance_entries (id,user_id,type,amount,category,description,day) VALUES (?,?,?,?,?,?,?)').run(id, u.id, b.type, b.amount, b.category, b.description || '', day);
  return X.entry(own('finance_entries', id, u, 'Entry'));
});
// extrato: vários lançamentos de uma vez (lidos pela IA de um print ou PDF do banco), sem repetir o que já está lançado
const catKey = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const CATS = new Map(E.FINANCE_CATEGORIES.map(c => [catKey(c), c]));
const TYPES = { income: 'income', expense: 'expense', entrada: 'income', saida: 'expense' };
// "R$ 1.234,56", "-45,90", 45.9 → número
const money = v => {
  if (typeof v === 'number') return v;
  if (typeof v !== 'string') return NaN;
  let s = v.replace(/[R$\s]/g, '').replace(/[−–]/g, '-').replace(/^\+/, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  return s ? Number(s) : NaN;
};
// linhas de extrato que não são gasto nem receita: entrariam em dobro ou inflariam o mês
const NOT_SPENDING = [
  [/pagamento (d[aeo] )?fatura|pgto\.? (d[aeo] )?fatura|pag\.? fatura|fatura (d[oe] )?cart[aã]o/i, 'pagamento de fatura do cartão (os gastos entram pelo extrato do cartão)'],
  [/\baplic(a[cç][aã]o|\.)|\bresgate\b|\bcaixinha\b|dinheiro guardado|\bcdb\b|tesouro direto/i, 'aplicação ou resgate de investimento'],
  [/^\s*saldo\b/i, 'linha de saldo'],
];
const r2 = v => Math.round(v * 100) / 100;
route('POST', '/api/finance/import', { tag: 'Finance', summary: `Lança um extrato inteiro de uma vez (ex.: lido de um print ou PDF do app do banco): todas as linhas em "items", numa chamada só. Não mande transferência entre contas da própria pessoa. Sem ano no extrato, use o ano mais recente que não deixa a data no futuro. type: income (entrada) ou expense (saída); amount positivo; category: ${E.FINANCE_CATEGORIES.join(', ')} (outra vira Outros). O que já está lançado não entra de novo (mesmo dia, tipo e valor; o que veio de conta recorrente vale com até 3 dias de diferença) e volta em "already_there". Ficam de fora, em "left_out" com o motivo: data no futuro, valor zero, pagamento de fatura do cartão, aplicação ou resgate de investimento e linha de saldo (para lançar mesmo assim, use POST /api/finance/entries). "statement_totals" soma as entradas e saídas do extrato (novas e já lançadas), para conferir com o banco.`, body: { items: [{ day: '2026-12-10', type: 'expense', amount: 32.5, description: 'Padaria Pão Quente', category: 'Alimentação' }, { day: '2026-12-11', type: 'income', amount: 150, description: 'Pix recebido', category: 'Freela' }] } }, ({ u, body }) => {
  const { items } = pick(body, { items: 'array!' });
  if (!items.length) throw bad('items must not be empty');
  if (items.length > 300) throw bad('items: at most 300 per call');
  const today = E.today(u), ok = [], left_out = [];
  items.forEach((raw, i) => {
    const it = raw && typeof raw === 'object' ? raw : {}, n = money(it.amount), description = String(it.description ?? '').trim().slice(0, 200);
    const type = TYPES[catKey(it.type)] || (n < 0 ? 'expense' : null), line = i + 1;
    const why = !isDay(it.day) ? 'data inválida (use YYYY-MM-DD)' : it.day > today ? 'data no futuro' : !Number.isFinite(n) ? 'valor inválido' : Math.abs(n) < 0.005 ? 'valor zero'
      : !type ? 'sem tipo (income ou expense)' : (NOT_SPENDING.find(([re]) => re.test(description)) || [])[1];
    if (why) return left_out.push({ line, day: it.day ?? null, amount: Number.isFinite(n) ? r2(Math.abs(n)) : it.amount ?? null, description, reason: why });
    ok.push({ line, type, amount: r2(Math.abs(n)), category: CATS.get(catKey(it.category)) || 'Outros', description, day: it.day });
  });
  // o que já existe: primeiro o mesmo dia; depois, lançamento de conta recorrente com até 3 dias de diferença
  // (o banco paga o salário no dia útil, a recorrência lança no dia marcado). Cada lançamento existente casa uma vez só,
  // então duas compras iguais no mesmo dia continuam sendo duas.
  const found = [];
  if (ok.length) {
    const days = ok.map(x => x.day).sort();
    const pool = db.prepare('SELECT * FROM finance_entries WHERE user_id=? AND day BETWEEN ? AND ?').all(u.id, addDays(days[0], -3), addDays(days[days.length - 1], 3));
    const taken = new Set(), same = (e, x) => !taken.has(e.id) && e.type === x.type && Math.abs(e.amount - x.amount) < 0.005;
    for (const near of [false, true]) ok.forEach((x, i) => {
      if (found[i]) return;
      const e = pool.find(e => same(e, x) && (near ? e.recurring_id && Math.abs(diffDays(e.day, x.day)) <= 3 : e.day === x.day));
      if (e) { taken.add(e.id); found[i] = e; }
    });
  }
  const ins = db.prepare('INSERT INTO finance_entries (id,user_id,type,amount,category,description,day) VALUES (?,?,?,?,?,?,?)'), created = [];
  ok.forEach((x, i) => { if (found[i]) return; const id = uid(); ins.run(id, u.id, x.type, x.amount, x.category, x.description, x.day); created.push(id); });
  const total = t => r2(sum(ok.filter(x => x.type === t).map(x => x.amount)));
  return {
    added: created.length,
    already_there: ok.filter((x, i) => found[i]).map(x => ({ line: x.line, day: x.day, type: x.type, amount: x.amount, description: x.description })),
    left_out,
    statement_totals: { income: total('income'), expense: total('expense') },
    entries: created.map(id => X.entry(own('finance_entries', id, u, 'Entry'))),
  };
});
route('DELETE', '/api/finance/entries/:id', { tag: 'Finance', summary: 'Apaga um lançamento.' }, ({ u, params }) => { own('finance_entries', params.id, u, 'Entry'); db.prepare('DELETE FROM finance_entries WHERE id=?').run(params.id); return { deleted: params.id }; });
route('GET', '/api/finance/recurring', { tag: 'Finance', summary: 'Contas e receitas recorrentes.' }, ({ u }) => db.prepare('SELECT * FROM finance_recurring WHERE user_id=?').all(u.id).map(X.recurring));
route('DELETE', '/api/finance/recurring/:id', { tag: 'Finance', summary: 'Para uma recorrência (os lançamentos já feitos ficam).' }, ({ u, params }) => { own('finance_recurring', params.id, u, 'Recurring'); db.prepare('DELETE FROM finance_recurring WHERE id=?').run(params.id); return { deleted: params.id }; });
route('GET', '/api/finance/savings-goals', { tag: 'Finance', summary: 'Caixinhas (metas de poupança).' }, ({ u }) => db.prepare('SELECT * FROM savings_goals WHERE user_id=?').all(u.id).map(X.savings));
route('POST', '/api/finance/savings-goals', { status: 201, tag: 'Finance', summary: 'Cria uma caixinha.', body: { name: 'Viagem', target: 3000 } }, ({ u, body }) => {
  const b = pick(body, { name: 'string!', target: 'number!', saved: 'number' }); if (b.target <= 0) throw bad('target must be > 0');
  const id = uid(); db.prepare('INSERT INTO savings_goals (id,user_id,name,target,saved) VALUES (?,?,?,?,?)').run(id, u.id, b.name, b.target, b.saved || 0);
  return X.savings(own('savings_goals', id, u, 'Savings goal'));
});
for (const [verb, sign, label] of [['deposit', 1, 'Guarda'], ['withdraw', -1, 'Retira']]) route('POST', `/api/finance/savings-goals/:id/${verb}`, { tag: 'Finance', summary: `${label} um valor na caixinha.`, body: { amount: 100 } }, ({ u, params, body }) => {
  const g = own('savings_goals', params.id, u, 'Savings goal'), b = pick(body, { amount: 'number!' }); if (b.amount <= 0) throw bad('amount must be > 0');
  db.prepare('UPDATE savings_goals SET saved=MAX(0, saved + ?) WHERE id=?').run(sign * b.amount, g.id); return X.savings(own('savings_goals', g.id, u, 'Savings goal'));
});
route('DELETE', '/api/finance/savings-goals/:id', { tag: 'Finance', summary: 'Apaga uma caixinha.' }, ({ u, params }) => { own('savings_goals', params.id, u, 'Savings goal'); db.prepare('DELETE FROM savings_goals WHERE id=?').run(params.id); return { deleted: params.id }; });
