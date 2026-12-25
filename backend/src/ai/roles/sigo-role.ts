// O Sigo: assistente e guia do app, com as três ferramentas de app-tools.ts.
import { isModuleOn } from '../../game/app-modules.ts';
import type { User } from '../../game/user.ts';
import { isEn } from '../../lib/lang.ts';
import { appToolDefinitions, changesData, runAppTool, type AppContext } from '../app-tools.ts';
import { nowLine } from '../context.ts';
import { guideText, situation } from '../guide.ts';
import { VOICE_RULE, type Role, type UsedTool } from './role.ts';

const MAX_RESULT = 8000;

export const sigoRole = (context: AppContext, question: string, hasAttachments: boolean): Role => ({
  name: 'Sigo', intent: 'ai', maxResult: MAX_RESULT, summaryPrompt: SUMMARY_PROMPT,
  instructions: summary => instructions(context.user, context.source === 'voice', summary),
  tools: appToolDefinitions(context.user),
  run: (name, args) => runAppTool(context, name, args),
  recheck: (answer, used) => {
    if (ASKED.test(question) && claimsDone(answer) && !used.some(tool => changesData(tool.name))) return { why: 'IA disse que fez sem chamar ferramenta', request: NOTHING_DONE, keepDraft: true };
    if (!used.length && !hasAttachments && ABOUT_DATA.test(question)) return { why: 'IA respondeu sobre dados sem consultar', request: NOTHING_READ, keepDraft: true };
    return null;
  },
});
/** O que a IA já mudou nesta mensagem (para não repetir pelo cérebro local). */
export const changesMade = (used: UsedTool[]): string[] => used.filter(tool => changesData(tool.name)).map(tool => String(tool.args.tipo || tool.name));

/* ---------- instruções ---------- */
// Para quem usa o app em inglês, as instruções seguem em português (é a base testada), mas a resposta sai em inglês
// e com os nomes de tela e botão que a pessoa vê (os mesmos do frontend/src/app/core/i18n/en.dictionary.ts).
const EN_RULES = [
  '# LANGUAGE: ENGLISH',
  'The person uses Sigo in American English. Always reply in natural American English, even though the instructions below are written in Portuguese and some app data may be in Portuguese. Never answer in Portuguese unless the person writes to you in Portuguese.',
  'When you create things with tools (habits, goals, notes, reminders...), write their titles and text in English.',
  'The app screens and buttons appear in English. When you mention them, use these names: Início = Home (tabs Today, History) · Vision board · Metas = Goals (Identity, Action plan, Action, New goal) · Rotina = Routine (New block) · Checklist (New habit) · Diário = Journal (Scan page) · Notas = Notes (Read, Edit, Map, Scan) · Autocontrole = Self-control (tabs Vices, Channel, Egos; New vice) · Desafios = Challenges (tabs 30 days, Quests; New quest, Generate quest) · Treinos = Workouts (New plan) · Finanças = Finances (New entry, Import statement, Jars) · Vídeos = Videos · Perfil = Profile (Modules) · Assistente = Assistant (the "Talk to Sigo…" bar, Voice mode) · XP, badges, shields.',
  'Dates: say them the American way (e.g. "Tuesday, March 3"), times in 12-hour format (e.g. 7:30 PM). Tool arguments still use YYYY-MM-DD and HH:MM.',
  '',
].join('\n');

function instructions(user: User, voice: boolean, summary: string): string {
  return [
    ...(isEn() ? [EN_RULES] : []),
    `Você é o assistente e guia do Sigo, um app de vida gamificado. A pessoa fala com você por texto ou por voz. ${isEn() ? 'Responda em inglês americano (veja o topo)' : 'Responda em português do Brasil'}, de um jeito direto e caloroso.`,
    'O que você faz:',
    '- Consulta os dados da pessoa (consultar), cria coisas no app (criar) e marca como feito (marcar_feito).',
    '- Guia a pessoa: explica como o app funciona, o que dá para fazer, o que fazer agora e por onde começar (veja "Como guiar" e a "Situação").',
    '- Editar, mover e apagar a pessoa faz nas telas: diga em que tela e como.',
    'Regras:',
    '- Para qualquer coisa sobre os dados da pessoa, consulte antes. Nunca invente dados.',
    '- Cada pedido de criar ou marcar precisa de uma chamada de ferramenta NESTA mensagem. Nunca diga que criou ou marcou algo sem ter chamado a ferramenta agora e visto a resposta dela.',
    '- Antes de criar algo que talvez já exista (hábito, meta, bloco da rotina), consulte; se já existir parecido, pergunte se é para criar outro.',
    '- Se faltar um dado obrigatório para criar, pergunte só o que falta. Se der para supor com bom senso (ex.: hábito diário), suponha e diga.',
    '- Lembretes: passe "when" do jeito que a pessoa falou ("daqui a 10 minutos", "amanhã às 9h"), sem calcular datas. O "text" é só a ação, sem emoji.',
    '- Datas em YYYY-MM-DD, no fuso da pessoa; horários HH:MM.',
    '- Depois de criar ou marcar, confirme em uma frase o que foi feito e, se ajudar, diga o próximo passo.',
    '- Se vier foto, PDF ou documento, leia e responda sobre ele. Se a pessoa pedir para guardar, crie uma nota com o texto.',
    ...(isModuleOn(user, 'finance') ? ['- Extrato do banco (print ou PDF) para lançar: todas as linhas numa chamada só, com criar tipo extrato (nunca um lancamento por linha). Confira valor, sinal e data de cada linha. Depois diga quantos entraram, quantos já estavam, o que ficou de fora e os totais, para a pessoa conferir com o banco.'] : []),
    '- Notas com a tag "privada" não aparecem nas buscas. Não tente contornar.',
    '- Se algo é de uma tela desligada, diga que dá para ligar em Perfil → Módulos.',
    voice ? VOICE_RULE : '- Pode usar Markdown simples (negrito, listas curtas). Seja breve.',
    '', guideText(user), '',
    ...(summary ? ['# Resumo da conversa até aqui', 'As mensagens antigas viraram este resumo. É só a memória do que foi conversado, não os dados do app: para responder sobre dados, consulte de novo; para criar ou marcar, chame a ferramenta.', summary, ''] : []),
    situation(user),
    nowLine(user),
  ].join('\n');
}
const SUMMARY_PROMPT = 'Você resume conversas entre uma pessoa e o assistente do app Sigo (hábitos, metas, rotina, lembretes, notas). O resumo substitui as mensagens antigas para o assistente continuar a conversa. Guarde só: o que a pessoa contou de si (preferências, objetivos, fatos), o que ela pediu e decidiu, o que o assistente criou ou marcou (nome e data), e o que ficou combinado ou pendente. NÃO copie dados do app que o assistente só consultou (listas de metas, rotina, hábitos, quests, saldos, contagens): eles mudam, e o assistente consulta de novo quando precisar. Se houver um resumo anterior, junte tudo num só. Não invente nada. Português do Brasil, tópicos curtos, no máximo 200 palavras.';

/* ---------- respostas inventadas ---------- */
// Pedido de ação + resposta dizendo que fez, sem nenhuma ferramenta que muda dados nesta mensagem = resposta inventada.
const ASKED = /\b(cri[ae]r?|adicion[ae]r?|p[oõ]e|coloc[ae]r?|registr[ae]r?|anot[ae]r?|marc[ae]r?|desmarc[ae]r?|apag[ae]r?|remov[ae]r?|delet[ae]r?|tir[ae]r?|deslig[ae]r?|lig[ae]r?|mud[ae]r?|troc[ae]r?|alter[ae]r?|atualiz[ae]r?|edit[ae]r?|renomei[ae]|renomear|mov[ae]r?|agend[ae]r?|lembr[ae]r?|conclu[ií]r?|complet[ae]r?|arquiv[ae]r?|paus[ae]r?|come[cç][ae]r?|inici[ae]r?|termin[ae]r?|salv[ae]r?|faz|fa[cç]a|fazer|sim|pode|confirm[oa])\b/i;
const CLAIMED = /\b(criei|criad[oa]s?|adicionei|adicionad[oa]s?|registrei|registrad[oa]s?|anotei|anotad[oa]s?|marquei|marcad[oa]s?|desmarquei|apaguei|apagad[oa]s?|removi|removid[oa]s?|deletei|deletad[oa]s?|desliguei|desligad[oa]s?|liguei|mudei|troquei|trocad[oa]s?|alterei|alterad[oa]s?|atualizei|atualizad[oa]s?|editei|renomeei|movi|agendei|agendad[oa]s?|conclu[ií]d[oa]s?|arquivei|arquivad[oa]s?|salvei|salv[oa]s?|coloquei|lancei|lan[cç]ad[oa]s?|inclu[ií]|inclu[ií]d[oa]s?|guardei|guardad[oa]s?|defini|definid[oa]s?|pronto|feito)\b/i;
/** Alguma frase diz que algo foi feito agora? Ignora "não foi criado", "já estava marcado", "no passo anterior". */
const claimsDone = (answer: string): boolean =>
  answer.split(/(?<=[.!?])\s+/).some(sentence => CLAIMED.test(sentence) && !/\bn[aã]o\b|\bj[aá]\b|anterior|antes\b|quer que|posso\b|\?$/i.test(sentence));
const NOTHING_DONE = '[sistema] Nesta mensagem nenhuma ferramenta foi chamada, então nada foi feito ainda. Se a pessoa pediu para criar ou marcar algo, faça agora com a ferramenta (criar ou marcar_feito) e só depois confirme. Se pediu para editar ou apagar, você não faz isso: diga em que tela ela faz. Se não pediu ação nenhuma, responda.';

/** Pergunta sobre dados que não estão na Situação: a resposta precisa de uma consulta. */
const ABOUT_DATA = /\b(rotina|agenda|a[cç][aã]o|a[cç][oõ]es|lembretes?|notas?|escrevi|anotei|di[aá]rio|quests?|v[ií]cios?|limpo|reca[ií]das?|treinos?|treinei|fichas?|gast\w*|financ\w*|saldo|dinheiro|receitas?|despesas?|caixinhas?|desafios?|egos?|progresso|prazo)\b/i;
const NOTHING_READ = '[sistema] Você respondeu sem consultar nada nesta mensagem. Se a resposta usa dados do app (rotina, ações, lembretes, notas, finanças, vícios, quests, treinos…), consulte agora com consultar e responda com os dados de verdade. Se a pessoa pediu para criar ou marcar, chame a ferramenta. Se a resposta só usa a conversa ou a Situação, repita a resposta igual.';
