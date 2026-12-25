// Personas do assistente: um prompt próprio e notas da pessoa como base de conhecimento. Não veem os dados do app.
// As notas ligadas (uma a uma, por pasta ou por tag) vão inteiras no prompt quando cabem em NOTES_SHARE do limite; se não,
// vai só a lista de títulos e a IA lê com consultar_notas (ai/persona-role.ts). Notas com a tag "privada" nunca entram.
import type { PersonaBrief, PersonaDto, PersonaKnowledge, PersonaPreview, PersonaSource, PersonaTemplate, SourceKind } from '../../../../shared/api.types.ts';
import { textTokens, TOKEN_LIMIT } from '../../ai/context.ts';
import { all, exists, fromJson, insert, one, owned, remove, rowOf, rowsOf, run, update } from '../../db/db.ts';
import type { NoteRow, PersonaRow, PersonaSourceRow } from '../../db/tables.ts';
import type { User } from '../../game/user.ts';
import { iso } from '../../lib/dates.ts';
import { badRequest } from '../../lib/errors.ts';
import { isObject, plain, sum, uid } from '../../lib/util.ts';
import { TEMPLATES, type Template } from './persona-templates.ts';

const NOTES_SHARE = 0.4; // parte do limite de contexto que as notas podem ocupar inteiras
const MAX_SOURCES = 300, MAX_NAME = 60, MAX_ICON = 16, MAX_PROMPT = 20000;
const KINDS: SourceKind[] = ['note', 'folder', 'tag'];
type Source = Pick<PersonaSource, 'kind' | 'value'>;

/* ---------- base de conhecimento ---------- */
export interface Knowledge { notes: NoteRow[]; tokens: number; budget: number; mode: 'inline' | 'search'; private_skipped: number }

export const noteAsText = ({ title, folder, body }: NoteRow): string => `## ${title}${folder ? ` (pasta ${folder})` : ''}\n${body.trim()}`;
const noteTokens = (note: NoteRow): number => textTokens(noteAsText(note)) + 2;
const tagsOf = (note: NoteRow): string[] => fromJson(note.tags, []);
const isPrivate = (note: NoteRow): boolean => tagsOf(note).includes('privada');
const readableNotes = (user: User): NoteRow[] => rowsOf('notes', user, 'AND hidden=0 ORDER BY folder, title');

/** As notas que entram com estas fontes. Pasta inclui as subpastas. */
function knowledgeFrom(user: User, sources: Source[]): Knowledge {
  const matches = (note: NoteRow) => sources.some(({ kind, value }) =>
    kind === 'note' ? note.id === value : kind === 'folder' ? note.folder === value || note.folder.startsWith(value + '/') : tagsOf(note).includes(value));
  const linked = readableNotes(user).filter(matches), notes = linked.filter(note => !isPrivate(note));
  const tokens = sum(notes.map(noteTokens)), budget = Math.floor(TOKEN_LIMIT * NOTES_SHARE);
  return { notes, tokens, budget, mode: tokens <= budget ? 'inline' : 'search', private_skipped: linked.length - notes.length };
}
const knowledgeDto = ({ notes, tokens, budget, mode, private_skipped }: Knowledge): PersonaKnowledge => ({ notes: notes.length, tokens, budget, mode, private_skipped });

export function preview(user: User, sources: unknown): PersonaPreview {
  const { notes, tokens, budget, mode, private_skipped } = knowledgeFrom(user, checkSources(user, sources ?? []));
  return { notes: notes.map(({ id, title, folder }) => ({ id, title, folder })), tokens, budget, mode, private_skipped };
}

/* ---------- modelos ---------- */
/** As notas que têm, no título, na pasta ou nas tags, uma palavra do tema do modelo. */
function suggestedSources(user: User, { suggest }: Template): PersonaSource[] {
  const about = (note: NoteRow) => plain(`${note.title} ${note.folder} ${tagsOf(note).join(' ')}`).split(/[^a-z0-9]+/);
  return suggest.length ? readableNotes(user).filter(note => !isPrivate(note) && about(note).some(word => suggest.includes(word)))
    .map(({ id, title, folder }) => ({ kind: 'note', value: id, label: title, folder })) : [];
}
export const templates = (user: User): PersonaTemplate[] => TEMPLATES.map(({ suggest, ...template }) => ({ ...template, suggested_sources: suggestedSources(user, { suggest, ...template }) }));

/* ---------- persona guardada ---------- */
const sourcesOf = (personaId: string): Source[] => all<PersonaSourceRow>('SELECT * FROM persona_sources WHERE persona_id=? ORDER BY kind, value', personaId).map(({ kind, value }) => ({ kind, value }));

/** A persona pronta para conversar. */
export interface LoadedPersona extends PersonaRow { knowledge: Knowledge }
export function loadPersona(user: User, id: string): LoadedPersona | null {
  const row = rowOf('personas', user, 'AND id=?', id);
  return row ? { ...row, knowledge: knowledgeFrom(user, sourcesOf(id)) } : null;
}
/** Quem conversa. A persona pode ter sido apagada: a conversa fica, só para leitura. */
export function personaBrief(id: string): PersonaBrief {
  const row = one<PersonaRow>('SELECT * FROM personas WHERE id=?', id);
  return row ? { id, name: row.name, icon: row.icon } : { id, name: 'Persona apagada', icon: '', deleted: true };
}

/** A fonte com um nome legível: a nota pode ter sido apagada ou ido para o cofre. */
function withLabel(user: User, source: Source): PersonaSource {
  if (source.kind !== 'note') return { ...source, label: source.value };
  const note = rowOf('notes', user, 'AND id=? AND hidden=0', source.value);
  return { ...source, label: note?.title ?? '(nota apagada ou no cofre)', folder: note?.folder ?? null, missing: !note };
}
function personaDto(user: User, row: PersonaRow, full: boolean): PersonaDto {
  const sources = sourcesOf(row.id), knowledge = knowledgeFrom(user, sources);
  return {
    id: row.id, name: row.name, icon: row.icon, template: row.template, ...(full ? { prompt: row.prompt } : { prompt_preview: row.prompt.slice(0, 160) }),
    sources: sources.map(source => withLabel(user, source)),
    knowledge: { ...knowledgeDto(knowledge), ...(full ? { list: knowledge.notes.map(note => ({ id: note.id, title: note.title, folder: note.folder, tokens: noteTokens(note) })) } : {}) },
    created_at: iso(row.created_at), updated_at: iso(row.updated_at),
  };
}
export const personas = (user: User): PersonaDto[] => rowsOf('personas', user, 'ORDER BY created_at').map(row => personaDto(user, row, false));
export const persona = (user: User, id: string): PersonaDto => personaDto(user, owned('personas', id, user), true);

export interface PersonaFields { name?: string; icon?: string; prompt?: string; sources?: unknown[]; template?: string }
/** Com um modelo, o que faltar vem dele, e sem fontes entram as notas sugeridas. */
export function create(user: User, input: PersonaFields): PersonaDto {
  const template = TEMPLATES.find(({ key }) => key === input.template);
  if (input.template && !template) throw badRequest(`template must be one of: ${TEMPLATES.map(({ key }) => key).join(', ')}`);
  const name = input.name ?? template?.name;
  if (!name) throw badRequest('Field "name" is required');
  const sources = checkSources(user, input.sources ?? (template ? suggestedSources(user, template) : [])), id = uid(), now = Date.now();
  insert('personas', { ...limited({ name, icon: input.icon ?? template?.icon, prompt: input.prompt ?? template?.prompt ?? '' }), id, user_id: user.id, template: template?.key, created_at: now, updated_at: now });
  setSources(user, id, sources);
  return persona(user, id);
}
export function edit(user: User, id: string, { sources, name, icon, prompt }: PersonaFields): PersonaDto {
  owned('personas', id, user);
  if (name === '') throw badRequest('name cannot be empty');
  const checked = sources && checkSources(user, sources);
  update('personas', id, { ...limited({ name, icon, prompt }), updated_at: Date.now() });
  if (checked) setSources(user, id, checked);
  return persona(user, id);
}
const limited = ({ name, icon, prompt }: PersonaFields) => ({ name: name?.slice(0, MAX_NAME), icon: icon?.slice(0, MAX_ICON), prompt: prompt?.slice(0, MAX_PROMPT) });
export function destroy(user: User, id: string) {
  remove('personas', owned('personas', id, user).id);
  return { deleted: id };
}

/** Confere cada fonte e tira as repetidas. A nota precisa ser da pessoa. */
function checkSources(user: User, list: unknown): Source[] {
  if (!Array.isArray(list)) throw badRequest('sources must be an array of { kind, value }');
  if (list.length > MAX_SOURCES) throw badRequest(`At most ${MAX_SOURCES} sources`);
  const unique = new Map<string, Source>();
  for (const item of list) {
    const kind = KINDS.find(option => isObject(item) && item.kind === option), value = isObject(item) && typeof item.value === 'string' ? item.value.trim() : '';
    if (!kind) throw badRequest(`source kind must be one of: ${KINDS.join(', ')}`);
    if (!value) throw badRequest('source value is required');
    if (kind === 'note' && !exists('SELECT 1 FROM notes WHERE id=? AND user_id=? AND hidden=0', value, user.id)) throw badRequest(`note ${value} not found`);
    unique.set(`${kind}:${value}`, { kind, value });
  }
  return [...unique.values()];
}
function setSources(user: User, personaId: string, sources: Source[]): void {
  run('DELETE FROM persona_sources WHERE persona_id=?', personaId);
  for (const { kind, value } of sources) insert('persona_sources', { persona_id: personaId, user_id: user.id, kind, value });
}
