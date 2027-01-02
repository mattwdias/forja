// Teste de fumaça: passa pelas telas pela API, como uma pessoa usaria. Precisa do servidor ligado, num banco de teste.
//   node test/smoke.ts http://127.0.0.1:3999
//   direto no API Gateway com CDN:  FORJA_ORIGIN_SECRET=... node test/smoke.ts https://<api>/prod
import crypto from 'node:crypto';
import type {
  CourseLinkDto, Identity,
  AnswerDto, ApiTokenDto, AssistantInfo, ChannelingDto, ConversationDto, ExtensionDto, FinanceEntryDto, GoalActionDto, GoalDto, HabitDto, MusicSettings, Note, NoteGraph, NoteImport, NoteSummary, OfflineDto, OfflineSync, PasskeyDto, PasskeySignInOptions, PasskeySignUpOptions, PersonaDto, PersonaPreview,
  PersonaTemplate, QuestDraft, QuestDto, RecurringDto, ReminderDto, RoteiroStart, RoutineBlockDto, SavingsGoalDto, ShortsSession, StateDto, UserDto, ViceDto, VideoCategoryDto, VideoDto, VisionItemDto, WeeklyPlanDto, WorkoutPlanDto,
} from '../../shared/api.types.ts';
import { addDays } from '../src/lib/dates.ts';

const base = process.argv[2] || 'http://127.0.0.1:3000';
const origin: Record<string, string> = process.env.FORJA_ORIGIN_SECRET ? { 'x-forja-origin': process.env.FORJA_ORIGIN_SECRET } : {};
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const email = `t${Date.now()}@x.com`, password = 'segredo1';

let token = '', calls = 0, failures = 0;
type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** Chama a API, confere o status e devolve os dados (nas gravações, o que vem em `data`). */
async function call<T = unknown>(method: Method, path: string, body?: unknown, expected: number | number[] = [200, 201]): Promise<T> {
  calls++;
  const response = await fetch(base + path, {
    method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...origin }, body: body ? JSON.stringify(body) : undefined,
  });
  const answer = await response.json().catch(() => null) as (T & { data?: T; effects?: unknown }) | null;
  check(`${method} ${path} respondeu ${response.status}`, [expected].flat().includes(response.status), answer);
  return answer?.effects && answer.data !== undefined ? answer.data : answer as T;
}
const get = <T = unknown>(path: string) => call<T>('GET', path);
const post = <T = unknown>(path: string, body?: unknown, expected?: number | number[]) => call<T>('POST', path, body, expected);
const refuses = (status: number | number[], method: Method, path: string, body?: unknown) => call(method, path, body, status);

function check(what: string, ok: boolean, detail?: unknown): void {
  if (ok) return;
  failures++;
  console.log('FALHOU', what, JSON.stringify(detail ?? '').slice(0, 300));
}
async function as<T>(otherToken: string, work: () => Promise<T>): Promise<T> {
  const mine = token;
  token = otherToken;
  try { return await work(); } finally { token = mine; }
}

/* ---------- conta ---------- */
await refuses(400, 'POST', '/api/auth/register', { email, password: 'abc' });
token = (await post<{ token: string }>('/api/auth/register', { email, password, name: 'Teste' }, 201)).token;
await refuses(409, 'POST', '/api/auth/register', { email, password });
token = (await post<{ token: string }>('/api/auth/login', { email, password })).token;
const agent = (await post<ApiTokenDto & { token: string }>('/api/auth/tokens', { name: 'agente' }, 201)).token;
await as(agent, () => get('/api/auth/me'));
await get('/api/auth/tokens');
await post('/api/demo');

/* ---------- todas as leituras, com os dados de exemplo ---------- */
for (const path of [
  'dashboard', 'state', 'profile', 'progress', 'xp/events?limit=5', 'badges', 'stats', 'rules', 'catalog', 'checklist', 'habits', 'diary?month=2026-12', 'quests?status=all', 'vices', 'routine/blocks', 'routine/day',
  'challenges', 'channelings', 'channelings/actions', 'egos/today', 'egos/reflections', 'calendar', 'workouts/plans', 'workouts/sessions', 'workouts/progress', 'finance/summary', 'finance/entries', 'finance/recurring',
  'finance/savings-goals', 'identity', 'goals', 'goals?status=all', 'weeks/current', 'weeks', 'vision-board', 'videos/categories', 'videos/feed', 'videos/favorites', 'videos/search?q=ingles', 'export',
]) await get(`/api/${path}`);
const state = await get<StateDto>('/api/state'), { today } = state, firstGoal = state.goals[0]!;

/* ---------- hábitos ---------- */
{
  const habit = await post<HabitDto>('/api/habits', { label: 'Beber água', type: 'number', goal: 8, unit: 'copos' }, 201), path = `/api/habits/${habit.id}`;
  await post(`${path}/increment`, { amount: 3 });
  await post(`${path}/check`, {});
  await post(`${path}/uncheck`);
  await call('PATCH', path, { goal: 10 });
  await get(path);
  await refuses(400, 'POST', '/api/habits', { label: 'X', frequency: 'weekdays', weekdays: [] });
  for (const { id } of state.habits.filter(({ frequency }) => frequency === 'daily')) await post(`/api/habits/${id}/check`, {});
  await call('DELETE', path);
}

/* ---------- diário ---------- */
await call('PUT', `/api/diary/${today}`, { text: 'Teste', gratitude: ['a'], emotions: ['Calma'] });
await refuses(409, 'PUT', '/api/diary/2020-01-01', { text: 'velho' });
await get(`/api/diary/${today}`);
await call('PUT', '/api/diary-emotions', { cultivate: ['Calma', 'Coragem'] });

/* ---------- quests ---------- */
{
  const quest = await post<QuestDto>('/api/quests', { title: 'Q', difficulty: 'legendary', steps: ['a', 'b'], repeat: 'weekly' }, 201), path = `/api/quests/${quest.id}`;
  await post(`${path}/steps/0/toggle`);
  await call('PATCH', path, { detail: 'd' });
  const { next_round } = await post<{ next_round: QuestDto }>(`${path}/complete`);
  await post(`/api/quests/${next_round.id}/abandon`);
  await refuses(400, 'POST', '/api/quests', { title: 'Q', difficulty: 'impossible' });

  // gerar quest: um rascunho (sem IA, vem da lista pronta), que só vira quest ao aceitar
  await call('PATCH', '/api/profile', { city: 'Recife' });
  const draft = await post<QuestDraft>('/api/quests/generate', { category: 'evento' });
  check('o rascunho vem completo e sem lacunas', !!draft.title && draft.steps.length > 0 && draft.category === 'evento' && !!draft.due_day && !/[{}]/.test(draft.detail + draft.steps.join('')), draft);
  const other = await post<QuestDraft>('/api/quests/generate', { category: 'evento', exclude: [draft.title] });
  check('exclude não repete a quest', other.title !== draft.title, other);
  await refuses(400, 'POST', '/api/quests/generate', { category: 'xyz' });
  const { title, detail, difficulty, category, steps, due_day } = draft;
  const accepted = await post<QuestDto>('/api/quests', { title, detail, difficulty, category, steps, due_day }, 201);
  check('a quest aceita guarda a categoria', accepted.category === 'evento', accepted);
  await call('DELETE', `/api/quests/${accepted.id}`);
}

/* ---------- vícios ---------- */
{
  const vice = await post<ViceDto>('/api/vices', { name: 'Teste vício', clean_days: 3 }, 201), path = `/api/vices/${vice.id}`;
  const afterFirst = await post<ViceDto>(`${path}/relapses`, { trigger: 'Tédio' }, 201), first = afterFirst.relapses[0]!;
  await post(`${path}/relapses/${first.id}/review`, { lesson: 'ok' });
  await call('PATCH', path, { focus: true, plan: 'Celular fora do quarto' });
  check('o plano do vício fica guardado', (await get<ViceDto[]>('/api/vices'))[0]!.plan === 'Celular fora do quarto');
  const { relapse_id } = await post<{ relapse_id: string }>(`${path}/relapses`, { trigger: 'Solidão' }, 201);
  await refuses(409, 'DELETE', `${path}/relapses/${first.id}`);
  const undone = await call<ViceDto>('DELETE', `${path}/relapses/${relapse_id}`);
  check('desfazer a recaída volta o contador', undone.relapses.length === 1 && undone.clean_since_ts === afterFirst.clean_since_ts, undone);
  const channeling = await post<ChannelingDto>('/api/channelings', { urge_before: 8, urge_after: 3, action: 'Banho gelado', vice_id: vice.id }, 201);
  check('o Fluir fica ligado ao vício', channeling.vice_id === vice.id, channeling);
  await refuses(404, 'POST', '/api/channelings', { urge_before: 8, urge_after: 3, action: 'x', vice_id: 'nope' });
  await call('DELETE', path);
}

/* ---------- rotina, desafios, Fluir e egos ---------- */
{
  const block = await post<RoutineBlockDto>('/api/routine/blocks', { name: 'Bloco', start: '10:00', end: '11:00', category: 'study', weekdays: [1] }, 201);
  await refuses(400, 'PATCH', `/api/routine/blocks/${block.id}`, { end: '09:00' });
  await call('DELETE', `/api/routine/blocks/${block.id}`);
  await refuses(409, 'POST', '/api/challenges/monk-mode/start');
  await post('/api/challenges/active/rules/0/toggle');
  await post('/api/challenges/active/quit');
  await post('/api/challenges/monk-mode/start', undefined, 201);
  await post('/api/channelings', { urge_before: 8, urge_after: 2, action: 'Banho gelado' }, 201);
  await refuses(400, 'POST', '/api/channelings', { urge_before: 11, urge_after: 2, action: 'x' });
  await call('PUT', '/api/egos/reflection', { winner: 'good' });
  await call('PATCH', '/api/egos', { good_name: 'Leão' });
  await get(`/api/calendar/${today}`);
}

/* ---------- treinos ---------- */
{
  const plan = await post<WorkoutPlanDto>('/api/workouts/plans', { name: 'P', exercises: [{ name: 'Agachamento', sets: 3, reps: 10, weight_kg: 80 }] }, 201);
  await post('/api/workouts/sessions', { plan_id: plan.id, duration_minutes: 40, sets: [{ exercise: 'Agachamento', weight_kg: 80, reps: 10 }] }, 201);
  await call('PATCH', `/api/workouts/plans/${plan.id}`, { rest_seconds: 60 });
  await call('DELETE', `/api/workouts/plans/${plan.id}`);
}

/* ---------- finanças ---------- */
{
  interface Statement { added: number; entries: FinanceEntryDto[]; already_there: unknown[]; left_out: unknown[]; statement_totals: { expense: number } }
  type Repeating = FinanceEntryDto & { recurring: RecurringDto };
  const removeEntry = ({ id }: FinanceEntryDto) => call('DELETE', `/api/finance/entries/${id}`);

  await removeEntry(await post('/api/finance/entries', { type: 'expense', amount: 10, category: 'Lazer' }, 201));
  const bill = await post<Repeating>('/api/finance/entries', { type: 'expense', amount: 50, category: 'Contas', repeat: 'month', day: '2026-10-01' }, 201);
  await call('DELETE', `/api/finance/recurring/${bill.recurring.id}`);
  const savings = `/api/finance/savings-goals/${(await post<SavingsGoalDto>('/api/finance/savings-goals', { name: 'S', target: 100 }, 201)).id}`;
  await post(`${savings}/deposit`, { amount: 150 });
  await post(`${savings}/withdraw`, { amount: 20 });
  await call('DELETE', savings);

  // extrato: vários de uma vez, sem repetir o que já está lançado
  const statement = await post<Statement>('/api/finance/import', { items: [
    { day: today, type: 'expense', amount: '12,37', description: 'Padaria', category: 'alimentacao' },
    { day: today, type: 'expense', amount: 12.37, description: 'Padaria', category: 'Alimentação' },
    { day: today, type: 'expense', amount: 'R$ 1.234,56', description: 'Pagamento de fatura', category: 'Contas' },
    { day: '2999-01-01', type: 'income', amount: 10, description: 'Futuro' },
    { day: today, amount: -29.91, description: 'Sem tipo, valor negativo', category: 'Lazer' },
  ] });
  check('o extrato entra', statement.added === 3 && statement.left_out.length === 2 && statement.entries[0]!.category === 'Alimentação' && statement.statement_totals.expense === 54.65, statement);
  const again = await post<Statement>('/api/finance/import', { items: ['Padaria de novo', 'Padaria', 'Terceira'].map(description => ({ day: today, type: 'expense', amount: 12.37, description })) });
  check('o extrato repetido não duplica', again.added === 1 && again.already_there.length === 2, again);
  const salary = await post<Repeating>('/api/finance/entries', { type: 'income', amount: 4321.09, category: 'Salário', repeat: 'month', day: today }, 201);
  const near = await post<Statement>('/api/finance/import', { items: [{ day: addDays(today, -2), type: 'income', amount: 4321.09, description: 'Salário empresa' }] });
  check('o extrato reconhece a conta recorrente', near.added === 0 && near.already_there.length === 1, near);
  await refuses(400, 'POST', '/api/finance/import', { items: [] });
  await call('DELETE', `/api/finance/recurring/${salary.recurring.id}`);
  const salaries = (await get<FinanceEntryDto[]>('/api/finance/entries')).filter(({ recurring_id }) => recurring_id === salary.recurring.id);
  for (const entry of [...statement.entries, ...again.entries, ...salaries]) await removeEntry(entry);
}

/* ---------- metas, semana e vision board ---------- */
{
  await call('PUT', '/api/identity', { who_i_am: 'Eu', i_sustain: ['a'] });
  const grouped = await call<Identity>('PUT', '/api/identity', { who_i_am: 'Eu', i_sustain: [{ title: 'Para minha companheira', items: ['Presença'] }, { title: 'Sem itens', items: [] }] });
  check('os grupos do que sustento voltam como foram salvos, inclusive o que ainda não tem itens', JSON.stringify(grouped.i_sustain) === JSON.stringify([{ title: 'Para minha companheira', items: ['Presença'] }, { title: 'Sem itens', items: [] }]), grouped);
  const { id } = await post<GoalDto>('/api/goals', { title: 'Meta', area: 'health', metric_start: 0, metric_target: 10, metric_current: 2, if_then_plan: 'se X, Y' }, 201), path = `/api/goals/${id}`;
  const action = await post<GoalActionDto>(`${path}/actions`, { title: 'Ação 1', due_day: today }, 201);
  await call('PATCH', `${path}/actions/${action.id}`, { status: 'done' });
  await post(`${path}/actions/${action.id}/schedule`, { weekdays: [2], start: '19:00', end: '20:00', category: 'study' }, 201);
  await post(`${path}/habits`, { label: 'Hábito da meta', frequency: 'daily' }, 201);
  await call('PATCH', path, { metric_current: 5 });
  const goal = await get<GoalDto>(path);
  check('a meta mostra hábito, bloco e progresso', goal.habits.length === 1 && goal.routine_blocks.length === 1 && goal.metric?.percent === 50, goal);
  await call('PUT', `/api/weeks/${today}`, { priorities: [id], focus: 'f' });
  await refuses(400, 'PUT', `/api/weeks/${today}`, { priorities: [id, id, id, id] });
  await refuses(400, 'POST', `/api/weeks/${today}/review`, {});
  await refuses(400, 'POST', `/api/weeks/${today}/review`, { feeling: 6 });
  await refuses(404, 'POST', `/api/weeks/${today}/review`, { rethink: ['nao-existe'] });
  const reviewWeek = async (review: object) => (await post<WeeklyPlanDto>(`/api/weeks/${today}/review`, review)).review;
  const feltOnly = await reviewWeek({ feeling: 2 });
  check('dizer como está já é a revisão', feltOnly.feeling === 2 && !!feltOnly.reviewed_at, feltOnly);
  const full = await reviewWeek({ went_well: 'w', got_stuck: 't', rethink: [id] });
  check('a revisão completa guarda o que já havia', full.feeling === 2 && full.went_well === 'w' && full.rethink.join() === id, full);
  const cleared = await reviewWeek({ got_stuck: '', rethink: [] });
  check('dá para apagar um texto e voltar a querer a meta', cleared.got_stuck === '' && cleared.went_well === 'w' && !cleared.rethink.length, cleared);
  for (const change of ['achieve', 'reopen', 'drop']) await post(`${path}/${change}`);

  const picture = await post<VisionItemDto>('/api/vision-board', { kind: 'image', text: 'legenda', image_data_url: PNG, goal_id: id }, 201);
  await refuses(400, 'POST', '/api/vision-board', { kind: 'image' });
  const media = await fetch(base + picture.image, { headers: origin });
  check('a imagem abre', media.status === 200, media.status);
  await call('PATCH', `/api/vision-board/${picture.id}`, { text: 'nova' });
  await call('PUT', '/api/vision-board/order', { ids: [picture.id] });
  await call('DELETE', `/api/vision-board/${picture.id}`);
  await call('DELETE', path);
}

/* ---------- perfil ---------- */
await call('PATCH', '/api/profile', { accent_color: '#38bdf8', background_preset: 'aurora', timezone: 'America/Sao_Paulo' });
await refuses(400, 'PATCH', '/api/profile', { timezone: 'Mars/Base' });
await call('PUT', '/api/profile/avatar', { data_url: PNG });
await call('PUT', '/api/profile/background', { data_url: PNG });
await call('DELETE', '/api/profile/background');
await post('/api/profile/tips-seen', { screen: 'inicio' });
await refuses(409, 'POST', '/api/progress/prestige');

/* ---------- vídeos (sem rede: só a parte local) ---------- */
{
  const [category] = await get<VideoCategoryDto[]>('/api/videos/categories'), [first, second] = await get<VideoDto[]>(`/api/videos/feed?category_id=${category!.id}`);
  await call('PUT', `/api/videos/${first!.youtube_id}/watched`);
  await call('PUT', `/api/videos/${second!.youtube_id}/favorite`);
  await call('DELETE', `/api/videos/${first!.youtube_id}/watched`);
  const favorites = () => get<VideoDto[]>('/api/videos/favorites'), loose = 'zzzzzzzzzzz';
  const again = await post<VideoDto>('/api/videos/favorites', { url: `https://youtu.be/${first!.youtube_id}?si=x` }, 201);
  check('o link de um vídeo que já veio do canal só ganha a estrela', again.favorite && again.channel_id === first!.channel_id && (await favorites()).filter(video => video.youtube_id === first!.youtube_id).length === 1, again);
  await refuses(400, 'POST', '/api/videos/favorites', { url: 'https://vimeo.com/123' });
  await refuses(404, 'PUT', `/api/videos/${loose}/favorite`);
  const { id } = await post<VideoCategoryDto>('/api/videos/categories', { name: 'Nova' }, 201);
  await refuses(400, 'POST', '/api/videos/channels', { category_id: id, youtube_channel: '@handle' });
  const moved = category!.channels[0]!, where = async () => (await get<VideoCategoryDto[]>('/api/videos/categories')).find(({ channels }) => channels.some(channel => channel.id === moved.id));
  await call('PATCH', `/api/videos/channels/${moved.id}`, { category_id: id });
  const now = await where();
  check('o canal muda de categoria com os vídeos dele', now?.id === id && now.channels[0]!.videos === moved.videos && (await get<VideoDto[]>(`/api/videos/feed?category_id=${id}`)).every(video => video.channel_id === moved.id), now);
  await refuses(404, 'PATCH', `/api/videos/channels/${moved.id}`, { category_id: 'categoria-que-nao-existe' });
  await refuses(400, 'PATCH', `/api/videos/channels/${moved.id}`, {});
  await call('PATCH', `/api/videos/channels/${moved.id}`, { category_id: category!.id });
  check('e volta', (await where())?.id === category!.id);
  await call('DELETE', `/api/videos/categories/${id}`);
}

/* ---------- cursos: links de fora, sem vídeo ---------- */
{
  const course = await post<CourseLinkDto>('/api/videos/courses', { url: 'https://www.alura.com.br/curso-online-python' }, 201);
  check('curso sem título usa o nome do site', course.title === 'alura.com.br' && course.platform === 'alura.com.br', course);
  await refuses(400, 'POST', '/api/videos/courses', { url: 'javascript:alert(1)' });
  await refuses(400, 'POST', '/api/videos/courses', { url: 'não é um link' });
  await call('PATCH', `/api/videos/courses/${course.id}`, { title: 'Python básico' });
  check('curso aparece na lista com o nome novo', (await get<CourseLinkDto[]>('/api/videos/courses')).some(({ id, title }) => id === course.id && title === 'Python básico'));
  await call('DELETE', `/api/videos/courses/${course.id}`);
  const kept = await post<CourseLinkDto>('/api/videos/courses', { url: 'https://www.udemy.com/course/x' }, 201);
  await call('PUT', `/api/videos/courses/${kept.id}/secret`, { login: 'aluno@exemplo.com', password: 'senha do curso' });
  const secret = await get<{ login: string; password: string }>(`/api/videos/courses/${kept.id}/secret`);
  check('login e senha voltam para a sessão logada', secret.login === 'aluno@exemplo.com' && secret.password === 'senha do curso', secret);
  check('senha do curso não sai na lista', !JSON.stringify(await get<CourseLinkDto[]>('/api/videos/courses')).includes('senha do curso'));
  await call('PUT', `/api/videos/courses/${kept.id}/secret`, { login: '', password: '' });
  check('campos em branco são aceitos', (await get<{ login: string; password: string }>(`/api/videos/courses/${kept.id}/secret`)).password === '');
  await call('DELETE', `/api/videos/courses/${kept.id}`);
  check('curso apagado sai da lista', !(await get<CourseLinkDto[]>('/api/videos/courses')).some(({ id }) => id === course.id));
}

/* ---------- curso ligado a meta, concluído e certificado ---------- */
{
  const course = await post<CourseLinkDto>('/api/videos/courses', { url: 'https://www.udemy.com/course/teste-metas' }, 201);
  const linked = await call<CourseLinkDto>('PATCH', `/api/videos/courses/${course.id}`, { goal_id: firstGoal.id });
  check('curso ligado a uma meta mostra o nome dela', linked.goal_id === firstGoal.id && linked.goal_title === firstGoal.title, linked);
  check('a meta lista o curso', (await get<GoalDto>(`/api/goals/${firstGoal.id}`)).courses.some(({ id }) => id === course.id));
  await refuses(404, 'PATCH', `/api/videos/courses/${course.id}`, { goal_id: 'meta-que-nao-existe' });

  const done = await call<CourseLinkDto>('PATCH', `/api/videos/courses/${course.id}`, { done: true });
  check('marcar concluído grava a data', done.done_at !== null, done);
  check('desmarcar limpa a data', (await call<CourseLinkDto>('PATCH', `/api/videos/courses/${course.id}`, { done: false })).done_at === null);

  const pdf = Buffer.from('%PDF-1.4 certificado de teste');
  const sent = await fetch(base + `/api/videos/courses/${course.id}/certificate`, {
    method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/pdf', 'x-filename': encodeURIComponent('certificado.pdf'), ...origin }, body: pdf,
  });
  const withFile = (await sent.json() as { data: CourseLinkDto }).data; // respostas de escrita vêm em { data, effects }
  check('certificado anexado aparece no curso', sent.status === 201 && withFile.certificate?.name === 'certificado.pdf', withFile);
  const served = await fetch(base + withFile.certificate!.url, { headers: origin });
  check('o certificado é servido como PDF', served.headers.get('content-type') === 'application/pdf' && Buffer.from(await served.arrayBuffer()).equals(pdf));
  const text = await fetch(base + `/api/videos/courses/${course.id}/certificate`, {
    method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'text/plain', ...origin }, body: Buffer.from('não é certificado'),
  });
  check('tipo de arquivo que não é certificado é recusado', text.status === 400);
  await call('DELETE', `/api/videos/courses/${course.id}/certificate`);
  check('tirar o certificado limpa o curso', (await get<CourseLinkDto[]>('/api/videos/courses')).find(({ id }) => id === course.id)?.certificate === null);

  const note = await post<Note>('/api/notes', { title: 'Anotações do curso', body: 'resumo', links: [{ type: 'course', id: course.id }] }, 201);
  const linkedNote = await get<{ linked_items: { type: string; id: string }[] }>(`/api/notes/${note.id}`);
  check('nota ligada ao curso mostra o curso', linkedNote.linked_items.some(({ type, id }) => type === 'course' && id === course.id), linkedNote.linked_items);
  await call('DELETE', `/api/notes/${note.id}`);

  await call('PATCH', `/api/videos/courses/${course.id}`, { goal_id: null });
  check('soltar da meta tira o curso da lista da meta', !(await get<GoalDto>(`/api/goals/${firstGoal.id}`)).courses.some(({ id }) => id === course.id));
  await call('DELETE', `/api/videos/courses/${course.id}`);
}

/* ---------- notas ---------- */
{
  const noteA = await post<Note>('/api/notes', { title: 'Nota A', body: 'oi [[Nota B]]', folder: 'Teste', tags: 'x, #y', links: [{ type: 'goal', id: firstGoal.id }] }, 201);
  const noteB = await post<Note>('/api/notes', { title: 'Nota B', body: '# B' }, 201), { backlinks } = await get<Note>(`/api/notes/${noteB.id}`);
  check('a nota tem tags, ligações e quem a cita', noteA.tags.join() === 'x,y' && noteA.linked_items.length === 1 && backlinks.some(({ id }) => id === noteA.id), noteA);
  await call('PATCH', `/api/notes/${noteA.id}`, { body: '', pinned: true });
  await call('PUT', `/api/notes/${noteA.id}/links`, { links: [{ type: 'note', id: noteB.id }, { type: 'routine_block', id: state.routine_blocks[0]!.id }] });
  await refuses(400, 'PUT', `/api/notes/${noteA.id}/links`, { links: [{ type: 'planet', id: 'x' }] });
  await get('/api/notes?q=nota');
  await get('/api/notes/folders');
  await get('/api/notes/link-targets');
  check('o mapa tem ligações', (await get<NoteGraph>('/api/notes/graph')).edges.length > 0);
  await get('/api/notes/bundles');
  const imported = await post<NoteImport>('/api/notes/import', { files: [{ path: 'Pasta/Arquivo.md', content: '---\napple-note-id: zz\n---\nCorpo' }] });
  check('o arquivo .md vira nota', imported.created === 1, imported);
  await refuses([400, 404], 'POST', '/api/notes/bundles/..%2Fetc/import');
  await call('DELETE', `/api/notes/${noteB.id}`);
  await testVault(noteA);
}

/** Cofre: a nota guardada some da lista, da busca, do mapa, das ligações, das metas e da IA; abre com a senha do login, só na sessão que abriu. */
async function testVault(cited: Note): Promise<void> {
  const body = 'texto zebrafino [[Nota A]]', { id } = await post<Note>('/api/notes', { title: 'Segredo do cofre', body, links: [{ type: 'goal', id: firstGoal.id }] }, 201), path = `/api/notes/${id}`;
  const isIt = (item: { id: string }) => item.id === id;
  const whereItShows = async () => ({
    list: (await get<NoteSummary[]>('/api/notes?limit=1000')).some(isIt),
    search: (await get<NoteSummary[]>('/api/notes?q=zebrafino')).length > 0,
    graph: (await get<NoteGraph>('/api/notes/graph')).nodes.some(({ ref_id }) => ref_id === id),
    targets: (await get<{ id: string }[]>('/api/notes/link-targets')).some(isIt),
    backlinks: (await get<Note>(`/api/notes/${cited.id}`)).backlinks.some(isIt),
    goal: (await get<GoalDto>(`/api/goals/${firstGoal.id}`)).notes.some(isIt),
    ai: JSON.stringify(await post('/api/assistant/tools/search_notes', { query: 'zebrafino' })).includes('zebrafino'),
  });
  const unlock = (attempt = password, expected?: number) => post<{ open: boolean; count: number }>('/api/notes/vault/unlock', { password: attempt }, expected);

  check('guardar não devolve o conteúdo', (await call<Partial<Note>>('PATCH', path, { hidden: true })).body === undefined);
  const locked = await whereItShows();
  check('trancada, não aparece em lugar nenhum', !Object.values(locked).includes(true), locked);
  await refuses(403, 'GET', path);
  await refuses(403, 'GET', '/api/notes?vault=true');
  await refuses(403, 'GET', '/api/export'); // o backup leva o cofre: trancado, não sai
  await as(agent, () => refuses(403, 'GET', '/api/export'));
  await refuses(403, 'PATCH', path, { hidden: false });
  check('o cofre começa fechado', !(await get<{ open: boolean }>('/api/notes/vault')).open);
  await unlock('errada99', 403);
  await as(agent, () => unlock(password, 403)); // token de API não abre

  const opened = await unlock();
  check('a senha abre o cofre', opened.open && opened.count === 1, opened);
  const inside = await get<NoteSummary[]>('/api/notes?vault=true');
  check('aberto, lista só o que está guardado', inside.length === 1 && isIt(inside[0]!) && inside[0]!.hidden, inside);
  check('aberto, dá para ler', (await get<Note>(path)).body === body);
  const { tables } = await get<{ tables: { notes: { id: string; hidden: number }[] } }>('/api/export');
  check('aberto, vai no backup', tables.notes.some(note => isIt(note) && note.hidden === 1));
  const open = await whereItShows();
  check('aberto, continua fora do resto do app', !open.list && !open.search && !open.graph && !open.ai, open);
  await as(agent, () => refuses(403, 'GET', path)); // aberto só para a sessão que abriu
  await post('/api/notes/vault/lock');
  await refuses(403, 'GET', path);

  await unlock();
  await call('PATCH', path, { hidden: false });
  await post('/api/notes/vault/lock');
  check('fora do cofre, volta para a busca', (await get<NoteSummary[]>('/api/notes?q=zebrafino')).some(isIt));
  await call('DELETE', path);
}

/* ---------- personas: prompt próprio e notas como base de conhecimento; a nota privada nunca entra ---------- */
{
  const training = await post<Note>('/api/notes', { title: 'Treino da semana', folder: 'Academia/Fichas', tags: ['treino'], body: 'Supino 4x8' });
  await post('/api/notes', { title: 'Particular', folder: 'Academia', tags: ['privada'], body: 'não vai para a IA' });
  const byTitle = await post<{ result: { found: boolean } }>('/api/assistant/tools/read_note', { title: 'Particular' });
  check('a nota privada não abre nem pelo título inteiro', byTitle.result.found === false, byTitle);
  const templates = await get<PersonaTemplate[]>('/api/personas/templates'), sources = [{ kind: 'folder', value: 'Academia' }];
  check('o modelo sugere a nota de treino', templates.length === 3 && templates.find(({ key }) => key === 'personal')!.suggested_sources.some(({ value }) => value === training.id), templates);
  const preview = await post<PersonaPreview>('/api/personas/preview', { sources });
  check('a nota privada fica de fora', preview.notes.length === 1 && preview.private_skipped === 1, preview);
  await refuses(400, 'POST', '/api/personas/preview', { sources: [{ kind: 'note', value: 'nao-existe' }] });
  const persona = await post<PersonaDto>('/api/personas', { template: 'personal', sources }, 201);
  check('a persona nasce do modelo', persona.name === 'Personal trainer' && persona.knowledge.notes === 1 && persona.knowledge.mode === 'inline', persona);
  await call('PATCH', `/api/personas/${persona.id}`, { name: 'Personal', sources: [{ kind: 'tag', value: 'treino' }] });
  check('a persona muda de nome', (await get<PersonaDto[]>('/api/personas'))[0]!.name === 'Personal');
  const conversation = await post<ConversationDto>('/api/assistant/conversations', { persona_id: persona.id }, 201);
  check('a conversa é da persona', conversation.persona?.id === persona.id, conversation);
  await refuses(404, 'POST', '/api/assistant/conversations', { persona_id: 'nao-existe' });
  await call('DELETE', `/api/personas/${persona.id}`);
  await refuses(409, 'POST', '/api/assistant/messages', { content: 'oi', conversation_id: conversation.id }); // persona apagada: só para leitura
  await call('DELETE', `/api/assistant/conversations/${conversation.id}`);
}

/* ---------- shorts e música ---------- */
{
  const watch = (seconds: number) => post<ShortsSession>('/api/shorts/session/consume', { seconds }), start = await get<ShortsSession>('/api/shorts/session');
  check('a sessão de shorts começa com 5 minutos', !!start.deck?.length && start.remaining_seconds === 300, start);
  await call('PUT', `/api/shorts/${start.deck![0]!.youtube_id}/seen`);
  check('assistir gasta o tempo', (await watch(30)).remaining_seconds === 270);
  await call('PATCH', '/api/shorts/settings', { minutes: 1 });
  await watch(30);
  await watch(30);
  check('acabou o tempo, tranca', (await watch(30)).locked);
  check('trancado, não vem baralho', !(await get<ShortsSession>('/api/shorts/session')).deck);
  await refuses(400, 'PATCH', '/api/shorts/settings', { minutes: 0 });
  await get('/api/shorts?limit=5');
  check('os shorts não entram no feed', !(await get<(VideoDto & { is_short?: boolean })[]>('/api/videos/feed?per_channel=100&include_watched=true')).some(video => video.is_short));

  const TRACK = 'dQw4w9WgXcQ';
  await get('/api/music');
  const music = await call<MusicSettings>('PATCH', '/api/music', { volume: 150 });
  check('o volume para em 100', music.volume === 100 && music.tracks.length === 1, music);
  const added = await post<MusicSettings>('/api/music/tracks', { video: `https://youtu.be/${TRACK}`, title: 'Teste', artist: 'Alguém' }, 201);
  await post('/api/music/tracks', { video: TRACK }, 201); // repetida: não duplica
  const renamed = await call<MusicSettings>('PATCH', `/api/music/tracks/${TRACK}`, { title: 'Outro' });
  check('a faixa entra uma vez só', added.tracks.length === 2 && renamed.tracks.length === 2 && renamed.tracks[1]!.title === 'Outro', renamed);
  await refuses(400, 'POST', '/api/music/tracks', { video: 'nope' });
  check('a faixa sai', (await call<MusicSettings>('DELETE', `/api/music/tracks/${TRACK}`)).tracks.length === 1);
  await refuses(404, 'DELETE', `/api/music/tracks/${TRACK}`);
}

/* ---------- módulos ---------- */
{
  const enabled = async () => (await get<StateDto>('/api/state')).settings.modules;
  const { modules, presets } = await get<{ modules: { id: string; core?: boolean }[]; presets: unknown[] }>('/api/modules');
  check('a lista tem módulos e combinações', modules.some(({ id, core }) => id === 'checklist' && core) && presets.length > 0);
  await call('PUT', '/api/modules/quests', { enabled: false });
  check('o módulo desliga', (await enabled()).quests === false);
  await refuses(400, 'PUT', '/api/modules/checklist', { enabled: false });
  await refuses(404, 'PUT', '/api/modules/nope', { enabled: false });
  await call('PATCH', '/api/modules', { preset: 'essential' });
  const essential = await enabled();
  check('a combinação essencial liga só o básico', !!essential.finance && !!essential['vision-board'] && !!essential.assistant && !essential.quests, essential);
  await refuses(400, 'PATCH', '/api/modules', { modules: { notas: true, banana: true } });
  await call('PATCH', '/api/modules', { preset: 'complete' });
}

/* ---------- assistente e lembretes ---------- */
{
  // com a IA ligada (FORJA_LLM_KEY), as respostas vêm do modelo: só dá para conferir que veio alguma
  const { ai_connected } = await get<AssistantInfo>('/api/assistant');
  if (ai_connected) console.log('  (IA ligada: conferindo só que o assistente responde)');
  let conversation_id: string | undefined;
  const ask = async (content: string, voice?: boolean) => {
    const answer = await post<AnswerDto>('/api/assistant/messages', { content, voice, conversation_id });
    conversation_id = answer.conversation_id;
    return answer.reply;
  };
  const reminder = await ask('me lembra de ligar pro dentista amanhã às 10h');
  check('"me lembra" cria o lembrete', ai_connected ? !!reminder.content : reminder.intent === 'reminder' && /amanhã às 10:00/.test(reminder.content), reminder);
  for (const phrase of [
    'como está meu dia?', 'o que falta no checklist', 'minhas metas', 'metas de saúde', 'próximas ações', 'minha rotina de amanhã', 'quanto gastei este mês', 'quantos dias estou limpo', 'meu nível', 'quem eu sou',
    'meus lembretes', 'ajuda', 'anota uma ideia: testar o assistente', 'diário: escrito pelo assistente',
  ]) {
    const { content, intent } = await ask(phrase, true);
    check(`o assistente entende "${phrase}"`, !!content && (ai_connected || intent !== 'fallback'), content);
  }
  const conversation = `/api/assistant/conversations/${conversation_id}`, { messages } = await get<{ messages: unknown[] }>(conversation);
  check('a conversa guarda as mensagens', messages.length >= 30, messages.length);
  await call('PATCH', conversation, { title: 'Teste' });
  await get('/api/assistant/conversations');
  await get('/api/assistant');
  check('há ferramentas para agentes', (await get<unknown[]>('/api/assistant/tools')).length >= 15);
  check('a ferramenta roda pela API', Array.isArray((await post<{ result: unknown }>('/api/assistant/tools/search_notes', { query: 'leitura' })).result));
  await refuses(404, 'POST', '/api/assistant/tools/nope', {});
  await refuses(400, 'POST', '/api/assistant/tools/get_goal', {});

  const bill = await post<ReminderDto>('/api/reminders', { text: 'Pagar a luz', when: 'dia 15 às 9h' }), path = `/api/reminders/${bill.id}`;
  check('o lembrete entende a data', !!bill.due_at && bill.text === 'Pagar a luz', bill);
  await refuses(400, 'POST', '/api/reminders', { text: 'x', when: 'blablabla' });
  await call('PATCH', path, { when: 'sexta às 18h' });
  await post(`${path}/snooze`, { minutes: 5 });
  for (const change of ['notified', 'done', 'undone']) await post(`${path}/${change}`);
  check('a lista traz os lembretes', (await get<ReminderDto[]>('/api/reminders')).length >= 2);
  await get('/api/reminders?status=all&due=1');
  await call('DELETE', path);

  await call('PUT', '/api/modules/assistente', { enabled: false }); // o nome antigo ainda vale
  await refuses(409, 'POST', '/api/assistant/messages', { content: 'oi' });
  await call('PUT', '/api/modules/assistant', { enabled: true });
  await testAttachment(conversation_id, ai_connected);
  await refuses(400, 'POST', '/api/assistant/messages', { attachment_ids: ['nope'] });

  // roteiro do dia: a lista com o que falta, e a abertura uma vez por dia
  const plan = await get<{ items: { key: string }[]; pending: number }>('/api/assistant/roteiro');
  check('o roteiro tem o checklist', plan.items.some(({ key }) => key === 'checklist') && typeof plan.pending === 'number', plan);
  const opening = await post<RoteiroStart>('/api/assistant/roteiro/start', {}), repeated = await post<RoteiroStart>('/api/assistant/roteiro/start', {});
  check('o roteiro abre a conversa uma vez por dia', opening.started && !!opening.message.content && !repeated.started, { opening, repeated });
  await call('DELETE', conversation);
}
async function testAttachment(conversation_id: string | undefined, aiConnected: boolean): Promise<void> {
  calls += 3;
  const send = (name: string, type: string, body: Buffer<ArrayBuffer>) => fetch(`${base}/api/assistant/attachments`, {
    method: 'POST', headers: { ...origin, authorization: `Bearer ${token}`, 'content-type': type, 'x-filename': encodeURIComponent(name) }, body,
  });
  check('um arquivo .json também sobe', (await send('dados.json', 'application/json', Buffer.from('{"a":1}'))).status === 201);
  const upload = await send('foto teste.png', 'image/png', Buffer.from('89504e470d0a1a0a', 'hex'));
  const { data } = await upload.json() as { data?: { id: string; url: string } };
  check('o anexo sobe', upload.status === 201 && !!data?.id, upload.status);
  if (!data) return;
  const { message, reply } = await post<AnswerDto>('/api/assistant/messages', { conversation_id, attachment_ids: [data.id] });
  check('a mensagem leva o anexo', (aiConnected || reply.intent === 'attachments') && !!reply.content && message.attachments?.length === 1, reply);
  const file = await fetch(base + data.url, { headers: origin });
  check('o anexo abre com o nome certo', file.status === 200 && /foto%20teste/.test(file.headers.get('content-disposition') ?? ''), file.status);
}

/* ---------- entrar com biometria: um aparelho de mentira, que assina como o de verdade ---------- */
await biometrics();
async function biometrics(): Promise<void> {
  const b64 = (data: Buffer | string) => Buffer.from(data).toString('base64url'), hash = (data: Buffer | string) => crypto.createHash('sha256').update(data).digest();
  const keys = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' }), credential = crypto.randomBytes(20), passkey_id = b64(credential);
  const VERIFIED = 0x05, ONLY_TOUCHED = 0x01, NEW = 0x40;
  let site = '', host = '';
  /** O que o aparelho responde. `cheat` troca uma parte, para o servidor recusar. */
  const answer = (type: 'create' | 'get', challenge: string, cheat: { origin?: string; rpId?: string; flags?: number; key?: crypto.KeyObject } = {}) => {
    const client = Buffer.from(JSON.stringify({ type: `webauthn.${type}`, challenge, origin: cheat.origin ?? site, crossOrigin: false }));
    const flags = (cheat.flags ?? VERIFIED) | (type === 'create' ? NEW : 0), size = Buffer.from([0, credential.length]);
    const data = Buffer.concat([hash(cheat.rpId ?? host), Buffer.from([flags, 0, 0, 0, 0]), ...(type === 'create' ? [Buffer.alloc(16), size, credential] : [])]);
    return { passkey_id, client_data: b64(client), authenticator_data: b64(data), signature: b64(crypto.sign('sha256', Buffer.concat([data, hash(client)]), cheat.key ?? keys.privateKey)) };
  };
  const start = async () => (await as('', () => post<PasskeySignInOptions>('/api/auth/passkeys/login/options'))).challenge;
  const enter = (body: unknown, expected: number) => as('', () => post<{ token: string }>('/api/auth/passkeys/login', body, expected));

  await refuses(401, 'POST', '/api/auth/passkeys/options', { password: 'errada' });
  await as(agent, () => refuses(401, 'POST', '/api/auth/passkeys/options', { password })); // token de API não cadastra
  const options = await post<PasskeySignUpOptions>('/api/auth/passkeys/options', { password });
  host = options.rp.id;
  site = host === 'localhost' ? `http://localhost:${new URL(base).port}` : `https://${host}`;
  const public_key = b64(keys.publicKey.export({ format: 'der', type: 'spki' })), signUp = { ...answer('create', options.challenge), public_key, name: 'iPhone' };
  await refuses(400, 'POST', '/api/auth/passkeys', { ...signUp, ...answer('create', await start()) }); // desafio de entrar não cadastra
  await refuses(400, 'POST', '/api/auth/passkeys', { ...signUp, ...answer('create', options.challenge, { flags: ONLY_TOUCHED }) });
  const added = await post<PasskeyDto>('/api/auth/passkeys', signUp, 201);
  await refuses(409, 'POST', '/api/auth/passkeys', signUp);
  check('a biometria aparece na lista, sem a chave', JSON.stringify(await get('/api/auth/passkeys')) === JSON.stringify([added]) && !('public_key' in added), added);

  const used = answer('get', await start()), session = await enter(used, 200);
  await as(session.token, () => get('/api/dashboard'));
  await enter(used, 401); // a mesma resposta não entra duas vezes
  const stranger = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' }).privateKey;
  for (const cheat of [{ origin: 'https://sigo.exemplo.com' }, { rpId: 'sigo.exemplo.com' }, { flags: ONLY_TOUCHED }, { key: stranger }]) await enter(answer('get', await start(), cheat), 401);
  await enter(answer('get', b64(`${Date.now()}.${'0'.repeat(32)}.${'A'.repeat(43)}`)), 401); // desafio inventado
  await enter(answer('get', options.challenge), 401); // desafio de cadastro não entra
  await enter({ ...answer('get', await start()), passkey_id: b64(crypto.randomBytes(20)) }, 401);
  await enter(answer('get', await start()), 200);

  await call('DELETE', `/api/auth/passkeys/${added.id}`);
  await enter(answer('get', await start()), 401);
}

/* ---------- extensões e o login dos outros apps ---------- */
const listed = await get<ExtensionDto[]>('/api/extensions'), companion = listed.find(({ id }) => id === 'companion');
if (!companion) console.log('  (sem FORJA_APP_COMPANION_URL no servidor: pulando as extensões)');
else {
  check('as extensões já vêm adicionadas', listed.every(({ added }) => added), listed);
  await call('PUT', '/api/extensions/companion', { added: false });
  check('tirar do menu fica guardado', (await get<StateDto>('/api/state')).extensions.find(({ id }) => id === 'companion')?.added === false);
  await call('PUT', '/api/extensions/companion', { added: true });
  await refuses(404, 'PUT', '/api/extensions/nada', { added: true });

  const hash = (text: string) => crypto.createHash('sha256').update(text).digest('base64url'), state = crypto.randomBytes(16).toString('base64url');
  /** O que o app guarda, e o código com que o Sigo devolve a pessoa a ele. */
  const connect = async (app: string) => {
    const verifier = crypto.randomBytes(32).toString('base64url'), { url } = await post<{ url: string }>('/api/auth/apps/code', { app, challenge: hash(verifier), state });
    const back = new URLSearchParams(new URL(url).hash.slice(1));
    check('volta ao endereço do app, com o state dele', url.startsWith(listed.find(({ id }) => id === app)!.url + '#') && back.get('state') === state, url);
    return { app, verifier, code: back.get('code')! };
  };
  const trade = (body: object, expected = 200) => as('', () => post<{ user: UserDto; session?: { token: string } }>('/api/auth/apps/token', body, expected));

  await refuses(404, 'POST', '/api/auth/apps/code', { app: 'nada', challenge: hash('x'), state });
  await refuses(400, 'POST', '/api/auth/apps/code', { app: 'companion', challenge: 'curto', state });
  await as('', () => refuses(401, 'POST', '/api/auth/apps/code', { app: 'companion', challenge: hash('x'), state }));
  await as(agent, () => refuses(401, 'POST', '/api/auth/apps/code', { app: 'companion', challenge: hash('x'), state })); // token de API não entra em outro app

  const ticket = await connect('companion');
  await trade({ ...ticket, verifier: 'outro-segredo' }, 400); // viu o código, mas não tem o segredo
  await trade({ ...ticket, app: 'teacher' }, 400);
  await trade({ ...ticket, code: ticket.code.slice(0, -1) + (ticket.code.endsWith('A') ? 'B' : 'A') }, 400);
  const { user, session } = await trade(ticket);
  check('o app recebe a conta certa', user.email === email && !!session, user);
  await trade(ticket, 400); // o mesmo código não entra duas vezes

  const { ai_connected } = await get<AssistantInfo>('/api/assistant');
  await as(session!.token, async () => {
    await get('/api/auth/me');
    await post('/api/voice/phonemize', { text: 'Oi.' });
    // a IA age por inteiro (aqui, cria um lembrete), mas o app sozinho não alcança o resto
    const { conversation_id } = await post<AnswerDto>('/api/assistant/messages', { content: 'me lembra de regar as plantas amanhã às 10h' });
    await get(`/api/assistant/conversations/${conversation_id}`);
    await testAttachment(conversation_id, ai_connected);
    // o que ele leva para funcionar sem internet, e a fila que volta depois
    const { days, reminders } = await get<OfflineDto>('/api/assistant/offline');
    check('leva 7 dias e o lembrete que a IA criou', days.length === 7 && reminders.length > 0, { days: days.length, reminders: reminders.length });
    const changes = [{ id: 'fumaca-0001', type: 'reminder', text: 'water the plants tomorrow at 9', said_at: Date.now() }], sync = async () => (await post<OfflineSync>('/api/assistant/offline', { changes })).results[0]?.status;
    check('a fila entra uma vez só', (await sync()) === 'applied' && (await sync()) === 'already');
    await refuses(400, 'POST', '/api/assistant/offline', { changes: 'x' });
    await get('/api/personas');
    await refuses(403, 'POST', '/api/personas', { name: 'x', prompt: 'x' }); // escolhe com quem falar, mas não cria nem muda
    for (const path of ['state', 'notes', 'export', 'reminders', 'auth/tokens', 'extensions', 'assistant/conversations']) await refuses(403, 'GET', `/api/${path}`);
    await refuses(403, 'POST', '/api/auth/tokens', { name: 'x' });
    await refuses(403, 'POST', '/api/auth/apps/code', { app: 'companion', challenge: hash('x'), state });
    await post('/api/auth/logout');
    await refuses(401, 'GET', '/api/auth/me');
  });
  if (listed.some(({ id }) => id === 'teacher')) check('o Teacher recebe só quem é a pessoa, sem token', !(await trade(await connect('teacher'))).session);

  const ask = (from: string) => fetch(base + '/api/assistant/attachments', { method: 'OPTIONS', headers: { origin: from, 'access-control-request-method': 'POST', ...origin } });
  const theirs = new URL(companion.url).origin;
  const allowed = (await ask(theirs)).headers;
  check('o navegador deixa o Companion chamar a API', allowed.get('access-control-allow-origin') === theirs);
  check('e mandar arquivo com nome', !!allowed.get('access-control-allow-headers')?.includes('x-filename'));
  check('e só ele', !(await ask('https://outro.exemplo.com')).headers.has('access-control-allow-origin'));

  const old = await fetch(base + '/companion.html', { redirect: 'manual', headers: origin });
  check('o link antigo do Companion leva ao novo', old.status === 302 && old.headers.get('location') === companion.url, old.headers.get('location'));
}

/* ---------- senha, backup e sair ---------- */
await refuses(401, 'POST', '/api/auth/password', { current_password: 'errada', new_password: 'qualquer1' });
await as('', () => refuses(401, 'GET', '/api/dashboard'));
await refuses(404, 'GET', '/api/nope');
/* ---------- primeiro acesso: começa por quem a pessoa é e pelo que ela quer ---------- */
{
  const newcomer = async (steps: object) => {
    const { token: theirs } = await post<{ token: string }>('/api/auth/register', { email: `n${Date.now()}@x.com`, password, name: 'Nova' }, 201);
    return as(theirs, async () => { await post('/api/onboarding', steps); return get<StateDto>('/api/state'); });
  };
  const { settings, goals, habits } = await newcomer({
    preset: 'essential', identity: { who_i_am: 'Alguém presente', i_sustain: ['Família'] }, goal: { title: 'Dormir melhor', area: 'health', why: 'Ter energia' }, habits: [{ label: 'Ler', frequency: 'daily' }],
  });
  check('o primeiro acesso guarda quem a pessoa é', settings.onboarded && settings.identity.who_i_am === 'Alguém presente' && settings.identity.i_sustain.flatMap((group: { items: string[] }) => group.items).join() === 'Família', settings.identity);
  check('e a primeira meta', goals.length === 1 && goals[0]!.why === 'Ter energia' && goals[0]!.status === 'active' && habits.length === 1, goals);
  const skipped = await newcomer({ preset: 'essential', identity: { who_i_am: '', i_sustain: [] }, vices: [], habits: [] });
  check('dá para pular tudo', skipped.settings.onboarded && !skipped.goals.length, skipped.goals);
}

/* ---------- gamificação: desligada por padrão, e nada é descontado ---------- */
{
  const total = async () => (await get<StateDto>('/api/state')).progress.total;
  /** Abandona uma quest nova e devolve quanto o XP mudou. */
  const abandon = async () => {
    const before = await total(), { id } = await post<QuestDto>('/api/quests', { title: 'Teste da gamificação', difficulty: 'easy' }, 201);
    await post(`/api/quests/${id}/abandon`);
    return await total() - before;
  };
  check('sem escolha, a língua é a do navegador', (await get<StateDto>('/api/state')).settings.language === null);
  await call('PATCH', '/api/profile', { language: 'en' });
  check('a língua escolhida fica na conta', (await get<StateDto>('/api/state')).settings.language === 'en');
  await refuses(400, 'PATCH', '/api/profile', { language: 'fr' });
  check('gamificação vem desligada', (await get<StateDto>('/api/state')).settings.gamification === false);
  check('desligada, abandonar não desconta', await abandon() === 0);
  const logged = (await get<StateDto>('/api/state')).xp_events.some(event => event.amount === 0 && event.reason.includes('abandonada'));
  check('desligada, o que aconteceu fica no histórico', logged);
  await call('PATCH', '/api/profile', { gamification: true });
  check('dá para ligar', (await get<StateDto>('/api/state')).settings.gamification);
  check('ligada, abandonar desconta', await abandon() < 0);
  await call('PATCH', '/api/profile', { gamification: false });
}

await post('/api/import', await get('/api/export'));
await get('/api/state');
await post('/api/auth/logout');
await refuses(401, 'GET', '/api/dashboard');

console.log(`${calls} chamadas, ${failures} falhas`);
process.exit(failures ? 1 : 0);
