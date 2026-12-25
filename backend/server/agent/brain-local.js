// Cérebro local: entende frases comuns em português sem nenhuma IA e responde usando as ferramentas.
// Quando houver um modelo de IA plugado, ele substitui este arquivo e chama as mesmas ferramentas.
const tools = require('./tools');
const { norm } = require('./when');
const E = require('../engine');
const guia = require('./guia');
const { isEn } = require('../lang');
const { thinkEn } = require('./brain-local-en');

const list = (arr, max = 5) => { const a = arr.slice(0, max); const s = a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1]; return arr.length > max ? `${s} (e mais ${arr.length - max})` : s; };
const bullets = arr => arr.map(x => `- ${x}`).join('\n');
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const low = s => s ? s[0].toLowerCase() + s.slice(1) : s;
const PRETTY = { amanha: 'amanhã', 'depois de amanha': 'depois de amanhã', terca: 'terça', sabado: 'sábado', financas: 'finanças', saude: 'saúde', fe: 'fé' };
const AREAS = { carreira: 'career', trabalho: 'career', financas: 'finance', dinheiro: 'finance', financeiro: 'finance', saude: 'health', corpo: 'health', estudo: 'learning', estudos: 'learning', aprendizado: 'learning', pessoal: 'personal', relacionamento: 'relationships', mente: 'mind', lazer: 'leisure', espiritual: 'spirituality', fe: 'spirituality' };

// cada intenção: teste na frase normalizada + resposta
const INTENTS = [
  { id: 'guide', re: /\b(por onde (eu )?comec\w*|como (eu )?comec\w*|o que (eu )?(faco|devo fazer|preciso fazer|tenho que fazer) (agora|hoje|primeiro)|como funciona (o app|o sigo|o forja|isso aqui|esse app)|(to|estou|tô) perdid\w*|me guia|me orienta|proximo passo|qual o proximo passo|o que falta hoje|roteiro( de hoje| do dia)?)\b/, go: c => {
    const p = guia.proximo(c.u);
    return { text: c.voice ? `Meu conselho agora: ${p.split('; ').slice(0, 2).join(', depois ')}.` : `O Sigo funciona em cadeia: **identidade → metas → plano de ação → ações na rotina e hábitos no checklist**. Para o seu momento, os próximos passos são:\n${bullets(p.split('; ').map(cap))}\n\nO **Tour pelo app** (menu Mais) mostra cada tela.`, suggestions: ['Como está meu dia?', 'Ajuda'] };
  } },
  { id: 'help', re: /^(ajuda|help|o que (voce|vc) (sabe|consegue|pode) fazer|comandos|como (te )?uso|o que da pra (fazer|perguntar))\b/, go: (c) => helpText(c) },

  { id: 'reminder_list', re: /\b(meus lembretes|quais (sao )?(os )?(meus )?lembretes|lista(r)? (de )?lembretes|o que (eu )?tenho (pra|para) lembrar|lembretes pendentes)\b/, module: 'assistant', go: c => {
    const r = c.call('list_reminders');
    if (!r.length) return { text: 'Você não tem lembretes pendentes.' };
    return { text: c.voice ? `Você tem ${r.length} lembrete${r.length > 1 ? 's' : ''}: ${list(r.map(x => `${x.text}, ${x.when}`), 4)}.` : `Seus lembretes pendentes:\n${bullets(r.map(x => `${x.overdue ? '⚠️ ' : ''}**${x.text}** · ${x.when}`))}` };
  } },
  { id: 'reminder_done', re: /^(conclui|concluir|marca(r)? como feito|feito|ja fiz|apaga(r)?|remove(r)?|tira(r)?) (o )?lembrete (de |do |da )?(.+)/, module: 'assistant', go: (c, m) => {
    const r = c.call('complete_reminder', { reminder: m[m.length - 1] });
    return { text: r.found ? `Feito: "${r.text}" saiu da lista.` : 'Não achei esse lembrete. Diga "meus lembretes" para ver a lista.' };
  } },
  { id: 'reminder', re: /^(?:(?:me )?lembr(?:a|e|ar)(?:-me)?|cria(?:r)? (?:um )?lembrete|adiciona(?:r)? (?:um )?lembrete|novo lembrete|lembrete|nao (?:me )?deixa esquecer|nao esquecer)\s*(?:de |que |para |pra |do |da |:|,)?\s*(.+)$/, module: 'assistant', go: (c, m) => {
    const raw = c.original.replace(/^.*?(lembr\S*|lembrete|esquecer)\s*(-me)?\s*(de |que |para |pra |do |da |:|,)?\s*/i, '') || m[1];
    const r = c.call('create_reminder', { text: raw });
    if (!r.text) return { text: 'O que você quer que eu lembre?' };
    return { text: r.due_at ? `Combinado. Vou te lembrar de "${r.text}" ${r.when}.` : `Anotei "${r.text}" nos seus lembretes, sem hora. Quer que eu marque um horário? Diga, por exemplo, "me lembra de ${low(r.text)} amanhã às 9h".`, created: [{ type: 'reminder', id: r.id }] };
  } },

  { id: 'complete_habit', re: /^(?:ja )?(?:fiz|feito|terminei|conclui|completei|marquei|marca|marcar|marque|check(?:ei)?)\s+(?:o |a |os |as |meu |minha |o habito |a tarefa )?(.+)$/, module: 'checklist', go: (c, m) => {
    const r = c.call('complete_habit', { habit: m[1] });
    if (!r.found) return { text: `Não achei "${m[1]}" no seu checklist. Seus hábitos: ${list(r.habits, 8)}.` };
    if (r.already_done) return { text: `"${r.habit}" já estava marcado hoje.` };
    return { text: `Boa! Marquei "${r.habit}" (+5 XP).${r.remaining > 0 ? ` ${r.remaining === 1 ? "Falta 1" : `Faltam ${r.remaining}`} no checklist de hoje.` : ' Checklist do dia completo! Combo garantido.'}` };
  } },

  { id: 'today', re: /\b(como (esta|ta) (o )?meu dia|resumo do dia|o que (eu )?tenho (pra |para )?hoje|meu dia|bom dia|boa tarde|boa noite|agenda de hoje|o que tem hoje|status)\b/, go: c => {
    const d = c.call('get_today'), parts = [];
    const greet = /bom dia/.test(c.n) ? 'Bom dia! ' : /boa tarde/.test(c.n) ? 'Boa tarde! ' : /boa noite/.test(c.n) ? 'Boa noite! ' : '';
    if (d.checklist.total) parts.push(d.checklist.pending.length ? `No checklist faltam ${d.checklist.pending.length} de ${d.checklist.total}: ${list(d.checklist.pending, 4)}` : `Checklist completo (${d.checklist.total} de ${d.checklist.total})`);
    else parts.push('Nada programado no checklist hoje');
    if (d.routine.now) parts.push(`Agora é hora de ${d.routine.now}`);
    if (d.routine.next) parts.push(`depois vem ${d.routine.next}`);
    if (d.reminders.length) parts.push(`lembretes: ${list(d.reminders.map(r => `${r.text} (${r.when})`), 3)}`);
    parts.push(`você está no nível ${d.level}, com ${d.xp_today >= 0 ? '+' : ''}${d.xp_today} XP hoje e ${d.streak} dia${d.streak === 1 ? '' : 's'} de sequência`);
    return { text: greet + parts.map(cap).join('. ').replace(/\. Depois vem/, ', depois vem') + '.', suggestions: d.checklist.pending.length ? [`Fiz ${d.checklist.pending[0]}`] : [] };
  } },
  { id: 'checklist', re: /\b(checklist|habitos|o que falta( fazer)?( hoje)?|tarefas de hoje)\b/, module: 'checklist', go: c => {
    const hs = c.call('list_habits').filter(h => h.due_today), p = hs.filter(h => !h.done_today), d = hs.filter(h => h.done_today);
    if (!hs.length) return { text: 'Nada programado no checklist para hoje.' };
    return { text: p.length ? `Faltam ${p.length} de ${hs.length}: ${list(p.map(h => h.label), 6)}.${d.length ? ` Já feitos: ${list(d.map(h => h.label), 4)}.` : ''}` : `Tudo feito hoje: ${list(d.map(h => h.label), 6)}. 🔥`, suggestions: p.slice(0, 2).map(h => `Fiz ${h.label}`) };
  } },

  { id: 'next_actions', re: /\b(proxim[oa]s? (passos?|acoes|acao)|o que (eu )?(devo|posso|preciso) fazer( agora)?|por onde comec[oa])\b/, module: 'goals', go: c => {
    const a = c.call('next_actions'); if (!a.length) return { text: 'Seus planos de ação não têm nada pendente. Que tal criar a próxima ação de uma meta?' };
    return { text: c.voice ? `As próximas ações são: ${list(a.map(x => x.title), 3)}.` : `Próximas ações dos seus planos:\n${bullets(a.map(x => `**${x.title}** · ${x.goal}${x.due_day ? ` · até ${x.due_day}` : ''}`))}` };
  } },
  { id: 'goal_detail', re: /\b(?:como (?:esta|ta|anda) (?:a )?(?:minha )?meta|meta (?:de |do |da )?|sobre a meta |detalhes da meta )(.{3,})$/, module: 'goals', go: (c, m) => {
    const q = m[1].replace(/\?$/, '').replace(/^\s*(de|do|da|dos|das)\s+/, '').trim(); const area = AREAS[norm(q)]; if (area) return goalsByArea(c, area, PRETTY[norm(q)] || q);
    const g = c.call('get_goal', { goal: q }); if (!g.found) return null;
    const bits = [`**${g.title}** (${g.area}) está em ${g.progress}%.`];
    if (g.why) bits.push(`Por quê: ${g.why}`);
    if (g.target_date) bits.push(`Prazo: ${g.target_date}.`);
    if (g.next_actions.length) bits.push(`Próximas ações: ${list(g.next_actions, 4)}.`);
    if (g.habits.length) bits.push(`Hábitos que sustentam: ${list(g.habits)}.`);
    if (g.notes.length && !c.voice) bits.push(`Notas ligadas: ${list(g.notes)}.`);
    return { text: bits.join(c.voice ? ' ' : '\n') };
  } },
  { id: 'goals', re: /\b(?:minhas metas|quais (?:sao )?(?:as )?(?:minhas )?metas|metas(?: ativas)?|objetivos)\b(?: (?:de|da|do|em) (?<area>\w+))?/, module: 'goals', go: (c, m) => {
    const a = m.groups.area, area = a && AREAS[a]; if (area) return goalsByArea(c, area, PRETTY[a] || a);
    const g = c.call('list_goals'); if (!g.length) return { text: 'Você ainda não tem metas ativas. Crie a primeira na tela Metas.' };
    if (c.voice) return { text: `Você tem ${g.length} metas ativas. Algumas: ${list(g.map(x => x.title), 4)}.` };
    const by = {}; g.forEach(x => (by[x.area] = by[x.area] || []).push(x));
    return { text: `Suas ${g.length} metas ativas:\n` + Object.entries(by).map(([a, xs]) => `\n**${a}**\n${bullets(xs.map(x => `${x.title} · ${x.progress}%${x.target_date ? ` · até ${x.target_date}` : ''}`))}`).join('\n'), suggestions: ['Próximas ações', `Como está a meta ${g[0].title.split(' ').slice(0, 3).join(' ')}`] };
  } },
  { id: 'identity', re: /\b(quem (eu )?sou|minha identidade|meu norte|meus valores|o que eu rejeito)\b/, module: 'goals', go: c => {
    const i = c.call('get_identity'); if (!i.who_i_am) return { text: 'Sua identidade ainda está em branco. Preencha na tela Metas.' };
    return { text: `Seu norte: "${i.who_i_am.replace(/[.\s]+$/, '')}".${i.i_sustain?.length ? ` Você sustenta ${list(i.i_sustain, c.voice ? 4 : 8)}.` : ''}${i.i_reject?.length ? ` E rejeita ${list(i.i_reject, 4)}.` : ''}` };
  } },

  { id: 'routine', re: /\b(minha rotina|rotina( de)?( hoje| amanha| (na |no )?\w+-?feira| sabado| domingo)?|o que (eu )?faco agora|qual (e )?o proximo bloco|agenda de amanha)\b/, module: 'routine', go: c => {
    const dayWord = (c.n.match(/\b(amanha|depois de amanha|segunda|terca|quarta|quinta|sexta|sabado|domingo)\b/) || [])[0];
    const r = c.call('get_routine', dayWord ? { day: dayWord } : {}), dw = dayWord && (PRETTY[dayWord] || dayWord);
    if (!r.blocks.length) return { text: `Nenhum bloco de rotina ${dayWord ? 'nesse dia' : 'hoje'}.` };
    return { text: c.voice ? `${dw ? cap(dw) : 'Hoje'} você tem ${list(r.blocks, 5)}.` : `Rotina de ${dw || 'hoje'} (${r.day}):\n${bullets(r.blocks)}` };
  } },
  { id: 'progress', re: /\b(meu nivel|qual (e )?meu nivel|quanto(s)? xp|meu xp|minha sequencia|sequencia|streak|escudos?)\b/, go: c => {
    const p = c.call('get_progress');
    return { text: `Nível ${p.level} (${p.tier}), ${p.xp_total} XP no total, faltam ${p.xp_to_next} para o próximo. Sequência de ${p.streak} dia${p.streak === 1 ? '' : 's'} (recorde ${p.best_streak}) e ${p.shields} escudo${p.shields === 1 ? '' : 's'}.` };
  } },
  { id: 'finance', re: /\b(quanto (eu )?gastei|gastos|financas|meu saldo|saldo|dinheiro do mes|entradas|despesas)\b/, module: 'finance', go: c => {
    const f = c.call('finance_summary'); if (!f.entries) return { text: `Nenhum lançamento em ${f.month} ainda.` };
    return { text: `Em ${f.month}: entraram ${f.income}, saíram ${f.expenses}, saldo de ${f.balance}.${f.top_categories.length ? ` Maiores gastos: ${list(f.top_categories, 3)}.` : ''}` };
  } },
  { id: 'vices', re: /\b(vicios?|dias limpo|quantos dias (estou |to )?(limpo|sem))\b/, module: 'vices', go: c => {
    const v = c.call('vices_status'); if (!v.length) return { text: 'Você não está rastreando nenhum vício.' };
    return { text: list(v.map(x => `${x.name}: ${x.days_clean} dia${x.days_clean === 1 ? '' : 's'} limpo (recorde ${x.best})`)) + '.' };
  } },
  { id: 'workouts', re: /\b(treinos?|ultimo treino|academia)\b/, module: 'workouts', go: c => {
    const w = c.call('recent_workouts'); if (!w.length) return { text: 'Nenhum treino registrado ainda.' };
    return { text: `Últimos treinos: ${list(w.map(x => `${x.name} em ${x.day} (${x.duration_minutes} min)`), 3)}.` };
  } },

  { id: 'note_create', re: /^(?:anota(?:r)?|anote|salva(?:r)?|guarda(?:r)?|registra(?:r)?|nova nota|cria(?:r)? (?:uma )?nota|ideia)(?: (?:uma |a |essa |esta )?(?:ideia|nota|isso|pensamento))?\s*(?:sobre |de |que |:|,|-)?\s*(.+)$/, module: 'notes', go: (c, m) => {
    const body = c.original.replace(/^\s*\S+(\s+(uma|a|essa|esta)?\s*(ideia|nota|isso|pensamento))?\s*(sobre |de |que |:|,|-)?\s*/i, '').trim() || m[1];
    const title = body.split(/[.!?\n]/)[0].split(' ').slice(0, 8).join(' ');
    const r = c.call('create_note', { title: cap(title), body: cap(body) });
    return { text: `Anotei na pasta ${r.folder}: "${r.title}".`, created: [{ type: 'note', id: r.id }] };
  } },
  { id: 'diary', re: /^(?:diario|escreve(?:r)? no (?:meu )?diario|no diario|querido diario)\s*[:,-]?\s*(.+)$/, module: 'diary', go: (c, m) => {
    const text = c.original.replace(/^.*?diario\s*[:,-]?\s*/i, '') || m[1]; c.call('append_diary', { text: cap(text) });
    return { text: 'Guardei no diário de hoje.' };
  } },
  { id: 'note_read', re: /\b(?:le|leia|abre|abrir|mostra|mostre) (?:a )?nota (?:de |do |da |sobre )?(.+)$/, module: 'notes', go: (c, m) => {
    const r = c.call('read_note', { title: m[1] }); if (!r.found) return null;
    return { text: c.voice ? `A nota ${r.title} começa assim: ${r.body.replace(/[#*>_`\[\]]/g, '').slice(0, 400)}` : `**${r.title}**\n\n${r.body.slice(0, 2500)}${r.body.length > 2500 ? '\n\n…' : ''}`, links: [{ type: 'note', id: r.id, title: r.title }] };
  } },
  { id: 'note_search', re: /\b(?:notas? (?:sobre|de|com)|o que (?:eu )?(?:escrevi|anotei|tenho) sobre|procura(?:r)?|busca(?:r)?|pesquisa(?:r)?)\s+(.+?)(?: nas notas)?\??$/, module: 'notes', go: (c, m) => searchReply(c, m[1]) },
];

function goalsByArea(c, area, label) {
  const g = c.call('list_goals', { area }); if (!g.length) return { text: `Nenhuma meta ativa de ${label}.` };
  return { text: c.voice ? `Metas de ${label}: ${list(g.map(x => `${x.title}, ${x.progress} por cento`), 4)}.` : `Metas de ${label}:\n${bullets(g.map(x => `${x.title} · ${x.progress}%${x.target_date ? ` · até ${x.target_date}` : ''}`))}` };
}
function searchReply(c, q) {
  q = q.replace(/\?$/, '').trim();
  const r = c.call('search_everything', { query: q });
  if (!r.length) return { text: `Não achei nada sobre "${q}" nas suas metas, notas, hábitos ou lembretes.` };
  if (c.voice) return { text: `Sobre ${q}, achei: ${list(r.map(x => `${x.type} ${x.title}`), 4)}.` };
  return { text: `Sobre "${q}", achei:\n${bullets(r.map(x => `${x.type}: **${x.title}**${x.snippet ? `\n  > ${x.snippet}` : ''}`))}` };
}
function helpText(c) {
  const on = id => E.moduleOn(c.u, id), ex = [];
  ex.push('"Como está meu dia?"'); ex.push('"O que falta no checklist?"'); ex.push('"Fiz o treino"');
  if (on('assistant')) ex.push('"Me lembra de pagar a fatura amanhã às 9h"', '"Meus lembretes"');
  ex.push('"Minhas metas de carreira"', '"Como está a meta da casa?"', '"Próximas ações"', '"Minha rotina de amanhã"');
  if (on('notes')) ex.push('"O que eu escrevi sobre entrevistas?"', '"Anota uma ideia: …"');
  if (on('diary')) ex.push('"Diário: hoje foi um dia bom"');
  if (on('finance')) ex.push('"Quanto gastei este mês?"');
  if (on('vices')) ex.push('"Quantos dias estou limpo?"');
  return { text: c.voice ? `Pode me pedir coisas como: ${list(ex.slice(0, 5).map(x => x.replace(/"/g, '')))}.` : `Eu consulto seus dados no banco e faço algumas coisas por você. Experimente:\n${bullets(ex)}\n\nPor enquanto eu entendo frases comuns; quando uma IA for plugada, a conversa fica livre usando estas mesmas ferramentas.` };
}

/**
 * respond({ u, ctx, text, voice, history }) → { text, tools: [{name, args, result}], suggestions, created, links }
 */
function respond(args) {
  const out = think(args), atts = args.attachments || [];
  if (!atts.length) return out;
  // sem IA ainda não dá para ler arquivos: o anexo fica guardado na conversa para a IA multimodal
  const names = list(atts.map(a => a.name), 4);
  let note = `Recebi ${atts.length === 1 ? 'o anexo' : `${atts.length} anexos`} (${names}) e ${atts.length === 1 ? 'ele ficou guardado' : 'eles ficaram guardados'} nesta conversa. Ler o conteúdo de arquivos e imagens vai funcionar quando a IA for plugada.`;
  const noteEn = `I got ${atts.length === 1 ? 'the attachment' : `${atts.length} attachments`} (${atts.map(a => a.name).slice(0, 4).join(', ')}) and saved ${atts.length === 1 ? 'it' : 'them'} in this conversation. Reading files and images will work once an AI is connected.`;
  if (isEn()) note = noteEn;
  if (!String(args.text || '').trim()) return { intent: 'attachments', text: note, suggestions: [], created: [], links: [], tools: [] };
  return { ...out, text: `${out.text}\n\n${note}` };
}
// muletas no começo da fala ("espera, me lembra de...", "então, como está meu dia?") não mudam o pedido
const FILLER = /^(?:(?:espera|pera[ií]?|ah+|hum+|hmm+|ent[aã]o|olha|ok|okay|ei|tipo|ali[aá]s|por favor)[\s,.!?-]+)+/i;
function think({ u, ctx, text, voice, source }) {
  const said = String(text || '').trim(), original = said.replace(FILLER, '') || said, n = norm(original).replace(/[!?.]+$/g, '').trim(), used = [];
  const c = { u, ctx, voice, original, n, call: (name, args = {}) => { const result = tools.run({ u, ctx, source }, name, args); used.push({ name, args, result }); return result; } };
  if (isEn()) return thinkEn({ ...c, n: n.replace(/[’']/g, "'"), used });
  if (!n) return { text: 'Pode falar.', tools: [] };
  let off = null;
  for (const it of INTENTS) {
    const m = it.re.exec(n); if (!m) continue;
    if (it.module && !E.moduleOn(u, it.module)) { off = off || it.module; continue; }
    const out = it.go(c, m); if (out) return { suggestions: [], created: [], links: [], ...out, intent: it.id, tools: used };
  }
  if (off) { const mod = E.MODULES.find(x => x.id === off); return { intent: 'module_off', text: `O módulo ${mod.name} está desligado, então não consigo fazer isso agora. Dá para ligar em Perfil → Módulos.`, suggestions: ['Ajuda'], created: [], links: [], tools: used }; }
  // não entendeu: tenta achar o assunto nos dados
  const r = searchReply(c, original);
  const found = !/^Não achei/.test(r.text);
  return { intent: 'fallback', text: found ? `Não entendi direito o pedido, mas achei isto nos seus dados.\n\n${r.text}` : `Ainda não sei responder isso. ${voice ? 'Diga "ajuda" para ouvir exemplos.' : 'Diga "ajuda" para ver o que já sei fazer.'}`, suggestions: ['Ajuda', 'Como está meu dia?'], created: [], links: [], tools: used };
}

module.exports = { respond, name: 'local' };
