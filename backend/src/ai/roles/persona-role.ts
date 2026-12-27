// Uma persona: as instruções e as notas que a pessoa ligou a ela. Não vê os dados do app nem tem as ferramentas dele:
// só consultar_notas, e só quando as notas não cabem inteiras nas instruções.
import type { User } from '../../game/user.ts';
import type { NoteRow } from '../../db/tables.ts';
import { isEn } from '../../lib/lang.ts';
import { plain } from '../../lib/util.ts';
import { noteAsText, type LoadedPersona } from '../../modules/personas/personas.service.ts';
import type { ToolDefinition } from '../app-tools.ts';
import { careRules } from '../care.ts';
import { nowLine } from '../context.ts';
import { matches } from '../match.ts';
import { UNDERSTAND_RULES, VOICE_RULE, type Role } from './role.ts';

const MAX_PROMPT = 12000;
const READ_MAX = 16000; // caracteres lidos por chamada (~5 mil tokens)

export const personaRole = (user: User, persona: LoadedPersona, question: string, voice: boolean): Role => ({
  name: persona.name, intent: 'persona', maxResult: READ_MAX + 2000, summaryPrompt: SUMMARY_PROMPT,
  instructions: summary => instructions(user, persona, voice, summary),
  tools: mustSearch(persona) ? [READ_NOTES] : [],
  run: async (name, args) => name === READ_NOTES.name ? readNotes(persona.knowledge.notes, String(args.busca ?? '').trim()) : { error: `ferramenta desconhecida: ${name}` },
  recheck: (answer, used) => !used.length && mustSearch(persona) && soundsMadeUp(persona, question, answer) ? { why: `persona ${persona.name} respondeu sem ler as notas`, request: UNREAD, keepDraft: false } : null,
});
const mustSearch = ({ knowledge }: LoadedPersona): boolean => knowledge.mode === 'search' && knowledge.notes.length > 0;

/* ---------- instruções ---------- */
const noteLine = ({ title, folder }: NoteRow): string => `- ${title}${folder ? ` (pasta ${folder})` : ''}`;
function instructions(user: User, { name, prompt, knowledge: { notes, mode } }: LoadedPersona, voice: boolean, summary: string): string {
  const hasNotes = notes.length > 0;
  return [
    prompt.trim().slice(0, MAX_PROMPT) || `Você é ${name}.`,
    '',
    '# Como esta conversa funciona',
    `- Você é "${name}", uma persona dentro do app Sigo. Você não vê os dados do app (metas, hábitos, rotina, finanças…) nem cria nada nele. Se a pessoa pedir algo do app (lembrete, hábito, meta), diga que é com o Sigo: uma conversa nova com a persona Sigo, no Assistente.`,
    isEn() ? '- Reply in American English (the person uses the app in English), unless they write in another language or ask for one.' : '- Responda em português do Brasil, a não ser que a pessoa escreva em outra língua ou peça outra.',
    hasNotes ? '- A base de conhecimento são notas da própria pessoa. Use-as como fonte principal sobre ela (o que pensa, faz, já decidiu). Quando usar uma nota, cite o título. Se a resposta não estiver nas notas, diga isso e responda com conhecimento geral, deixando claro que é geral. Nunca invente o que está numa nota.' : '- Não há notas ligadas a esta persona: responda com o seu conhecimento.',
    '- Se vier foto, PDF ou documento, leia e responda sobre ele.',
    ...UNDERSTAND_RULES,
    voice ? VOICE_RULE : '- Pode usar Markdown (negrito, listas, tabelas, blocos de código).',
    '', careRules(user),
    ...(hasNotes ? ['', '# Base de conhecimento: notas da pessoa', ...(mode === 'inline' ? notes.map(noteAsText) : ['As notas são muitas para virem inteiras: aqui só estão os títulos, e você NÃO sabe o que está escrito nelas. Antes de responder qualquer coisa sobre a pessoa ou sobre o que as notas dizem, chame consultar_notas (por título ou assunto) e responda só com o que voltou. Nunca diga o que uma nota diz sem ter lido. As notas que existem:', ...notes.map(noteLine)])] : []),
    '',
    ...(summary ? ['# Resumo da conversa até aqui', 'As mensagens antigas viraram este resumo.', summary, ''] : []),
    nowLine(user),
  ].join('\n');
}
const SUMMARY_PROMPT = 'Você resume conversas entre uma pessoa e um assistente especialista (professor, personal trainer, mentor técnico…). O resumo substitui as mensagens antigas para o assistente continuar a conversa. Guarde: o que a pessoa contou de si (nível, objetivos, preferências, limitações), o que foi ensinado ou decidido, o ponto em que a conversa está (último tópico, pergunta ou desafio pendente) e o que ficou combinado. Não copie o conteúdo das notas da pessoa: elas continuam disponíveis. Não invente nada. Português do Brasil, tópicos curtos, no máximo 250 palavras.';

/* ---------- ler as notas ---------- */
const READ_NOTES: ToolDefinition = {
  name: 'consultar_notas', description: 'Lê as notas da base de conhecimento desta persona. busca = título exato de uma nota (lê a nota inteira) ou um assunto (devolve as 3 notas que mais combinam).',
  input_schema: { type: 'object', properties: { busca: { type: 'string', description: 'título ou assunto' } }, required: ['busca'] },
};
function readNotes(notes: NoteRow[], search: string) {
  if (!search) return { error: 'mande busca' };
  const exact = notes.find(note => plain(note.title) === plain(search));
  const found = exact ? [exact] : matches(search, notes, note => `${note.title} ${note.title} ${note.folder} ${note.body}`).slice(0, 3);
  if (!found.length) return { found: false, titulos: notes.map(note => note.title) };
  const room = Math.floor(READ_MAX / found.length);
  return { found: true, notas: found.map(({ title, folder, body }) => ({ titulo: title, pasta: folder, texto: body.length > room ? body.slice(0, room) + '… (cortado)' : body })) };
}

/** Não leu as notas, mas falou delas ou da pessoa: pode ter inventado. */
function soundsMadeUp({ knowledge: { notes } }: LoadedPersona, question: string, answer: string): boolean {
  const said = plain(answer);
  return /\bnotas?\b/.test(said) || notes.some(note => note.title.length > 3 && said.includes(plain(note.title))) || ABOUT_PERSON.test(question);
}
const ABOUT_PERSON = /\b(notas?|anotei|escrevi|meus?|minhas?|eu)\b/i;
// O rascunho descartado não volta para o modelo: com ele, ele pede desculpas e repete o que inventou.
const UNREAD = '[sistema] Antes de responder, leia as notas com consultar_notas: o conteúdo delas não está nas instruções, só os títulos. Responda só com o que voltar da ferramenta. Se a pergunta não tem nada a ver com as notas, responda normalmente.';
