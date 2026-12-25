// Tela Diário: entradas e emoções.
import { moduleRoutes } from '../../http/router.ts';
import { list, read, required, text } from '../../http/validate.ts';
import { isMonth } from '../../lib/dates.ts';
import * as diary from './diary.service.ts';

const route = moduleRoutes('diary');

route('GET', '/api/diary', {
  tag: 'Diary', summary: 'Entradas do diário. Filtre por mês ou ano.', query: { month: 'YYYY-MM (opcional)', year: 'YYYY (opcional)' },
}, ({ user, query }) => diary.entries(user, isMonth(query.month) ? query.month : /^\d{4}$/.test(query.year ?? '') ? query.year! : ''));

route('GET', '/api/diary/:day', { tag: 'Diary', summary: 'A entrada de um dia.' }, ({ user, params }) => diary.entry(user, params.day));

route('PUT', '/api/diary/:day', {
  tag: 'Diary',
  summary: 'Escreve ou reescreve a entrada de um dia (até 3 dias atrás). Só a entrada nova de hoje dá +10 XP. emotions usa os nomes de settings.emotions.',
  body: { text: 'Hoje foi um dia bom…', gratitude: ['Saúde', 'Família', 'Café'], milestone: 'Corri 5 km sem parar', emotions: ['Calma', 'Foco'] },
}, ({ xp, params, body }) => diary.write(xp, params.day, read(body, { text: required(text), gratitude: list, milestone: text, emotions: list })));

route('PUT', '/api/diary-emotions', {
  tag: 'Diary', summary: 'Define as listas de emoções dos três grupos: quero cultivar, observar e reduzir.', body: { cultivate: ['Calma', 'Gratidão'], observe: ['Ansiedade'], reduce: ['Raiva'] },
}, ({ user, body }) => diary.setEmotions(user, read(body, { cultivate: list, observe: list, reduce: list })));
