import type { LifeArea } from '../../../../shared/api.types.ts';
import { isModuleOn } from '../../game/app-modules.ts';
import { sustainedTexts } from '../../game/identity.ts';
import type { User } from '../../game/user.ts';
import { plain } from '../../lib/util.ts';
import { nextSteps } from '../guide.ts';
import { bullets, capitalize, listWith, lowerFirst, withoutQuestionMark, type Intent, type Language, type LocalAnswer, type Outage, type Talk } from './intent.ts';

const list = listWith('e', count => `e mais ${count}`);
const plural = (count: number): string => count === 1 ? '' : 's';
/** Como escrever de volta o que chegou sem acento. */
const ACCENTED: Record<string, string> = {
  amanha: 'amanhã', 'depois de amanha': 'depois de amanhã', terca: 'terça', sabado: 'sábado', financas: 'finanças', saude: 'saúde', fe: 'fé',
};
const accented = (word: string): string => ACCENTED[word] ?? word;
const AREAS: Record<string, LifeArea> = {
  carreira: 'career', trabalho: 'career', financas: 'finance', dinheiro: 'finance', financeiro: 'finance', saude: 'health', corpo: 'health', estudo: 'learning', estudos: 'learning',
  aprendizado: 'learning', pessoal: 'personal', relacionamento: 'relationships', mente: 'mind', lazer: 'leisure', espiritual: 'spirituality', fe: 'spirituality',
};

const outageNotice = (outage: Outage): string => `${outage === 'credit' ? 'Estou sem a IA agora: acabou o crédito dela no OpenRouter. Até recarregar,' : 'A IA não respondeu agora. Enquanto ela não volta,'} só entendo pedidos simples, como "como está meu dia" ou "me lembra de pagar a conta amanhã".`;

const intents: Intent[] = [
  { id: 'greeting', pattern: /^(?:(?:oi+e?|ola|opa|e ?a[ei]|salve|fala( ai)?|alo|tudo (?:bem|bom|certo|joia|tranquilo)|td (?:bem|bom)|blz|beleza|como (?:voce|vc|ce) (?:esta|ta|vai)|como vai|sigo|(?:e|com) (?:voce|vc))(?:[\s,.!?]+|$))+$/, answer: ({ outage }) =>
    ({ text: outage ? `Oi! ${outageNotice(outage)}` : 'Oi! Tudo certo por aqui. O que você precisa?', suggestions: ['Como está meu dia?', 'Ajuda'] }) },
  { id: 'guide', pattern: /\b(por onde (eu )?comec\w*|como (eu )?comec\w*|o que (eu )?(faco|devo fazer|preciso fazer|tenho que fazer) (agora|hoje|primeiro)|como funciona (o app|o sigo|o forja|isso aqui|esse app)|(to|estou|tô) perdid\w*|me guia|me orienta|proximo passo|qual o proximo passo|o que falta hoje|roteiro( de hoje| do dia)?)\b/, answer: ({ user, voice }) => {
    const steps = nextSteps(user);
    if (voice) return { text: `Meu conselho agora: ${steps.slice(0, 2).join(', depois ')}.`, suggestions: ['Como está meu dia?', 'Ajuda'] };
    return {
      text: `O Sigo funciona em cadeia: **identidade e valores → metas → plano de ação → rotina e hábitos**. Para o seu momento, os próximos passos são:\n${bullets(steps.map(capitalize))}\n\nO **Tour pelo app** (menu Mais) mostra cada tela.`,
      suggestions: ['Como está meu dia?', 'Ajuda'],
    };
  } },
  { id: 'help', pattern: /^(ajuda|help|o que (voce|vc) (sabe|consegue|pode) fazer|comandos|como (te )?uso|o que da pra (fazer|perguntar))\b/, answer: ({ user, voice }) => {
    const examples = helpExamples(user);
    if (voice) return { text: `Pode me pedir coisas como: ${list(examples.slice(0, 5).map(example => example.replace(/"/g, '')))}.` };
    return { text: `Eu consulto seus dados no banco e faço algumas coisas por você. Experimente:\n${bullets(examples)}\n\nPor enquanto eu entendo frases comuns; quando uma IA for plugada, a conversa fica livre usando estas mesmas ferramentas.` };
  } },

  /* ---------- lembretes ---------- */
  { id: 'reminder_list', module: 'assistant', pattern: /\b(meus lembretes|quais (sao )?(os )?(meus )?lembretes|lista(r)? (de )?lembretes|o que (eu )?tenho (pra|para) lembrar|lembretes pendentes)\b/, answer: ({ use, voice }) => {
    const reminders = use('list_reminders');
    if (!reminders.length) return { text: 'Você não tem lembretes pendentes.' };
    if (voice) return { text: `Você tem ${reminders.length} lembrete${plural(reminders.length)}: ${list(reminders.map(({ text, when }) => `${text}, ${when}`), 4)}.` };
    return { text: `Seus lembretes pendentes:\n${bullets(reminders.map(({ text, when, overdue }) => `${overdue ? '⚠️ ' : ''}**${text}** · ${when}`))}` };
  } },
  { id: 'reminder_done', module: 'assistant', pattern: /^(?:conclui|concluir|marca(?:r)? como feito|feito|ja fiz|apaga(?:r)?|remove(?:r)?|tira(?:r)?) (?:o )?lembrete (?:de |do |da )?(.+)/, answer: ({ use }, [, reminder]) => {
    const done = use('complete_reminder', { reminder: reminder! });
    return { text: done.found ? `Feito: "${done.text}" saiu da lista.` : 'Não achei esse lembrete. Diga "meus lembretes" para ver a lista.' };
  } },
  { id: 'reminder', module: 'assistant', pattern: /^(?:(?:me )?lembr(?:a|e|ar)(?:-me)?|cria(?:r)? (?:um )?lembrete|adiciona(?:r)? (?:um )?lembrete|novo lembrete|lembrete|nao (?:me )?deixa esquecer|nao esquecer)\s*(?:de |que |para |pra |do |da |:|,)?\s*(.+)$/, answer: ({ use, said }, [, request]) => {
    const { id, text, due_at, when } = use('create_reminder', { text: said.replace(/^.*?(lembr\S*|lembrete|esquecer)\s*(-me)?\s*(de |que |para |pra |do |da |:|,)?\s*/i, '') || request! });
    const reply = due_at ? `Combinado. Vou te lembrar de "${text}" ${when}.` : `Anotei "${text}" nos seus lembretes, sem hora. Quer que eu marque um horário? Diga, por exemplo, "me lembra de ${lowerFirst(text)} amanhã às 9h".`;
    return { text: reply, created: [{ type: 'reminder', id }] };
  } },

  /* ---------- o dia ---------- */
  { id: 'complete_habit', module: 'checklist', pattern: /^(?:ja )?(?:fiz|feito|terminei|conclui|completei|marquei|marca|marcar|marque|check(?:ei)?)\s+(?:o |a |os |as |meu |minha |o habito |a tarefa )?(.+)$/, answer: ({ user, use }, [, habit]) => {
    const done = use('complete_habit', { habit: habit! }), { gamification } = user.settings;
    if (!done.found) return { text: `Não achei "${habit}" no seu checklist. Seus hábitos: ${list(done.habits, 8)}.` };
    if (done.already_done) return { text: `"${done.habit}" já estava marcado hoje.` };
    const left = done.remaining > 0 ? ` ${done.remaining === 1 ? 'Falta 1' : `Faltam ${done.remaining}`} no checklist de hoje.` : ` Checklist do dia completo!${gamification ? ' Combo garantido.' : ''}`;
    return { text: `Boa! Marquei "${done.habit}"${gamification ? ' (+5 XP)' : ''}.${left}` };
  } },
  { id: 'today', pattern: /\b(como (esta|ta) (o )?meu dia|resumo do dia|o que (eu )?tenho (pra |para )?hoje|meu dia|bom dia|boa tarde|boa noite|agenda de hoje|o que tem hoje|status)\b/, answer: ({ use, heard }) => {
    const { checklist: { pending, total }, routine, reminders, level, xp_today = 0, streak } = use('get_today'), [greeting] = heard.match(/bom dia|boa tarde|boa noite/) ?? [];
    const parts = [
      !total ? 'Nada programado no checklist hoje' : pending.length ? `No checklist faltam ${pending.length} de ${total}: ${list(pending, 4)}` : `Checklist completo (${total} de ${total})`,
      routine.now && `Agora é hora de ${routine.now}`,
      routine.next && `depois vem ${routine.next}`,
      reminders.length && `lembretes: ${list(reminders.map(({ text, when }) => `${text} (${when})`), 3)}`,
      level ? `você está no nível ${level}, com ${xp_today >= 0 ? '+' : ''}${xp_today} XP hoje e ${streak} dia${plural(streak)} de sequência` : streak > 0 && `sua sequência está em ${streak} dia${plural(streak)}`,
    ].filter(part => typeof part === 'string');
    const summary = parts.map(capitalize).join('. ').replace(/\. Depois vem/, ', depois vem');
    return { text: `${greeting ? `${capitalize(greeting)}! ` : ''}${summary}.`, suggestions: pending.slice(0, 1).map(habit => `Fiz ${habit}`) };
  } },
  { id: 'checklist', module: 'checklist', pattern: /\b(checklist|habitos|o que falta( fazer)?( hoje)?|tarefas de hoje)\b/, answer: ({ use }) => {
    const habits = use('list_habits').filter(habit => habit.due_today), labels = (done: boolean) => habits.filter(habit => habit.done_today === done).map(habit => habit.label);
    const pending = labels(false), done = labels(true);
    if (!habits.length) return { text: 'Nada programado no checklist para hoje.' };
    if (!pending.length) return { text: `Tudo feito hoje: ${list(done, 6)}. 🔥` };
    return { text: `Faltam ${pending.length} de ${habits.length}: ${list(pending, 6)}.${done.length ? ` Já feitos: ${list(done, 4)}.` : ''}`, suggestions: pending.slice(0, 2).map(habit => `Fiz ${habit}`) };
  } },

  /* ---------- metas ---------- */
  { id: 'next_actions', module: 'goals', pattern: /\b(proxim[oa]s? (passos?|acoes|acao)|o que (eu )?(devo|posso|preciso) fazer( agora)?|por onde comec[oa])\b/, answer: ({ use, voice }) => {
    const actions = use('next_actions');
    if (!actions.length) return { text: 'Seus planos de ação não têm nada pendente. Que tal criar a próxima ação de uma meta?' };
    if (voice) return { text: `As próximas ações são: ${list(actions.map(action => action.title), 3)}.` };
    return { text: `Próximas ações dos seus planos:\n${bullets(actions.map(({ title, goal, due_day }) => `**${title}** · ${goal}${due_day ? ` · até ${due_day}` : ''}`))}` };
  } },
  { id: 'goal_detail', module: 'goals', pattern: /\b(?:como (?:esta|ta|anda) (?:a )?(?:minha )?meta|meta (?:de |do |da )?|sobre a meta |detalhes da meta )(.{3,})$/, answer: (talk, [, about]) => {
    const name = about!.replace(/\?$/, '').replace(/^\s*(de|do|da|dos|das)\s+/, '').trim(), area = AREAS[plain(name)];
    if (area) return goalsIn(talk, area, accented(plain(name)));
    const goal = talk.use('get_goal', { goal: name });
    if (!goal.found) return null;
    return { text: [
      `**${goal.title}** (${goal.area}) está em ${goal.progress}%.`,
      goal.why && `Por quê: ${goal.why}`,
      goal.target_date && `Prazo: ${goal.target_date}.`,
      goal.next_actions.length && `Próximas ações: ${list(goal.next_actions, 4)}.`,
      goal.habits.length && `Hábitos que sustentam: ${list(goal.habits)}.`,
      goal.notes.length && !talk.voice && `Notas ligadas: ${list(goal.notes)}.`,
    ].filter(Boolean).join(talk.voice ? ' ' : '\n') };
  } },
  { id: 'goals', module: 'goals', pattern: /\b(?:minhas metas|quais (?:sao )?(?:as )?(?:minhas )?metas|metas(?: ativas)?|objetivos)\b(?: (?:de|da|do|em) (?<area>\w+))?/, answer: (talk, { groups }) => {
    const word = groups?.area ?? '', area = AREAS[word];
    if (area) return goalsIn(talk, area, accented(word));
    const goals = talk.use('list_goals'), [first] = goals;
    if (!first) return { text: 'Você ainda não tem metas ativas. Crie a primeira na tela Metas.' };
    if (talk.voice) return { text: `Você tem ${goals.length} metas ativas. Algumas: ${list(goals.map(goal => goal.title), 4)}.` };
    const byArea = [...Map.groupBy(goals, goal => goal.area)].map(([name, items]) => `\n**${name}**\n${bullets(items.map(goalLine))}`);
    return { text: `Suas ${goals.length} metas ativas:\n${byArea.join('\n')}`, suggestions: ['Próximas ações', `Como está a meta ${first.title.split(' ').slice(0, 3).join(' ')}`] };
  } },
  { id: 'identity', module: 'identity', pattern: /\b(quem (eu )?sou|minha identidade|meu norte|meus (valores|principios)|o que eu rejeito)\b/, answer: ({ use, voice }) => {
    const { who_i_am, i_sustain, i_reject } = use('get_identity');
    if (!who_i_am) return { text: 'Sua identidade ainda está em branco. Preencha na tela Identidade.' };
    const sustained = sustainedTexts(i_sustain), sustain = sustained.length ? ` Você sustenta ${list(sustained, voice ? 4 : 8)}.` : '', reject = i_reject.length ? ` E rejeita ${list(i_reject, 4)}.` : '';
    return { text: `Seu norte: "${who_i_am.replace(/[.\s]+$/, '')}".${sustain}${reject}` };
  } },

  /* ---------- rotina, progresso, finanças, vícios e treinos ---------- */
  { id: 'routine', module: 'routine', pattern: /\b(minha rotina|rotina( de)?( hoje| amanha| (na |no )?\w+-?feira| sabado| domingo)?|o que (eu )?faco agora|qual (e )?o proximo bloco|agenda de amanha)\b/, answer: ({ use, heard, voice }) => {
    const [word] = heard.match(/\b(amanha|depois de amanha|segunda|terca|quarta|quinta|sexta|sabado|domingo)\b/) ?? [], { day, blocks } = use('get_routine', { day: word }), name = accented(word ?? 'hoje');
    if (!blocks.length) return { text: `Nenhum bloco de rotina ${word ? 'nesse dia' : 'hoje'}.` };
    return { text: voice ? `${capitalize(name)} você tem ${list(blocks, 5)}.` : `Rotina de ${name} (${day}):\n${bullets(blocks)}` };
  } },
  { id: 'progress', pattern: /\b(meu nivel|qual (e )?meu nivel|quanto(s)? xp|meu xp|minha sequencia|sequencia|streak|escudos?)\b/, answer: ({ use }) => {
    const { game, streak, best_streak } = use('get_progress'), days = `Sequência de ${streak} dia${plural(streak)} (recorde ${best_streak})`;
    if (!game) return { text: `${days}.` };
    const { level, tier, xp_total, xp_to_next, shields } = game;
    return { text: `Nível ${level} (${tier}), ${xp_total} XP no total, faltam ${xp_to_next} para o próximo. ${days} e ${shields} escudo${plural(shields)}.` };
  } },
  { id: 'finance', module: 'finance', pattern: /\b(quanto (eu )?gastei|gastos|financas|meu saldo|saldo|dinheiro do mes|entradas|despesas)\b/, answer: ({ use }) => {
    const { month, entries, income, expenses, balance, top_categories } = use('finance_summary');
    if (!entries) return { text: `Nenhum lançamento em ${month} ainda.` };
    return { text: `Em ${month}: entraram ${income}, saíram ${expenses}, saldo de ${balance}.${top_categories.length ? ` Maiores gastos: ${list(top_categories, 3)}.` : ''}` };
  } },
  { id: 'vices', module: 'vices', pattern: /\b(vicios?|dias limpo|quantos dias (estou |to )?(limpo|sem))\b/, answer: ({ use }) => {
    const vices = use('vices_status');
    return { text: vices.length ? `${list(vices.map(({ name, days_clean, best }) => `${name}: ${days_clean} dia${plural(days_clean)} limpo (recorde ${best})`))}.` : 'Você não está rastreando nenhum vício.' };
  } },
  { id: 'workouts', module: 'workouts', pattern: /\b(treinos?|ultimo treino|academia)\b/, answer: ({ use }) => {
    const workouts = use('recent_workouts');
    return { text: workouts.length ? `Últimos treinos: ${list(workouts.map(({ name, day, duration_minutes }) => `${name} em ${day} (${duration_minutes} min)`), 3)}.` : 'Nenhum treino registrado ainda.' };
  } },

  /* ---------- notas e diário ---------- */
  { id: 'note_create', module: 'notes', pattern: /^(?:anota(?:r)?|anote|salva(?:r)?|guarda(?:r)?|registra(?:r)?|nova nota|cria(?:r)? (?:uma )?nota|ideia)(?: (?:uma |a |essa |esta )?(?:ideia|nota|isso|pensamento))?\s*(?:sobre |de |que |:|,|-)?\s*(.+)$/, answer: ({ use, said }, [, request]) => {
    const body = said.replace(/^\s*\S+(\s+(uma|a|essa|esta)?\s*(ideia|nota|isso|pensamento))?\s*(sobre |de |que |:|,|-)?\s*/i, '').trim() || request!;
    const { id, title, folder } = use('create_note', { title: capitalize(body.split(/[.!?\n]/)[0]!.split(' ').slice(0, 8).join(' ')), body: capitalize(body) });
    return { text: `Anotei na pasta ${folder}: "${title}".`, created: [{ type: 'note', id }] };
  } },
  { id: 'diary', module: 'diary', pattern: /^(?:diario|escreve(?:r)? no (?:meu )?diario|no diario|querido diario)\s*[:,-]?\s*(.+)$/, answer: ({ use, said }, [, written]) => {
    use('append_diary', { text: capitalize(said.replace(/^.*?di[aá]rio\s*[:,-]?\s*/i, '') || written!) });
    return { text: 'Guardei no diário de hoje.' };
  } },
  { id: 'note_read', module: 'notes', pattern: /\b(?:le|leia|abre|abrir|mostra|mostre) (?:a )?nota (?:de |do |da |sobre )?(.+)$/, answer: ({ use, voice }, [, wanted]) => {
    const note = use('read_note', { title: wanted! });
    if (!note.found) return null;
    const { id, title, body } = note;
    return { text: voice ? `A nota ${title} começa assim: ${body.replace(/[#*>_`\[\]]/g, '').slice(0, 400)}` : `**${title}**\n\n${body.slice(0, 2500)}${body.length > 2500 ? '\n\n…' : ''}`, links: [{ type: 'note', id, title }] };
  } },
  { id: 'note_search', module: 'notes', pattern: /\b(?:notas? (?:sobre|de|com)|o que (?:eu )?(?:escrevi|anotei|tenho) sobre|procura(?:r)?|busca(?:r)?|pesquisa(?:r)?)\s+(.+?)(?: nas notas)?\??$/, answer: (talk, [, subject]) =>
    search(talk, subject!) ?? { text: `Não achei nada sobre "${withoutQuestionMark(subject!)}" nas suas metas, notas, hábitos ou lembretes.` } },
];

const goalLine = ({ title, progress, target_date }: { title: string; progress: number; target_date: string | null }): string => `${title} · ${progress}%${target_date ? ` · até ${target_date}` : ''}`;
function goalsIn({ use, voice }: Talk, area: LifeArea, label: string): LocalAnswer {
  const goals = use('list_goals', { area });
  if (!goals.length) return { text: `Nenhuma meta ativa de ${label}.` };
  return { text: voice ? `Metas de ${label}: ${list(goals.map(({ title, progress }) => `${title}, ${progress} por cento`), 4)}.` : `Metas de ${label}:\n${bullets(goals.map(goalLine))}` };
}
function search({ use, voice }: Talk, subject: string): LocalAnswer | null {
  const query = withoutQuestionMark(subject), found = use('search_everything', { query });
  if (!found.length) return null;
  if (voice) return { text: `Sobre ${query}, achei: ${list(found.map(({ type, title }) => `${type} ${title}`), 4)}.` };
  return { text: `Sobre "${query}", achei:\n${bullets(found.map(({ type, title, snippet }) => `${type}: **${title}**${snippet ? `\n  > ${snippet}` : ''}`))}` };
}
function helpExamples(user: User): string[] {
  const when = (module: string, ...examples: string[]) => isModuleOn(user, module) ? examples : [];
  return [
    '"Como está meu dia?"', '"O que falta no checklist?"', '"Fiz o treino"',
    ...when('assistant', '"Me lembra de pagar a fatura amanhã às 9h"', '"Meus lembretes"'),
    '"Minhas metas de carreira"', '"Como está a meta da casa?"', '"Próximas ações"', '"Minha rotina de amanhã"',
    ...when('notes', '"O que eu escrevi sobre entrevistas?"', '"Anota uma ideia: …"'),
    ...when('diary', '"Diário: hoje foi um dia bom"'), ...when('finance', '"Quanto gastei este mês?"'), ...when('vices', '"Quantos dias estou limpo?"'),
  ];
}

export const portuguese: Language = {
  intents, silence: 'Pode falar.',
  moduleOff: name => ({ text: `O módulo ${name} está desligado, então não consigo fazer isso agora. Dá para ligar em Perfil → Módulos.`, suggestions: ['Ajuda'] }),
  fallback: talk => {
    const suggestions = ['Ajuda', 'Como está meu dia?'];
    if (talk.outage) return { text: outageNotice(talk.outage), suggestions };
    const found = search(talk, talk.said);
    if (found) return { text: `Não entendi direito o pedido, mas achei isto nos seus dados.\n\n${found.text}`, suggestions };
    return { text: `Ainda não sei responder isso. ${talk.voice ? 'Diga "ajuda" para ouvir exemplos.' : 'Diga "ajuda" para ver o que já sei fazer.'}`, suggestions };
  },
  attachmentsSaved: names => {
    const one = names.length === 1;
    return `Recebi ${one ? 'o anexo' : `${names.length} anexos`} (${list(names, 4)}) e ${one ? 'ele ficou guardado' : 'eles ficaram guardados'} nesta conversa. Ler o conteúdo de arquivos e imagens vai funcionar quando a IA for plugada.`;
  },
};
