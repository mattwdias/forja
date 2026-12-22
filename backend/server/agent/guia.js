// O que o assistente sabe do app para guiar a pessoa: a cadeia, o dia a dia, por onde começar e onde fica cada tela.
// text(u) é fixo por conjunto de módulos (vai no começo do prompt, que o servidor de IA guarda em cache).
// situacao(u) muda a cada mensagem: o que a pessoa já tem montado e o próximo passo sugerido.
// As telas seguem o Tour pelo app (frontend/src/views9.js, TOUR_FLOW). Mudou uma tela? Mude lá e aqui.
const { db } = require('../db');
const E = require('../engine');
const { nowHM, weekStart, weekday } = require('../util');

const TELAS = [
  ['dashboard', 'Início', 'painel do dia: XP, checklist, rotina e o que vem a seguir. O dia começa aqui.'],
  ['goals', 'Metas', 'identidade (quem quer ser), metas e, em cada meta, o plano de ação com as ações (botão Ação). Também a semana: prioridades e revisão. Nova meta no botão Nova meta.'],
  ['vision-board', 'Vision board', 'imagens e frases do que a pessoa quer viver, ligadas às metas.'],
  ['routine', 'Rotina', 'os blocos de horário da semana. Novo bloco no botão Novo bloco; toque num bloco para editar.'],
  ['checklist', 'Checklist', 'os hábitos do dia: tocar no hábito marca como feito. Novo hábito no botão Novo hábito.'],
  ['workouts', 'Treinos', 'fichas de treino (Nova ficha) e os treinos feitos.'],
  ['diary', 'Diário', 'no fim do dia: o que viveu, gratidão, marco do dia e emoções. Quem escreve no papel usa Escanear página: a IA transcreve a foto no texto do dia.'],
  ['assistant', 'Assistente', 'este chat, o Modo voz, as conversas e os lembretes. Personas (no começo de uma conversa nova, em Falar com, ou na tela Personas): assistentes com um papel (professor, personal trainer, engenheiro de IA…), um prompt próprio e notas ligadas como base de conhecimento; não mexem nos dados do app.'],
  ['notes', 'Notas', 'notas livres em Markdown, ligadas a metas e hábitos; [[Título]] liga uma nota a outra e o Mapa mostra tudo. Ler e Editar têm botão de tela cheia. Escanear transforma a foto de uma página de caderno numa nota.'],
  ['quests', 'Quests', 'missões fora da zona de conforto, com etapas e dificuldade. Nova quest no botão Nova quest; Gerar quest sugere uma (pela identidade, metas e cidade do Perfil), e ela só entra se a pessoa aceitar.'],
  ['vices', 'Vícios', 'dias limpo de cada vício (Rastrear vício). Recaída se registra lá e se revisa em até 24h.'],
  ['channelings', 'Canalização', 'bateu o impulso: respirar, dar nota à vontade e trocar por uma ação boa, em 4 passos. O botão fica sempre à mão.'],
  ['egos', 'Egos', 'o lado forte contra o fraco: cada ação do dia vira um voto; à noite, a reflexão de quem venceu.'],
  ['challenges', 'Desafios', 'desafios de 30 dias com regras fixas, um por vez.'],
  ['finance', 'Finanças', 'entradas e saídas (Nova entrada), contas recorrentes e caixinhas. O print ou PDF do extrato do banco entra pelo botão Lançar extrato da tela ou por este chat, e você lança tudo de uma vez.'],
  ['calendar', 'Calendário', 'o mês inteiro: XP de cada dia, hábitos, diário e treinos.'],
  ['videos', 'Vídeos', 'só os canais que a pessoa escolheu, e Shorts com tempo limite.'],
  ['profile', 'Perfil', 'aparência, sons, fuso, música, acesso por API e Módulos (ligar e desligar telas).'],
];

function text(u) {
  const on = id => E.moduleOn(u, id);
  const noite = [on('diary') && 'escrever o Diário (+10 XP; dia sem diário tira 5)', on('egos') && 'fazer a reflexão dos Egos (+10)', 'conferir se o checklist fechou (dia incompleto tira 15; 7 dias seguidos completos dão 1 escudo, que protege a sequência)'].filter(Boolean);
  const durante = ['seguir os blocos da Rotina', 'marcar no Checklist cada hábito feito (+5 XP; o dia todo completo dá +10 de combo)', 'concluir ações das metas (+10)', on('workouts') && 'registrar o treino (+15)', on('finance') && 'lançar os gastos', on('quests') && 'avançar uma quest', on('channelings') && 'se bater um impulso ruim, usar a Canalização (+20 na primeira do dia)'].filter(Boolean);
  return [
    '# Como o Forja funciona (use para guiar a pessoa)',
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
  if (pend.length) passos.push(`marcar os hábitos de hoje (faltam: ${pend.slice(0, 4).join(', ')})`);
  if (on('diary') && !diario && now >= '18:00') passos.push('escrever o diário de hoje');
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
    `- Semana: ${prioridades ? `${prioridades} metas prioritárias` : 'sem prioridades escolhidas'}; revisão ${wk?.reviewed_at ? 'feita' : 'não feita'}.`,
    `- Nível ${L.level}, sequência de ${u.settings.streak?.current || 0} dias, XP de hoje ${E.dayXP(u, t).net}.`,
    `- Próximos passos sugeridos, em ordem: ${passos.slice(0, 3).join('; ')}.`,
  ].filter(Boolean).join('\n');
}

// para o cérebro local (sem IA): o próximo passo em texto curto
function proximo(u) { const s = situacao(u).split('\n').pop(); return s.replace(/^- Próximos passos sugeridos, em ordem: /, ''); }

module.exports = { text, situacao, proximo, TELAS };
