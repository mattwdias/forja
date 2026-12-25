// Teste de fumaça da API: node test/smoke.js http://127.0.0.1:3999
const B = process.argv[2] || 'http://127.0.0.1:3000';
let T = '', fails = 0, n = 0;
// direto no API Gateway da AWS (sem CloudFront): FORJA_ORIGIN_SECRET=... node test/smoke.js https://<api>/prod
const ORIGIN = process.env.FORJA_ORIGIN_SECRET ? { 'x-forja-origin': process.env.FORJA_ORIGIN_SECRET } : {};
async function call(method, path, body, expect = [200, 201]) {
  n++;
  const r = await fetch(B + path, { method, headers: { 'content-type': 'application/json', ...(T ? { authorization: 'Bearer ' + T } : {}), ...ORIGIN }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => null);
  const ok = [].concat(expect).includes(r.status);
  if (!ok) { fails++; console.log('FAIL', method, path, r.status, JSON.stringify(j).slice(0, 300)); }
  return j && j.data !== undefined && j.effects ? j.data : j;
}
(async () => {
  const email = `t${Date.now()}@x.com`;
  await call('POST', '/api/auth/register', { email, password: 'abc' }, 400);
  T = (await call('POST', '/api/auth/register', { email, password: 'segredo1', name: 'Teste' }, 201)).token;
  await call('POST', '/api/auth/register', { email, password: 'segredo1' }, 409);
  T = (await call('POST', '/api/auth/login', { email, password: 'segredo1' })).token;
  const api = (await call('POST', '/api/auth/tokens', { name: 'agente' }, 201)).token;
  const sess = T; T = api; await call('GET', '/api/auth/me'); T = sess;
  await call('GET', '/api/auth/tokens');
  await call('POST', '/api/demo');
  for (const p of ['/api/dashboard', '/api/state', '/api/profile', '/api/progress', '/api/xp/events?limit=5', '/api/badges', '/api/stats', '/api/rules', '/api/catalog', '/api/checklist', '/api/habits', '/api/diary?month=2026-12', '/api/quests?status=all', '/api/vices', '/api/routine/blocks', '/api/routine/day', '/api/challenges', '/api/channelings', '/api/channelings/actions', '/api/egos/today', '/api/egos/reflections', '/api/calendar', '/api/workouts/plans', '/api/workouts/sessions', '/api/workouts/progress', '/api/finance/summary', '/api/finance/entries', '/api/finance/recurring', '/api/finance/savings-goals', '/api/identity', '/api/goals', '/api/goals?status=all', '/api/weeks/current', '/api/weeks', '/api/vision-board', '/api/videos/categories', '/api/videos/feed', '/api/videos/favorites', '/api/videos/search?q=ingles', '/api/export']) await call('GET', p);
  const st = await call('GET', '/api/state');
  // hábitos
  const h = await call('POST', '/api/habits', { label: 'Beber água', type: 'number', goal: 8, unit: 'copos' }, 201);
  await call('POST', `/api/habits/${h.id}/increment`, { amount: 3 });
  let r = await call('POST', `/api/habits/${h.id}/check`, {});
  await call('POST', `/api/habits/${h.id}/uncheck`);
  await call('PATCH', `/api/habits/${h.id}`, { goal: 10 });
  await call('GET', `/api/habits/${h.id}`);
  await call('POST', '/api/habits', { label: 'X', frequency: 'weekdays', weekdays: [] }, 400);
  for (const hb of st.habits.filter(x => x.frequency === 'daily')) await call('POST', `/api/habits/${hb.id}/check`, {});
  await call('DELETE', `/api/habits/${h.id}`);
  // diário
  await call('PUT', `/api/diary/${st.today}`, { text: 'Teste', gratitude: ['a'], emotions: ['Calma'] });
  await call('PUT', '/api/diary/2020-01-01', { text: 'velho' }, 409);
  await call('GET', `/api/diary/${st.today}`);
  await call('PUT', '/api/diary-emotions', { cultivate: ['Calma', 'Coragem'] });
  // quests
  const q = await call('POST', '/api/quests', { title: 'Q', difficulty: 'legendary', steps: ['a', 'b'], repeat: 'weekly' }, 201);
  await call('POST', `/api/quests/${q.id}/steps/0/toggle`);
  await call('PATCH', `/api/quests/${q.id}`, { detail: 'd' });
  r = await call('POST', `/api/quests/${q.id}/complete`);
  await call('POST', `/api/quests/${r.next_round.id}/abandon`);
  await call('POST', '/api/quests', { title: 'Q', difficulty: 'impossible' }, 400);
  // gerar quest: rascunho (sem IA, vem da lista pronta), que só vira quest ao aceitar
  await call('PATCH', '/api/profile', { city: 'Recife' });
  const gq = await call('POST', '/api/quests/generate', { category: 'evento' });
  if (!gq.title || !gq.steps?.length || gq.category !== 'evento' || !gq.due_day || /[{}]/.test(gq.detail + gq.steps.join(''))) { fails++; console.log('FAIL generate', JSON.stringify(gq)); }
  const gq2 = await call('POST', '/api/quests/generate', { category: 'evento', exclude: [gq.title] });
  if (gq2.title === gq.title) { fails++; console.log('FAIL generate exclude', gq.title); }
  await call('POST', '/api/quests/generate', { category: 'xyz' }, 400);
  const acc = await call('POST', '/api/quests', { title: gq.title, detail: gq.detail, difficulty: gq.difficulty, category: gq.category, steps: gq.steps, due_day: gq.due_day }, 201);
  if (acc.category !== 'evento') { fails++; console.log('FAIL quest category', JSON.stringify(acc)); }
  await call('DELETE', `/api/quests/${acc.id}`);
  // vícios
  const v = await call('POST', '/api/vices', { name: 'Teste vício', clean_days: 3 }, 201);
  const v2 = await call('POST', `/api/vices/${v.id}/relapses`, { trigger: 'Tédio' }, 201);
  await call('POST', `/api/vices/${v.id}/relapses/${v2.relapses[0].id}/review`, { lesson: 'ok' });
  await call('PATCH', `/api/vices/${v.id}`, { focus: true, plan: 'Celular fora do quarto' });
  const vp = await call('GET', '/api/vices'); if (vp[0].plan !== 'Celular fora do quarto') { fails++; console.log('FAIL vice plan'); }
  const v3 = await call('POST', `/api/vices/${v.id}/relapses`, { trigger: 'Solidão' }, 201);
  await call('DELETE', `/api/vices/${v.id}/relapses/${v2.relapses[0].id}`, null, 409);
  const v4 = await call('DELETE', `/api/vices/${v.id}/relapses/${v3.relapse_id}`);
  if (v4.relapses.length !== 1 || v4.clean_since_ts !== v2.clean_since_ts) { fails++; console.log('FAIL relapse undo', v4.relapses.length); }
  const chv = await call('POST', '/api/channelings', { urge_before: 8, urge_after: 3, action: 'Banho gelado', vice_id: v.id }, 201);
  if (chv.vice_id !== v.id) { fails++; console.log('FAIL channeling vice'); }
  await call('POST', '/api/channelings', { urge_before: 8, urge_after: 3, action: 'x', vice_id: 'nope' }, 404);
  await call('DELETE', `/api/vices/${v.id}`);
  // rotina
  const b = await call('POST', '/api/routine/blocks', { name: 'Bloco', start: '10:00', end: '11:00', category: 'study', weekdays: [1] }, 201);
  await call('PATCH', `/api/routine/blocks/${b.id}`, { end: '09:00' }, 400);
  await call('DELETE', `/api/routine/blocks/${b.id}`);
  // desafios
  await call('POST', '/api/challenges/monk-mode/start', null, 409);
  await call('POST', '/api/challenges/active/rules/0/toggle');
  await call('POST', '/api/challenges/active/quit');
  await call('POST', '/api/challenges/monk-mode/start', null, 201);
  // canalização / egos
  await call('POST', '/api/channelings', { urge_before: 8, urge_after: 2, action: 'Banho gelado' }, 201);
  await call('POST', '/api/channelings', { urge_before: 11, urge_after: 2, action: 'x' }, 400);
  await call('PUT', '/api/egos/reflection', { winner: 'good' });
  await call('PATCH', '/api/egos', { good_name: 'Leão' });
  await call('GET', `/api/calendar/${st.today}`);
  // treinos
  const p = await call('POST', '/api/workouts/plans', { name: 'P', exercises: [{ name: 'Agachamento', sets: 3, reps: 10, weight_kg: 80 }] }, 201);
  await call('POST', '/api/workouts/sessions', { plan_id: p.id, duration_minutes: 40, sets: [{ exercise: 'Agachamento', weight_kg: 80, reps: 10 }] }, 201);
  await call('PATCH', `/api/workouts/plans/${p.id}`, { rest_seconds: 60 });
  await call('DELETE', `/api/workouts/plans/${p.id}`);
  // finanças
  const e = await call('POST', '/api/finance/entries', { type: 'expense', amount: 10, category: 'Lazer' }, 201);
  await call('DELETE', `/api/finance/entries/${e.id}`);
  const rec = await call('POST', '/api/finance/entries', { type: 'expense', amount: 50, category: 'Contas', repeat: 'month', day: '2026-10-01' }, 201);
  await call('DELETE', `/api/finance/recurring/${rec.recurring.id}`);
  const sg = await call('POST', '/api/finance/savings-goals', { name: 'S', target: 100 }, 201);
  await call('POST', `/api/finance/savings-goals/${sg.id}/deposit`, { amount: 150 });
  await call('POST', `/api/finance/savings-goals/${sg.id}/withdraw`, { amount: 20 });
  await call('DELETE', `/api/finance/savings-goals/${sg.id}`);
  // extrato: vários de uma vez, sem repetir o que já está lançado
  const ext = await call('POST', '/api/finance/import', { items: [
    { day: st.today, type: 'expense', amount: '12,37', description: 'Padaria', category: 'alimentacao' },
    { day: st.today, type: 'expense', amount: 12.37, description: 'Padaria', category: 'Alimentação' },
    { day: st.today, type: 'expense', amount: 'R$ 1.234,56', description: 'Pagamento de fatura', category: 'Contas' },
    { day: '2999-01-01', type: 'income', amount: 10, description: 'Futuro' },
    { day: st.today, amount: -29.91, description: 'Sem tipo, valor negativo', category: 'Lazer' }] });
  if (ext.added !== 3 || ext.left_out.length !== 2 || ext.entries[0].category !== 'Alimentação' || ext.statement_totals.expense !== 54.65) { fails++; console.log('FAIL import', JSON.stringify(ext).slice(0, 300)); }
  const again = await call('POST', '/api/finance/import', { items: [{ day: st.today, type: 'expense', amount: 12.37, description: 'Padaria de novo' }, { day: st.today, type: 'expense', amount: 12.37, description: 'Padaria' }, { day: st.today, type: 'expense', amount: 12.37, description: 'Terceira' }] });
  if (again.added !== 1 || again.already_there.length !== 2) { fails++; console.log('FAIL import repetido', JSON.stringify(again).slice(0, 300)); }
  const sal = await call('POST', '/api/finance/entries', { type: 'income', amount: 4321.09, category: 'Salário', repeat: 'month', day: st.today }, 201);
  const dayBefore = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') - n * 864e5).toISOString().slice(0, 10);
  const near = await call('POST', '/api/finance/import', { items: [{ day: dayBefore(st.today, 2), type: 'income', amount: 4321.09, description: 'Salário empresa' }] });
  if (near.added !== 0 || near.already_there.length !== 1) { fails++; console.log('FAIL import recorrente', JSON.stringify(near).slice(0, 300)); }
  await call('POST', '/api/finance/import', { items: [] }, 400);
  await call('DELETE', `/api/finance/recurring/${sal.recurring.id}`);
  for (const e of [...ext.entries, ...again.entries, ...(await call('GET', '/api/finance/entries')).filter(e => e.recurring_id === sal.recurring.id)]) await call('DELETE', `/api/finance/entries/${e.id}`);
  // metas
  await call('PUT', '/api/identity', { who_i_am: 'Eu', i_sustain: ['a'] });
  const g = await call('POST', '/api/goals', { title: 'Meta', area: 'health', metric_start: 0, metric_target: 10, metric_current: 2, if_then_plan: 'se X, Y' }, 201);
  const a = await call('POST', `/api/goals/${g.id}/actions`, { title: 'Ação 1', due_day: st.today }, 201);
  await call('PATCH', `/api/goals/${g.id}/actions/${a.id}`, { status: 'done' });
  await call('POST', `/api/goals/${g.id}/actions/${a.id}/schedule`, { weekdays: [2], start: '19:00', end: '20:00', category: 'study' }, 201);
  await call('POST', `/api/goals/${g.id}/habits`, { label: 'Hábito da meta', frequency: 'daily' }, 201);
  await call('PATCH', `/api/goals/${g.id}`, { metric_current: 5 });
  const gg = await call('GET', `/api/goals/${g.id}`);
  if (gg.habits.length !== 1 || gg.routine_blocks.length !== 1 || gg.metric.percent !== 50) { fails++; console.log('FAIL goal links', JSON.stringify(gg).slice(0, 300)); }
  await call('PUT', `/api/weeks/${st.today}`, { priorities: [g.id], focus: 'f' });
  await call('PUT', `/api/weeks/${st.today}`, { priorities: [g.id, g.id, g.id, g.id] }, 400);
  await call('POST', `/api/weeks/${st.today}/review`, { went_well: 'w' });
  await call('POST', `/api/goals/${g.id}/achieve`);
  await call('POST', `/api/goals/${g.id}/reopen`);
  await call('POST', `/api/goals/${g.id}/drop`);
  // vision board
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const vi = await call('POST', '/api/vision-board', { kind: 'image', text: 'legenda', image_data_url: png, goal_id: g.id }, 201);
  await call('POST', '/api/vision-board', { kind: 'image' }, 400);
  const m = await fetch(B + vi.image, { headers: ORIGIN }); if (m.status !== 200) { fails++; console.log('FAIL media', m.status); }
  await call('PATCH', `/api/vision-board/${vi.id}`, { text: 'nova' });
  await call('PUT', '/api/vision-board/order', { ids: [vi.id] });
  await call('DELETE', `/api/vision-board/${vi.id}`);
  await call('DELETE', `/api/goals/${g.id}`);
  // perfil
  await call('PATCH', '/api/profile', { accent_color: '#38bdf8', background_preset: 'aurora', timezone: 'America/Sao_Paulo' });
  await call('PATCH', '/api/profile', { timezone: 'Mars/Base' }, 400);
  await call('PUT', '/api/profile/avatar', { data_url: png });
  await call('PUT', '/api/profile/background', { data_url: png });
  await call('DELETE', '/api/profile/background');
  await call('POST', '/api/profile/tips-seen', { screen: 'inicio' });
  await call('POST', '/api/progress/prestige', null, 409);
  // vídeos (sem rede aqui: só a parte local)
  const cats = await call('GET', '/api/videos/categories');
  const feed = await call('GET', `/api/videos/feed?category_id=${cats[0].id}`);
  await call('PUT', `/api/videos/${feed[0].youtube_id}/watched`);
  await call('PUT', `/api/videos/${feed[1].youtube_id}/favorite`);
  await call('DELETE', `/api/videos/${feed[0].youtube_id}/watched`);
  const nc = await call('POST', '/api/videos/categories', { name: 'Nova' }, 201);
  await call('POST', '/api/videos/channels', { category_id: nc.id, youtube_channel: '@handle' }, 400);
  await call('DELETE', `/api/videos/categories/${nc.id}`);
  // notas
  const n1 = await call('POST', '/api/notes', { title: 'Nota A', body: 'oi [[Nota B]]', folder: 'Teste', tags: 'x, #y', links: [{ type: 'goal', id: st.goals[0].id }] }, 201);
  const n2 = await call('POST', '/api/notes', { title: 'Nota B', body: '# B' }, 201);
  const nb = await call('GET', `/api/notes/${n2.id}`);
  if (!nb.backlinks.some(b => b.id === n1.id) || n1.tags.join() !== 'x,y' || n1.linked_items.length !== 1) { fails++; console.log('FAIL notes links', JSON.stringify(nb).slice(0, 200), n1.tags); }
  await call('PATCH', `/api/notes/${n1.id}`, { body: '', pinned: true });
  await call('PUT', `/api/notes/${n1.id}/links`, { links: [{ type: 'note', id: n2.id }, { type: 'routine_block', id: st.routine_blocks[0].id }] });
  await call('PUT', `/api/notes/${n1.id}/links`, { links: [{ type: 'planet', id: 'x' }] }, 400);
  await call('GET', '/api/notes?q=nota');
  await call('GET', '/api/notes/folders');
  await call('GET', '/api/notes/link-targets');
  const gr = await call('GET', '/api/notes/graph'); if (!gr.edges.length) { fails++; console.log('FAIL graph'); }
  const bundles = await call('GET', '/api/notes/bundles');
  // as notas pessoais (import/vida-pessoal) não vão para a nuvem: lá não há pacote para importar
  if (bundles.length) {
    const imp = await call('POST', '/api/notes/bundles/vida-pessoal/import');
    if (imp.created !== bundles[0].files) { fails++; console.log('FAIL bundle import', JSON.stringify(imp)); }
    const imp2 = await call('POST', '/api/notes/bundles/vida-pessoal/import'); if (imp2.created !== 0 || !imp2.updated) { fails++; console.log('FAIL reimport'); }
  }
  const metas = (await call('GET', '/api/notes?q=identidade'))[0];
  await call('POST', '/api/notes/import', { files: [{ path: 'Pasta/Arquivo.md', content: '---\napple-note-id: zz\n---\nCorpo' }] });
  await call('POST', '/api/notes/bundles/..%2Fetc/import', null, [400, 404]);
  await call('DELETE', `/api/notes/${n2.id}`);
  // cofre: nota guardada some da lista, da busca, do mapa, das ligações, das metas e da IA; abre com a senha do login, só em sessão
  const vnote = await call('POST', '/api/notes', { title: 'Segredo do cofre', body: 'texto zebrafino [[Nota A]]', links: [{ type: 'goal', id: st.goals[0].id }] }, 201);
  const cvId = vnote.data ? vnote.data.id : vnote.id;
  const hid = await call('PATCH', `/api/notes/${cvId}`, { hidden: true });
  if ((hid.data || hid).body !== undefined) { fails++; console.log('FAIL vault hide devolveu o conteúdo'); }
  const vaultSeen = async () => {
    const l = await call('GET', '/api/notes?limit=1000'), q = await call('GET', '/api/notes?q=zebrafino'), g = await call('GET', '/api/notes/graph'), t = await call('GET', '/api/notes/link-targets'), a = await call('GET', `/api/notes/${n1.id}`), go = await call('GET', `/api/goals/${st.goals[0].id}`), ai = await call('POST', '/api/assistant/tools/search_notes', { query: 'zebrafino' });
    return { list: l.some(x => x.id === cvId), search: q.length > 0, graph: g.nodes.some(x => x.ref_id === cvId), targets: t.some(x => x.id === cvId), backlinks: a.backlinks.some(b => b.id === cvId), goal: (go.notes || []).some(x => x.id === cvId), ai: JSON.stringify(ai).includes('zebrafino') };
  };
  let seen = await vaultSeen(); if (Object.values(seen).some(Boolean)) { fails++; console.log('FAIL vault trancado aparece', JSON.stringify(seen)); }
  await call('GET', `/api/notes/${cvId}`, null, 403);
  await call('GET', '/api/notes?vault=true', null, 403);
  await call('GET', '/api/export', null, 403); // o backup leva o cofre: trancado, não sai
  T = api; await call('GET', '/api/export', null, 403); T = sess;
  await call('PATCH', `/api/notes/${cvId}`, { hidden: false }, 403);
  if ((await call('GET', '/api/notes/vault')).open !== false) { fails++; console.log('FAIL vault estado'); }
  await call('POST', '/api/notes/vault/unlock', { password: 'errada99' }, 403);
  T = api; await call('POST', '/api/notes/vault/unlock', { password: 'segredo1' }, 403); T = sess; // token de API não abre
  const vu = await call('POST', '/api/notes/vault/unlock', { password: 'segredo1' }); if (!(vu.data || vu).open || (vu.data || vu).count !== 1) { fails++; console.log('FAIL vault unlock', JSON.stringify(vu)); }
  const vl = await call('GET', '/api/notes?vault=true'); if (vl.length !== 1 || vl[0].id !== cvId || !vl[0].hidden) { fails++; console.log('FAIL vault lista', JSON.stringify(vl).slice(0, 200)); }
  if ((await call('GET', `/api/notes/${cvId}`)).body !== 'texto zebrafino [[Nota A]]') { fails++; console.log('FAIL vault ler'); }
  const exv = await call('GET', '/api/export'); if (!exv.tables.notes.some(x => x.id === cvId && x.hidden === 1)) { fails++; console.log('FAIL vault export aberto'); }
  seen = await vaultSeen(); if (seen.list || seen.search || seen.graph || seen.ai) { fails++; console.log('FAIL vault aberto vaza fora do cofre', JSON.stringify(seen)); }
  T = api; await call('GET', `/api/notes/${cvId}`, null, 403); T = sess; // aberto vale só para a sessão que abriu
  await call('POST', '/api/notes/vault/lock');
  await call('GET', `/api/notes/${cvId}`, null, 403);
  await call('POST', '/api/notes/vault/unlock', { password: 'segredo1' });
  await call('PATCH', `/api/notes/${cvId}`, { hidden: false });
  await call('POST', '/api/notes/vault/lock');
  if (!(await call('GET', '/api/notes?q=zebrafino')).some(x => x.id === cvId)) { fails++; console.log('FAIL vault tirar do cofre'); }
  await call('DELETE', `/api/notes/${cvId}`);
  // personas: prompt próprio e notas como base de conhecimento; a nota privada nunca entra
  const pn = await call('POST', '/api/notes', { title: 'Treino da semana', folder: 'Academia/Fichas', tags: ['treino'], body: 'Supino 4x8' });
  await call('POST', '/api/notes', { title: 'Particular', folder: 'Academia', tags: ['privada'], body: 'não vai para a IA' });
  const tpl = await call('GET', '/api/personas/templates');
  if (tpl.length !== 3 || !tpl.find(t => t.key === 'personal').suggested_sources.some(s => s.value === pn.id)) { fails++; console.log('FAIL persona templates', JSON.stringify(tpl).slice(0, 200)); }
  const pv = await call('POST', '/api/personas/preview', { sources: [{ kind: 'folder', value: 'Academia' }] });
  if (pv.notes.length !== 1 || pv.private_skipped !== 1) { fails++; console.log('FAIL persona preview', JSON.stringify(pv)); }
  await call('POST', '/api/personas/preview', { sources: [{ kind: 'note', value: 'nao-existe' }] }, 400);
  const per = await call('POST', '/api/personas', { template: 'personal', sources: [{ kind: 'folder', value: 'Academia' }] }, 201);
  if (per.name !== 'Personal trainer' || per.knowledge.notes !== 1 || per.knowledge.mode !== 'inline') { fails++; console.log('FAIL persona create', JSON.stringify(per).slice(0, 300)); }
  await call('PATCH', `/api/personas/${per.id}`, { name: 'Personal', sources: [{ kind: 'tag', value: 'treino' }] });
  if ((await call('GET', '/api/personas'))[0].name !== 'Personal') { fails++; console.log('FAIL persona patch'); }
  const pc = await call('POST', '/api/assistant/conversations', { persona_id: per.id }, 201);
  if (!pc.persona || pc.persona.id !== per.id) { fails++; console.log('FAIL persona conversation', JSON.stringify(pc)); }
  await call('POST', '/api/assistant/conversations', { persona_id: 'nao-existe' }, 404);
  await call('DELETE', `/api/personas/${per.id}`);
  await call('POST', '/api/assistant/messages', { content: 'oi', conversation_id: pc.id }, 409); // persona apagada: conversa só para leitura
  await call('DELETE', `/api/assistant/conversations/${pc.id}`);
  // shorts e música
  let ss = await call('GET', '/api/shorts/session');
  if (!ss.deck || !ss.deck.length || ss.remaining_seconds !== 300) { fails++; console.log('FAIL shorts session', JSON.stringify(ss).slice(0, 200)); }
  await call('PUT', `/api/shorts/${ss.deck[0].youtube_id}/seen`);
  ss = await call('POST', '/api/shorts/session/consume', { seconds: 30 });
  if (ss.remaining_seconds !== 270) { fails++; console.log('FAIL consume', ss.remaining_seconds); }
  await call('PATCH', '/api/shorts/settings', { minutes: 1 });
  for (let i = 0; i < 3; i++) ss = await call('POST', '/api/shorts/session/consume', { seconds: 30 });
  if (!ss.locked) { fails++; console.log('FAIL lock', JSON.stringify(ss)); }
  ss = await call('GET', '/api/shorts/session'); if (ss.deck) { fails++; console.log('FAIL deck while locked'); }
  await call('PATCH', '/api/shorts/settings', { minutes: 0 }, 400);
  await call('GET', '/api/shorts?limit=5');
  const feedAll = await call('GET', '/api/videos/feed?per_channel=100&include_watched=true');
  if (feedAll.some(v => v.is_short)) { fails++; console.log('FAIL shorts in feed'); }
  await call('GET', '/api/music');
  const mu = await call('PATCH', '/api/music', { volume: 150 });
  if (mu.volume !== 100 || mu.tracks.length !== 1) { fails++; console.log('FAIL music', JSON.stringify(mu)); }
  const mt = await call('POST', '/api/music/tracks', { video: 'https://youtu.be/dQw4w9WgXcQ', title: 'Teste', artist: 'Alguém' }, 201);
  await call('POST', '/api/music/tracks', { video: 'dQw4w9WgXcQ' }, 201); // repetida: não duplica
  const mt2 = await call('PATCH', '/api/music/tracks/dQw4w9WgXcQ', { title: 'Outro' });
  if (mt.tracks.length !== 2 || mt2.tracks.length !== 2 || mt2.tracks[1].title !== 'Outro') { fails++; console.log('FAIL music tracks', JSON.stringify(mt2)); }
  await call('POST', '/api/music/tracks', { video: 'nope' }, 400);
  const mt3 = await call('DELETE', '/api/music/tracks/dQw4w9WgXcQ');
  if (mt3.tracks.length !== 1) { fails++; console.log('FAIL music delete', JSON.stringify(mt3)); }
  await call('DELETE', '/api/music/tracks/dQw4w9WgXcQ', undefined, 404);
  // módulos
  const mods = await call('GET', '/api/modules');
  if (!mods.modules.find(m => m.id === 'checklist' && m.core) || !mods.presets.length) { fails++; console.log('FAIL modules list'); }
  await call('PUT', '/api/modules/quests', { enabled: false });
  let st0 = await call('GET', '/api/state'); if (st0.settings.modules.quests !== false) { fails++; console.log('FAIL module off'); }
  await call('PUT', '/api/modules/checklist', { enabled: false }, 400);
  await call('PUT', '/api/modules/nope', { enabled: false }, 404);
  await call('PATCH', '/api/modules', { preset: 'essential' });
  st0 = await call('GET', '/api/state'); if (!st0.settings.modules.finance || !st0.settings.modules['vision-board'] || !st0.settings.modules.assistant || st0.settings.modules.quests) { fails++; console.log('FAIL preset essential'); }
  await call('PATCH', '/api/modules', { modules: { notas: true, banana: true } }, 400);
  await call('PATCH', '/api/modules', { preset: 'complete' });
  // assistente e lembretes
  const ask = async (content, voice) => (await call('POST', '/api/assistant/messages', { content, voice, conversation_id: conv || undefined }));
  let conv = null;
  // com a IA ligada (FORJA_LLM_KEY), as respostas vêm do modelo: só dá para conferir que veio resposta
  const aiOn = (await call('GET', '/api/assistant')).ai_connected; if (aiOn) console.log('  (IA ligada: conferindo só que o assistente responde)');
  let a1 = await ask('me lembra de ligar pro dentista amanhã às 10h'); conv = a1.conversation_id;
  if (aiOn ? !a1.reply.content : (a1.reply.intent !== 'reminder' || !/amanhã às 10:00/.test(a1.reply.content))) { fails++; console.log('FAIL reminder intent', a1.reply.content); }
  for (const q of ['como está meu dia?', 'o que falta no checklist', 'minhas metas', 'metas de saúde', 'próximas ações', 'minha rotina de amanhã', 'quanto gastei este mês', 'quantos dias estou limpo', 'meu nível', 'quem eu sou', 'meus lembretes', 'ajuda', 'anota uma ideia: testar o assistente', 'diário: escrito pelo assistente']) {
    const r = await ask(q, true); if (!r.reply.content || (!aiOn && r.reply.intent === 'fallback')) { fails++; console.log('FAIL intent', q, r.reply.intent, r.reply.content.slice(0, 80)); }
  }
  const cv = await call('GET', `/api/assistant/conversations/${conv}`); if (cv.messages.length < 30) { fails++; console.log('FAIL conv messages', cv.messages.length); }
  await call('PATCH', `/api/assistant/conversations/${conv}`, { title: 'Teste' });
  await call('GET', '/api/assistant/conversations');
  await call('GET', '/api/assistant');
  const tl = await call('GET', '/api/assistant/tools'); if (tl.length < 15) { fails++; console.log('FAIL tools', tl.length); }
  const tr = await call('POST', '/api/assistant/tools/search_notes', { query: 'leitura' });
  if (!Array.isArray(tr.result)) { fails++; console.log('FAIL tool run'); }
  await call('POST', '/api/assistant/tools/nope', {}, 404);
  await call('POST', '/api/assistant/tools/get_goal', {}, 400);
  const r1 = await call('POST', '/api/reminders', { text: 'Pagar a luz', when: 'dia 15 às 9h' });
  if (!r1.due_at || r1.text !== 'Pagar a luz') { fails++; console.log('FAIL reminder create', JSON.stringify(r1)); }
  await call('POST', '/api/reminders', { text: 'x', when: 'blablabla' }, 400);
  await call('PATCH', `/api/reminders/${r1.id}`, { when: 'sexta às 18h' });
  await call('POST', `/api/reminders/${r1.id}/snooze`, { minutes: 5 });
  await call('POST', `/api/reminders/${r1.id}/notified`);
  await call('POST', `/api/reminders/${r1.id}/done`);
  await call('POST', `/api/reminders/${r1.id}/undone`);
  const rl = await call('GET', '/api/reminders'); if (rl.length < 2) { fails++; console.log('FAIL reminders list'); }
  await call('GET', '/api/reminders?status=all&due=1');
  await call('DELETE', `/api/reminders/${r1.id}`);
  await call('PUT', '/api/modules/assistente', { enabled: false });
  await call('POST', '/api/assistant/messages', { content: 'oi' }, 409);
  await call('PUT', '/api/modules/assistant', { enabled: true });
  // anexos: corpo binário
  const up = await fetch(B + '/api/assistant/attachments', { method: 'POST', headers: { ...ORIGIN, Authorization: 'Bearer ' + T, 'Content-Type': 'image/png', 'X-Filename': encodeURIComponent('foto teste.png') }, body: Buffer.from('89504e470d0a1a0a', 'hex') });
  const upj = await up.json(); n++;
  if (up.status !== 201 || !upj.data.id) { fails++; console.log('FAIL attachment upload', up.status, JSON.stringify(upj)); }
  else {
    const am = await call('POST', '/api/assistant/messages', { conversation_id: conv, attachment_ids: [upj.data.id] });
    if ((!aiOn && am.reply.intent !== 'attachments') || !am.reply.content || (am.message.attachments || []).length !== 1) { fails++; console.log('FAIL attachment message', JSON.stringify(am.reply)); }
    const mr = await fetch(B + upj.data.url, { headers: ORIGIN }); n++; if (mr.status !== 200 || !/foto%20teste/.test(mr.headers.get('content-disposition') || '')) { fails++; console.log('FAIL media name'); }
  }
  await call('POST', '/api/assistant/messages', { attachment_ids: ['nope'] }, 400);
  // roteiro do dia: níveis na conta, lista com feito/falta e a abertura uma vez por dia
  await call('PATCH', '/api/profile', { nav_tiers: { checklist: 'daily', diary: 'daily', finance: 'daily' }, nav_colors: true });
  await call('PATCH', '/api/profile', { nav_tiers: { checklist: 'sempre' } }, 400);
  const rt = await call('GET', '/api/assistant/roteiro');
  if (!Array.isArray(rt.items) || !rt.items.some(i => i.key === 'checklist') || typeof rt.pending !== 'number') { fails++; console.log('FAIL roteiro', JSON.stringify(rt).slice(0, 300)); }
  const st1 = await call('POST', '/api/assistant/roteiro/start', {}), st2 = await call('POST', '/api/assistant/roteiro/start', {});
  if (!st1.started || !st1.message || !st1.message.content || st2.started !== false) { fails++; console.log('FAIL roteiro start', JSON.stringify(st1).slice(0, 200), JSON.stringify(st2)); }
  await call('DELETE', `/api/assistant/conversations/${conv}`);
  // troca de senha
  await call('POST', '/api/auth/password', { current_password: 'errada', new_password: 'qualquer1' }, 401);
  // erros e export/import
  T = ''; await call('GET', '/api/dashboard', null, 401); T = sess;
  await call('GET', '/api/nope', null, 404);
  const dump = await call('GET', '/api/export');
  await call('POST', '/api/import', dump);
  await call('GET', '/api/state');
  await call('POST', '/api/auth/logout');
  await call('GET', '/api/dashboard', null, 401);
  console.log(`${n} chamadas, ${fails} falhas`);
  process.exit(fails ? 1 : 0);
})();
