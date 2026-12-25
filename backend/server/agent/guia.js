// O que o assistente sabe do app para guiar a pessoa: a cadeia, o dia a dia, por onde começar e onde fica cada tela.
// text(u) é fixo por conjunto de módulos (vai no começo do prompt, que o servidor de IA guarda em cache).
// situacao(u) muda a cada mensagem: o que a pessoa já tem montado e o próximo passo sugerido.
// As telas seguem o Tour pelo app (frontend/src/app/layout/tour/tour-stops.ts). Mudou uma tela? Mude lá e aqui.
// Telas com abas: Início (Hoje, Histórico), Autocontrole (Vícios, Canalizar, Egos), Desafios (30 dias, Quests).
// A barra lateral é uma escada fixa (frontend/src/app/model/navigation.ts, NAV_LADDER): Início · Vision board → Metas · Rotina → Checklist ·
// Diário → Notas · Autocontrole → Desafios → Treinos · Finanças → Vídeos. O Assistente não é tela do menu.
const { db } = require('../db');
const E = require('../engine');
const { nowHM, weekStart, weekday } = require('../util');
const { isEn, L } = require('../lang');

const TELAS = [
  ['dashboard', 'Início', 'painel do dia: XP, checklist, rotina e o que vem a seguir. O dia começa aqui. Na aba Histórico, o mês inteiro: o XP de cada dia e, tocando num dia, tudo o que aconteceu nele.'],
  ['assistant', 'Assistente', 'não é uma tela: é a barra Fale com o Sigo, no Início; ao mandar uma mensagem, a conversa abre ali mesmo (o botão de chat ao lado do mic também abre, e dá para pôr em tela cheia). Tem este chat e o Modo voz (o mic). Lembretes pendentes aparecem num cartão do Início. Personas (no botão à esquerda da barra Fale com o Sigo, onde se escolhe com quem falar e se abre a tela Personas para criar e editar): assistentes com um papel (professor, personal trainer, engenheiro de IA…), um prompt próprio e notas ligadas como base de conhecimento; não mexem nos dados do app.'],
  ['vision-board', 'Vision board', 'imagens e frases do que a pessoa quer viver, ligadas às metas. É o primeiro degrau da escada: o porquê antes do como.'],
  ['goals', 'Metas', 'identidade (quem quer ser), metas e, em cada meta, o plano de ação com as ações (botão Ação). Também a semana: prioridades e revisão. Nova meta no botão Nova meta.'],
  ['routine', 'Rotina', 'os blocos de horário da semana. Novo bloco no botão Novo bloco; toque num bloco para editar.'],
  ['checklist', 'Checklist', 'os hábitos do dia: tocar no hábito marca como feito. Novo hábito no botão Novo hábito.'],
  ['diary', 'Diário', 'no fim do dia: o que viveu, gratidão, marco do dia e emoções. Quem escreve no papel usa Escanear página: a IA transcreve a foto no texto do dia.'],
  ['notes', 'Notas', 'notas livres em Markdown, ligadas a metas e hábitos; [[Título]] liga uma nota a outra e o Mapa mostra tudo. Ler e Editar têm botão de tela cheia. Escanear transforma a foto de uma página de caderno numa nota.'],
  ['vices', 'Autocontrole', 'três abas. Vícios: dias limpo de cada vício (Novo vício); recaída se registra lá e se revisa em até 24h. Canalizar: bateu o impulso, respirar, dar nota à vontade e trocar por uma ação boa, em 4 passos (o botão fica sempre à mão). Egos: o lado forte contra o fraco, cada ação do dia vira um voto e, à noite, a reflexão de quem venceu.'],
  ['challenges', 'Desafios', 'duas abas. 30 dias: desafios com regras fixas, um por vez. Quests: missões fora da zona de conforto, com etapas e dificuldade; Nova quest no botão Nova quest, e Gerar quest sugere uma (pela identidade, metas e cidade do Perfil), que só entra se a pessoa aceitar.'],
  ['workouts', 'Treinos', 'fichas de treino (Nova ficha) e os treinos feitos.'],
  ['finance', 'Finanças', 'entradas e saídas (Nova entrada), contas recorrentes e caixinhas. O print ou PDF do extrato do banco entra pelo botão Lançar extrato da tela ou por este chat, e você lança tudo de uma vez.'],
  ['videos', 'Vídeos', 'só os canais que a pessoa escolheu, e Shorts com tempo limite.'],
  ['profile', 'Perfil', 'aparência, sons, fuso, música, acesso por API e Módulos (ligar e desligar telas).'],
];

function text(u) {
  const on = id => E.moduleOn(u, id);
  const noite = [on('diary') && 'escrever o Diário (+10 XP; dia sem diário tira 5)', on('egos') && 'fazer a reflexão dos Egos (+10)', 'conferir se o checklist fechou (dia incompleto tira 15; 7 dias seguidos completos dão 1 escudo, que protege a sequência)'].filter(Boolean);
  const durante = ['seguir os blocos da Rotina', 'marcar no Checklist cada hábito feito (+5 XP; o dia todo completo dá +10 de combo)', 'concluir ações das metas (+10)', on('workouts') && 'registrar o treino (+15)', on('finance') && 'lançar os gastos', on('quests') && 'avançar uma quest', on('channelings') && 'se bater um impulso ruim, usar a Canalização (+20 na primeira do dia)'].filter(Boolean);
  return [
    '# Como o Sigo funciona (use para guiar a pessoa)',
    'A cadeia: Identidade (quem a pessoa quer ser) → Metas (área, porquê, prazo) → Plano de ação de cada meta → Ações, que viram blocos na Rotina, e Hábitos, que viram o Checklist do dia. Toda semana: até 3 metas prioritárias e uma revisão.',
    '',
    '## Por onde começar (pessoa nova ou perdida)',
    '1. Identidade: na tela Metas, escrever quem quer ser, o que sustenta e o que rejeita.',
    '2. Uma a três metas, cada uma com o porquê e um prazo.',
    '3. Em cada meta, duas ou três ações concretas com data.',
    '4. Dois ou três hábitos pequenos que sustentam a meta. Começar pequeno vence começar grande.',
    '5. Levar as ações para a Rotina como blocos de horário.',
    '6. Daí em diante, o dia a dia abaixo. O Tour pelo app (menu Mais → Tour pelo app) mostra cada tela.',
    'Você pode criar cada uma dessas coisas pela conversa: pergunte o que a pessoa quer e crie.',
    '',
    '## O dia a dia',
    '- Manhã: abrir o Início e ver o checklist e a rotina de hoje.',
    `- Durante o dia: ${durante.join('; ')}.`,
    `- Noite: ${noite.join('; ')}.`,
    '- Semana: escolher até 3 metas prioritárias (na tela Metas) e fazer a revisão: o que avançou, o que travou, o que ajustar (+20 XP).',
    '- XP sobe de nível; perdas têm teto de 40 XP por dia.',
    '',
    '## Telas ligadas',
    ...TELAS.filter(([id]) => on(id)).map(([, n, d]) => `- ${n}: ${d}`),
    'Editar e apagar: em cada tela, o lápis ao lado do item edita e a lixeira apaga. Telas desligadas: Perfil → Módulos.',
    '',
    '## Como guiar',
    '- Se a pessoa perguntar o que fazer, por onde começar, como algo funciona, ou parecer perdida: use a Situação no fim destas instruções e sugira o PRÓXIMO passo (um ou dois, nunca a lista toda), diga em que tela fica e ofereça fazer por ela ("quer que eu crie agora?").',
    '- Explique uma coisa por vez, com palavras simples. Não despeje todas as telas.',
    '- Uma pergunta por vez. Quando a pessoa já deu o essencial (quem quer ser, o nome da meta, o hábito), crie logo com o que tem e diga que dá para completar depois na tela.',
    '- Para editar, mover ou apagar, você não tem ferramenta: diga a tela e o caminho (lápis ou lixeira).',
    '',
    '## Roteiro do dia',
    '- A Situação traz o roteiro de hoje: as telas que a pessoa usa todo dia, em ordem, com [feito], [falta] ou [conferir]. Ele vem dos dados; não invente itens nem mude a ordem.',
    '- Quando a pessoa pedir para ser guiada ("me guia", "o que falta", "por onde começo hoje") ou aceitar a abertura do dia ("bora", "vamos", "sim"), conduza: um item por vez, começando pelo marcado PRÓXIMO. Diga o que fazer e em que tela, e ofereça fazer por ela quando der (marcar_feito para hábitos e ações, criar para gasto, treino ou entrada). Quando ela disser que fez algo que está [falta], registre por ela na hora (marcar_feito ou criar), sem pedir confirmação de novo, e passe ao seguinte dizendo quantos faltam. Treino: "treinei a ficha A" basta, crie com a ficha (os exercícios vêm dela).',
    '- [conferir] você não consegue checar: pergunte se fez. Se ela disser "agora não" ou mudar de assunto, respeite e não insista; o roteiro continua quando ela pedir.',
  ].join('\n');
}

const hm = u => nowHM(u.settings.timezone || 'America/Sao_Paulo');
// o que a pessoa já tem montado e o próximo passo; vai no fim do prompt
function situacao(u) {
  const on = id => E.moduleOn(u, id), t = E.today(u), now = hm(u);
  const idt = u.settings.identity || {};
  const goals = db.prepare("SELECT id, title FROM goals WHERE user_id=? AND status='active' ORDER BY created_at").all(u.id);
  const semAcao = goals.filter(g => !db.prepare("SELECT 1 FROM goal_actions WHERE goal_id=? AND status!='done' LIMIT 1").get(g.id));
  const habits = E.listHabits(u), st = E.dayStatus(u, t), pend = st.due.filter(h => !st.done.includes(h)).map(h => h.label);
  const blocks = db.prepare('SELECT name, start, end, weekdays FROM routine_blocks WHERE user_id=? ORDER BY start').all(u.id);
  const hoje = blocks.filter(b => (JSON.parse(b.weekdays || '[]') || []).includes(weekday(t)));
  const agora = hoje.find(b => b.start <= now && now < b.end), prox = hoje.find(b => b.start > now);
  const diario = on('diary') && !!db.prepare("SELECT 1 FROM diary_entries WHERE user_id=? AND day=? AND text!=''").get(u.id, t);
  const wk = db.prepare('SELECT priorities, reviewed_at FROM weekly_plans WHERE user_id=? AND week_start=?').get(u.id, weekStart(t));
  const prioridades = wk ? (JSON.parse(wk.priorities || '[]') || []).length : 0;
  const L = E.levelInfo(E.totalXP(u)), dia = weekday(t); // 0 = domingo

  const passos = [];
  if (!(idt.who_i_am || '').trim()) passos.push('definir a identidade (quem quer ser)');
  if (!goals.length) passos.push('criar a primeira meta');
  else if (semAcao.length) passos.push(`pôr ações no plano da meta "${semAcao[0].title}"`);
  if (!habits.length) passos.push('criar dois ou três hábitos pequenos');
  if (!blocks.length) passos.push('montar a rotina com blocos de horário');
  const R = roteiro(u);
  if (R.items.length) { // com roteiro, o dia segue a ordem dele (o próximo primeiro)
    const falta = R.items.filter(i => i.done === false);
    [...falta.filter(i => i.key === R.next), ...falta.filter(i => i.key !== R.next)].forEach(i => passos.push(`${i.detail} (${i.label})`));
  } else {
    if (pend.length) passos.push(`marcar os hábitos de hoje (faltam: ${pend.slice(0, 4).join(', ')})`);
    if (on('diary') && !diario && now >= '18:00') passos.push('escrever o diário de hoje');
  }
  if (goals.length && !prioridades) passos.push('escolher as metas prioritárias da semana');
  if ((dia === 0 || dia === 6) && !wk?.reviewed_at && goals.length) passos.push('fazer a revisão da semana');
  if (!passos.length) passos.push(prox ? `seguir a rotina: às ${prox.start}, ${prox.name}` : 'manter o ritmo: está tudo em dia');

  const nova = !goals.length && !habits.length && !blocks.length;
  return [
    `# Situação de ${(u.name || '').split(' ')[0] || 'a pessoa'} agora`,
    nova ? '- Pessoa nova: ainda não montou metas, hábitos nem rotina. Se ela não pedir outra coisa, ofereça começar pelo passo 1.' : null,
    `- Identidade: ${(idt.who_i_am || '').trim() ? 'definida' : 'ainda não definida'}.`,
    `- Metas ativas: ${goals.length}${goals.length ? ` (${goals.slice(0, 5).map(g => g.title).join('; ')})` : ''}${semAcao.length ? `; sem ações pendentes: ${semAcao.slice(0, 3).map(g => g.title).join('; ')}` : ''}.`,
    `- Hábitos: ${habits.length}; hoje ${st.completed} de ${st.total} feitos${pend.length ? ` (faltam: ${pend.slice(0, 6).join(', ')})` : ''}.`,
    `- Rotina: ${blocks.length} blocos${agora ? `; agora: ${agora.name} até ${agora.end}` : ''}${prox ? `; próximo: ${prox.start} ${prox.name}` : ''}.`,
    on('diary') ? `- Diário de hoje: ${diario ? 'escrito' : 'ainda não'}.` : null,
    roteiroTexto(R),
    `- Semana: ${prioridades ? `${prioridades} metas prioritárias` : 'sem prioridades escolhidas'}; revisão ${wk?.reviewed_at ? 'feita' : 'não feita'}.`,
    `- Nível ${L.level}, sequência de ${u.settings.streak?.current || 0} dias, XP de hoje ${E.dayXP(u, t).net}.`,
    `- Próximos passos sugeridos, em ordem: ${passos.slice(0, 3).join('; ')}.`,
  ].filter(Boolean).join('\n');
}

/* ---------- roteiro do dia ----------
   Uma lista fixa do que se faz todo dia (Checklist, ações de metas com prazo até hoje, Diário, a Rotina de agora e a revisão
   de recaída que vence em 24 h), em ordem de horário, com feito / não feito conferido nos dados. A lista sai daqui, nunca
   do modelo: a IA só conduz (diz o próximo, oferece fazer, passa para o seguinte).
   done: true feito, false falta, null sem como conferir (aparece, mas não conta no "faltam"). */
const DAILY = ['checklist', 'goals', 'diary', 'routine'];
const WHEN = { manha: 0, dia: 1, noite: 2 };
const J = s => { try { return JSON.parse(s); } catch { return null; } };
function roteiro(u) {
  const on = id => E.moduleOn(u, id), t = E.today(u), now = hm(u), daily = k => on(k) && DAILY.includes(k);
  const items = [], add = (key, label, when, done, detail, short) => items.push({ key, label, when, done, detail, short: short || detail });
  if (daily('checklist')) {
    const st = E.dayStatus(u, t), pend = st.due.filter(h => !st.done.includes(h)).map(h => h.label);
    if (st.total) add('checklist', 'Checklist', 'dia', !pend.length, pend.length ? L(`marcar ${pend.length} ${pend.length === 1 ? 'hábito' : 'hábitos'}: ${pend.slice(0, 4).join(', ')}`, `check off ${pend.length} ${pend.length === 1 ? 'habit' : 'habits'}: ${pend.slice(0, 4).join(', ')}`) : L(`os ${st.total} hábitos de hoje feitos`, `all ${st.total} of today's habits done`), L(`marcar ${pend.length} ${pend.length === 1 ? 'hábito' : 'hábitos'}`, `check off ${pend.length} ${pend.length === 1 ? 'habit' : 'habits'}`));
  }
  if (daily('goals')) {
    const due = db.prepare("SELECT a.title, g.title goal FROM goal_actions a JOIN goals g ON g.id=a.goal_id WHERE a.user_id=? AND a.status!='done' AND a.due_day IS NOT NULL AND a.due_day<=? AND g.status='active' ORDER BY a.due_day, a.position").all(u.id, t);
    if (due.length) add('goals', L('Metas', 'Goals'), 'manha', false, L(`concluir ${due.length === 1 ? 'a ação' : `${due.length} ações`}: `, `finish ${due.length === 1 ? 'the action' : `${due.length} actions`}: `) + due.slice(0, 3).map(a => `${a.title} (${a.goal})`).join('; '), L(`concluir ${due.length === 1 ? 'uma ação' : `${due.length} ações`} das metas`, `finish ${due.length === 1 ? 'a goal action' : `${due.length} goal actions`}`));
  }
  if (daily('workouts')) {
    const s = db.prepare('SELECT name FROM workout_sessions WHERE user_id=? AND day=? ORDER BY ts DESC LIMIT 1').get(u.id, t);
    if (s) add('workouts', L('Treino', 'Workout'), 'dia', true, L('treino feito: ', 'workout done: ') + s.name);
    else {
      const plans = db.prepare('SELECT id, name FROM workout_plans WHERE user_id=? ORDER BY rowid').all(u.id);
      const last = db.prepare('SELECT plan_id FROM workout_sessions WHERE user_id=? ORDER BY ts DESC LIMIT 1').get(u.id);
      const i = last ? plans.findIndex(p => p.id === last.plan_id) : -1, next = plans.length ? plans[(i + 1) % plans.length] : null;
      add('workouts', L('Treino', 'Workout'), 'dia', false, next ? L(`registrar o treino (próxima ficha: ${next.name})`, `log the workout (next plan: ${next.name})`) : L('registrar o treino de hoje', "log today's workout"), next ? L(`o treino (ficha ${next.name})`, `the workout (${next.name})`) : L('o treino', 'the workout'));
    }
  }
  if (daily('finance')) {
    const n = db.prepare("SELECT COUNT(*) n FROM finance_entries WHERE user_id=? AND day=? AND recurring_id IS NULL").get(u.id, t).n;
    add('finance', L('Finanças', 'Finances'), 'dia', n > 0, n ? L(`${n} ${n === 1 ? 'lançamento' : 'lançamentos'} hoje`, `${n} ${n === 1 ? 'entry' : 'entries'} today`) : L('lançar os gastos de hoje', "log today's spending"), L('lançar os gastos', 'log spending'));
  }
  if (daily('challenges')) {
    const c = db.prepare("SELECT slug, checks FROM challenges WHERE user_id=? AND status='active'").get(u.id);
    if (c) { const d = (J(c.checks) || {})[t]; add('challenges', L('Desafio', 'Challenge'), 'dia', Array.isArray(d) && d.length > 0 && d.every(Boolean), L('conferir as regras do desafio de hoje', "check today's challenge rules"), L('o desafio', 'the challenge')); }
  }
  if (on('vices')) { // recaída sem revisão vale mesmo fora do "todo dia": a revisão tem prazo de 24 h
    const r = db.prepare('SELECT v.name FROM relapses r JOIN vices v ON v.id=r.vice_id WHERE r.user_id=? AND r.reviewed_at IS NULL AND r.ts>? ORDER BY r.ts DESC LIMIT 1').get(u.id, Date.now() - 864e5);
    if (r) add('vices', L('Vícios', 'Vices'), 'dia', false, L(`revisar a recaída de ${r.name} (prazo de 24 h)`, `review the ${r.name} relapse (within 24 h)`), L('revisar a recaída', 'review the relapse'));
  }
  if (daily('quests')) {
    const q = db.prepare("SELECT title FROM quests WHERE user_id=? AND status='active' ORDER BY created_at LIMIT 1").get(u.id);
    if (q) add('quests', 'Quests', 'dia', null, L(`avançar a quest "${q.title}"`, `move the quest "${q.title}" forward`));
  }
  if (daily('diary')) {
    const w = !!db.prepare("SELECT 1 FROM diary_entries WHERE user_id=? AND day=? AND text!=''").get(u.id, t);
    add('diary', L('Diário', 'Journal'), 'noite', u.settings.paper_diary ? null : w, u.settings.paper_diary ? L('escrever o diário no caderno', 'write the journal in your notebook') : w ? L('diário de hoje escrito', "today's journal written") : L('escrever o diário de hoje', "write today's journal"), L('o diário', 'the journal'));
  }
  if (daily('egos')) {
    const r = !!db.prepare('SELECT 1 FROM ego_reflections WHERE user_id=? AND day=?').get(u.id, t);
    add('egos', 'Egos', 'noite', r, r ? L('reflexão de hoje feita', "today's reflection done") : L('fazer a reflexão dos Egos', 'do the Egos reflection'), L('a reflexão dos Egos', 'the Egos reflection'));
  }
  items.sort((a, b) => WHEN[a.when] - WHEN[b.when]); // estável: dentro do horário, a ordem acima
  const blocks = daily('routine') ? db.prepare('SELECT name, start, end, weekdays FROM routine_blocks WHERE user_id=? ORDER BY start').all(u.id).filter(b => (J(b.weekdays) || []).includes(weekday(t))) : [];
  const agora = blocks.find(b => b.start <= now && now < b.end), prox = blocks.find(b => b.start > now);
  const falta = items.filter(i => i.done === false), noite = now >= '18:00';
  // o próximo: o primeiro que falta; os da noite só passam na frente depois das 18h ou quando não sobra outro
  const next = falta.find(i => i.when !== 'noite' || noite) || falta[0] || null;
  return { day: t, now, items, pending: falta.length, next: next ? next.key : null,
    routine: { now: agora ? { name: agora.name, end: agora.end } : null, next: prox ? { name: prox.name, start: prox.start } : null } };
}
const RT_LINE = { true: '[feito]', false: '[falta]', null: '[conferir]' };
function roteiroTexto(r) {
  if (!r.items.length && !r.routine.now && !r.routine.next) return null;
  return [`- Roteiro de hoje (o que se faz todo dia, em ordem; faltam ${r.pending}):`,
    ...r.items.map((i, n) => `  ${n + 1}. ${RT_LINE[i.done]} ${i.label}: ${i.detail}${i.when === 'noite' ? ' (à noite)' : ''}${i.key === r.next ? ' <- PRÓXIMO' : ''}`),
    r.routine.now || r.routine.next ? `  Rotina: ${r.routine.now ? `agora ${r.routine.now.name} até ${r.routine.now.end}` : ''}${r.routine.now && r.routine.next ? '; ' : ''}${r.routine.next ? `próximo às ${r.routine.next.start}: ${r.routine.next.name}` : ''}.` : null,
  ].filter(Boolean).join('\n');
}
// a frase com que o Sigo abre o dia (uma vez por dia, sem chamar a IA: rápido, de graça e exato)
function abertura(u) {
  if (isEn()) return aberturaEn(u);
  const r = roteiro(u), now = hm(u), nome = (u.name || '').split(' ')[0];
  const oi = `${now < '12:00' ? 'Bom dia' : now < '18:00' ? 'Boa tarde' : 'Boa noite'}${nome ? `, ${nome}` : ''}!`;
  const falta = r.items.filter(i => i.done === false), feitos = r.items.filter(i => i.done === true).length;
  if (!r.items.length) return { text: `${oi} Ainda não tem nada para hoje no roteiro: monte hábitos no Checklist, blocos na Rotina ou ações com data nas Metas, e eu te guio por eles.`, suggestions: ['O que eu faço hoje?'] };
  if (!falta.length) return { text: `${oi} Seu roteiro de hoje está em dia${feitos ? ` (${feitos} de ${r.items.length} feitos)` : ''}. ${r.routine.next ? `Na rotina, às ${r.routine.next.start}: ${r.routine.next.name}.` : 'Bom trabalho.'}`, suggestions: ['O que mais posso fazer hoje?'] };
  const next = falta.find(i => i.key === r.next) || falta[0];
  const lista = falta.map(i => i.short + (i.when === 'noite' && now < '18:00' ? ' (à noite)' : ''));
  const resto = lista.length > 1 ? `${lista.slice(0, -1).join(', ')} e ${lista[lista.length - 1]}` : lista[0];
  return { text: `${oi} Roteiro de hoje: ${falta.length === 1 ? 'falta 1 coisa' : `faltam ${falta.length} coisas`}: ${resto}. Primeiro: ${next.detail}. Vamos?`, suggestions: ['Bora', 'Agora não'] };
}
function aberturaEn(u) {
  const r = roteiro(u), now = hm(u), nome = (u.name || '').split(' ')[0];
  const oi = `${now < '12:00' ? 'Good morning' : now < '18:00' ? 'Good afternoon' : 'Good evening'}${nome ? `, ${nome}` : ''}!`;
  const falta = r.items.filter(i => i.done === false), feitos = r.items.filter(i => i.done === true).length;
  if (!r.items.length) return { text: `${oi} There's nothing on today's plan yet: set up habits in Checklist, blocks in Routine or dated actions in Goals, and I'll guide you through them.`, suggestions: ['What should I do today?'] };
  if (!falta.length) return { text: `${oi} Today's plan is all done${feitos ? ` (${feitos} of ${r.items.length} done)` : ''}. ${r.routine.next ? `Next on your routine, at ${r.routine.next.start}: ${r.routine.next.name}.` : 'Great work.'}`, suggestions: ['What else can I do today?'] };
  const next = falta.find(i => i.key === r.next) || falta[0];
  const lista = falta.map(i => i.short + (i.when === 'noite' && now < '18:00' ? ' (tonight)' : ''));
  const resto = lista.length > 1 ? `${lista.slice(0, -1).join(', ')} and ${lista[lista.length - 1]}` : lista[0];
  return { text: `${oi} Today's plan: ${falta.length === 1 ? '1 thing left' : `${falta.length} things left`}: ${resto}. First: ${next.detail}. Shall we?`, suggestions: ["Let's go", 'Not now'] };
}

// para o cérebro local (sem IA): o próximo passo em texto curto
function proximo(u) { const s = situacao(u).split('\n').pop(); return s.replace(/^- Próximos passos sugeridos, em ordem: /, ''); }

module.exports = { text, situacao, proximo, roteiro, roteiroTexto, abertura, DAILY, TELAS };
