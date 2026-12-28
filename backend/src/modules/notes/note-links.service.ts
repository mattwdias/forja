// As ligações de uma nota: com itens do app (metas, hábitos, quests…) e com outras notas, por [[Título]].
import type { NoteGraph, NoteLink, NoteLinkType } from '../../../../shared/api.types.ts';
import { all, fromJson, insert, rowOf, rowsOf, run } from '../../db/db.ts';
import type { Json, LinkType, NoteRow, Tables } from '../../db/tables.ts';
import type { User } from '../../game/user.ts';
import { badRequest } from '../../lib/errors.ts';
import { isObject, keysOf } from '../../lib/util.ts';
import { isVaultOpen } from './vault.service.ts';

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
type TableOf = { goal: 'goals'; goal_action: 'goal_actions'; habit: 'habits'; routine_block: 'routine_blocks'; quest: 'quests'; vice: 'vices'; note: 'notes'; vision_item: 'vision_items'; course: 'course_links' };
interface Target<T extends LinkType> { table: TableOf[T]; screen: string; label: (row: Tables[TableOf[T]]) => string; /** o que aparece na lista de sugestões */ offered?: string }

const weekdayNames = (weekdays: Json<number[]>): string => fromJson(weekdays, []).map(day => WEEKDAYS[day]).join(', ');
/** Para onde uma nota pode apontar. */
const TARGETS: { [T in LinkType]: Target<T> } = {
  goal: { table: 'goals', screen: 'goals', label: row => row.title, offered: "AND status!='dropped'" },
  goal_action: { table: 'goal_actions', screen: 'goals', label: row => row.title },
  habit: { table: 'habits', screen: 'checklist', label: row => row.label, offered: 'AND archived=0' },
  routine_block: { table: 'routine_blocks', screen: 'routine', label: row => `${row.name} · ${weekdayNames(row.weekdays)} ${row.start}` },
  quest: { table: 'quests', screen: 'quests', label: row => row.title, offered: "AND status='active'" },
  vice: { table: 'vices', screen: 'vices', label: row => row.name },
  note: { table: 'notes', screen: 'notes', label: row => row.title, offered: 'AND hidden=0' },
  vision_item: { table: 'vision_items', screen: 'vision-board', label: row => row.title || row.text.slice(0, 60) },
  course: { table: 'course_links', screen: 'videos', label: row => row.title },
};
export const LINK_TYPES = keysOf(TARGETS);
const isLinkType = (type: unknown): type is LinkType => LINK_TYPES.includes(type as LinkType);

/** O item, ou null se não existe. Nota do cofre não aparece com ele trancado. */
function findTarget<T extends LinkType>(user: User, type: T, id: string): Required<NoteLink> | null {
  const { table, label, screen }: Target<T> = TARGETS[type], row = rowOf(table, user, 'AND id=?', id);
  if (!row || (type === 'note' && (row as NoteRow).hidden && !isVaultOpen(user))) return null;
  return { type, id, label: label(row), screen };
}
export const linksOf = (user: User, noteId: string): NoteLink[] =>
  rowsOf('note_links', user, 'AND note_id=?', noteId).map(link => findTarget(user, link.target_type, link.target_id)).filter(link => link !== null);

function offered<T extends LinkType>(user: User, type: T): { type: NoteLinkType; id: string; label: string }[] {
  const target: Target<T> = TARGETS[type];
  return rowsOf(target.table, user, target.offered).map(row => ({ type, id: row.id, label: target.label(row) }));
}
/** Tudo que dá para ligar, filtrado pelo nome. */
export const linkTargets = (user: User, text = '') =>
  LINK_TYPES.flatMap(type => offered(user, type)).filter(({ label }) => label.toLowerCase().includes(text.toLowerCase()));

/** Troca a lista inteira de ligações da nota. */
export function setLinks(user: User, noteId: string, links: unknown): void {
  if (!Array.isArray(links)) throw badRequest('links must be an array of { type, id }');
  run('DELETE FROM note_links WHERE note_id=?', noteId);
  for (const link of links) {
    const type = isObject(link) ? link.type : undefined, id = isObject(link) ? String(link.id) : '';
    if (!isLinkType(type)) throw badRequest(`link type must be one of: ${LINK_TYPES.join(', ')}`);
    if (type === 'note' && id === noteId) continue;
    if (!findTarget(user, type, id)) throw badRequest(`${type} ${id} not found`);
    insert('note_links', { user_id: user.id, note_id: noteId, target_type: type, target_id: id }, 'OR IGNORE');
  }
}

/* ---------- [[Título]] ---------- */
const wikiTitles = (body: string): string[] => [...body.matchAll(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g)].map(([, title = '']) => title.trim());
/** Com o cofre trancado, as notas dele não aparecem nem como link nem como "mencionada em". */
const visibleNotes = (user: User): NoteRow[] => rowsOf('notes', user, isVaultOpen(user) ? '' : 'AND hidden=0');

export function wikiLinks(user: User, body: string) {
  const byTitle = new Map(visibleNotes(user).map(note => [note.title.toLowerCase(), note.id]));
  return [...new Set(wikiTitles(body))].map(title => ({ title, note_id: byTitle.get(title.toLowerCase()) ?? null }));
}
/** Quem menciona esta nota, por ligação ou por [[Título]]. */
export function backlinks(user: User, { id, title }: NoteRow): { id: string; title: string; via: 'link' | 'wiki' }[] {
  const linked = all<{ id: string; title: string }>(
    `SELECT n.id, n.title FROM note_links l JOIN notes n ON n.id=l.note_id WHERE l.user_id=? AND l.target_type='note' AND l.target_id=? ${isVaultOpen(user) ? '' : 'AND n.hidden=0'}`, user.id, id);
  const mentions = visibleNotes(user).filter(note => note.id !== id && !linked.some(link => link.id === note.id)
    && wikiTitles(note.body).some(wiki => wiki.toLowerCase() === title.toLowerCase()));
  return [...linked.map(note => ({ ...note, via: 'link' as const })), ...mentions.map(note => ({ id: note.id, title: note.title, via: 'wiki' as const }))];
}

/* ---------- mapa ---------- */
/** Notas e itens ligados. Notas do cofre nunca entram, nem com ele aberto. */
export function graph(user: User): NoteGraph {
  const notes = rowsOf('notes', user, 'AND hidden=0'), byTitle = new Map(notes.map(note => [note.title.toLowerCase(), 'note:' + note.id]));
  const nodes = new Map<string, NoteGraph['nodes'][number]>(), edges: NoteGraph['edges'] = [];
  for (const { id, title, folder } of notes) nodes.set('note:' + id, { id: 'note:' + id, type: 'note', ref_id: id, label: title, folder });
  for (const { note_id, target_type, target_id } of rowsOf('note_links', user)) {
    const from = 'note:' + note_id, to = `${target_type}:${target_id}`;
    if (!nodes.has(from) || (target_type === 'note' && !nodes.has(to))) continue; // ponta no cofre: a ligação some junto
    if (!nodes.has(to)) {
      const target = findTarget(user, target_type, target_id);
      if (!target) continue;
      nodes.set(to, { id: to, type: target_type, ref_id: target_id, label: target.label, screen: target.screen });
    }
    edges.push({ from, to, kind: 'link' });
  }
  for (const { id, body } of notes) {
    const from = 'note:' + id;
    for (const title of wikiTitles(body)) {
      const to = byTitle.get(title.toLowerCase());
      if (to && to !== from && !edges.some(edge => edge.from === from && edge.to === to)) edges.push({ from, to, kind: 'wiki' });
    }
  }
  return { nodes: [...nodes.values()], edges };
}
