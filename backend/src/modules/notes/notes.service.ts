// Notas livres em Markdown: pastas, tags, fixadas e ligações (note-links.service.ts). As do cofre, em vault.service.ts.
import type { Note, NoteFolders, NoteSummary } from '../../../../shared/api.types.ts';
import { column, countOf, fromJson, insert, json, owned, remove, rowsOf, run, update } from '../../db/db.ts';
import type { NoteRow } from '../../db/tables.ts';
import type { User } from '../../game/user.ts';
import { iso } from '../../lib/dates.ts';
import { plain, uid } from '../../lib/util.ts';
import { backlinks, linksOf, setLinks, wikiLinks } from './note-links.service.ts';
import { isVaultOpen, requireVault } from './vault.service.ts';

const EXCERPT_MAX = 160;
/** O começo do texto, sem o cabeçalho e sem as marcas do Markdown. */
const excerpt = (body: string): string => body.replace(/^---[\s\S]*?---/, '').replace(/[#>*_`\[\]|-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, EXCERPT_MAX);
const tagsOf = (row: NoteRow): string[] => fromJson(row.tags, []);
/** Lista ou texto separado por vírgula, com ou sem #. */
const toTags = (tags: unknown): string[] =>
  [...new Set((Array.isArray(tags) ? tags : String(tags || '').split(',')).map(tag => String(tag).trim().replace(/^#/, '')).filter(Boolean))];

const summaryOf = (user: User, row: NoteRow): NoteSummary => ({
  id: row.id, title: row.title, folder: row.folder, tags: tagsOf(row), pinned: !!row.pinned, hidden: !!row.hidden, excerpt: excerpt(row.body),
  words: row.body.match(/\S+/g)?.length ?? 0, links: countOf('note_links', user, 'AND note_id=?', row.id), source: row.source, created_at: iso(row.created_at), updated_at: iso(row.updated_at),
});

/** A linha da nota. As do cofre pedem o cofre aberto. */
function open(user: User, id: string): NoteRow {
  const row = owned('notes', id, user);
  if (row.hidden) requireVault(user);
  return row;
}
export function note(user: User, id: string): Note {
  const row = open(user, id);
  return { ...summaryOf(user, row), body: row.body, linked_items: linksOf(user, id), wiki_links: wikiLinks(user, row.body), backlinks: backlinks(user, row) };
}

export interface NoteFilter { vault: boolean; text?: string; folder?: string; tag?: string; linkedType?: string; linkedId?: string; limit: number }
export function notes(user: User, { vault, text, folder, tag, linkedType, linkedId, limit }: NoteFilter): NoteSummary[] {
  if (vault) requireVault(user);
  const linked = linkedType && linkedId ? new Set(column<string>('SELECT note_id FROM note_links WHERE user_id=? AND target_type=? AND target_id=?', user.id, linkedType, linkedId)) : null;
  return rowsOf('notes', user, 'AND hidden=? ORDER BY pinned DESC, updated_at DESC', vault ? 1 : 0).filter(row =>
    (!text || plain(`${row.title} ${row.body}`).includes(plain(text))) && (!folder || row.folder === folder) && (!tag || tagsOf(row).includes(tag)) && (!linked || linked.has(row.id)),
  ).slice(0, limit).map(row => summaryOf(user, row));
}

export function folders(user: User): NoteFolders {
  const rows = rowsOf('notes', user, 'AND hidden=0');
  const count = (names: string[]) => [...Map.groupBy(names, name => name)].map(([name, uses]) => ({ name, count: uses.length }));
  return {
    total: rows.length,
    folders: count(rows.map(row => row.folder)).sort((a, b) => a.name < b.name ? -1 : 1),
    tags: count(rows.flatMap(tagsOf)).sort((a, b) => b.count - a.count),
  };
}

export interface NoteInput { title?: string; body?: string; folder?: string; tags?: unknown; pinned?: boolean; hidden?: boolean; links?: unknown[] }
const toFlag = (on: boolean | undefined) => on === undefined ? undefined : on ? 1 : 0;
const toRow = ({ title, body, folder, tags, pinned, hidden }: NoteInput): Partial<NoteRow> =>
  ({ title, body, folder, tags: tags === undefined ? undefined : json(toTags(tags)), pinned: toFlag(pinned), hidden: toFlag(hidden) });

export function create(user: User, input: NoteInput & { title: string }): Note {
  if (input.hidden) requireVault(user);
  const id = uid(), now = Date.now();
  insert('notes', { ...toRow(input), id, user_id: user.id, created_at: now, updated_at: now });
  if (input.links) setLinks(user, id, input.links);
  return note(user, id);
}
/** Guardar no cofre não precisa dele aberto; a resposta, aí, não leva o conteúdo. */
export function edit(user: User, id: string, input: NoteInput): Note | { id: string; title: string; hidden: true } {
  open(user, id);
  update('notes', id, { ...toRow(input), updated_at: Date.now() });
  if (input.links) setLinks(user, id, input.links);
  const { title, hidden } = owned('notes', id, user);
  return hidden && !isVaultOpen(user) ? { id, title, hidden: true } : note(user, id);
}
export function relink(user: User, id: string, links: unknown): Note {
  open(user, id);
  setLinks(user, id, links);
  return note(user, id);
}
export function destroy(user: User, id: string) {
  open(user, id);
  run("DELETE FROM note_links WHERE user_id=? AND target_type='note' AND target_id=?", user.id, id);
  remove('notes', id);
  return { deleted: id };
}
