// Importação de arquivos .md: enviados pela pessoa ou de uma pasta que veio com o servidor (backend/import, fora do git).
// O nome do arquivo vira o título e o caminho vira a pasta. Reimportar atualiza a nota em vez de duplicar.
import fs from 'node:fs';
import path from 'node:path';
import type { NoteBundle, NoteImport } from '../../../../shared/api.types.ts';
import { countOf, insert, rowOf, rowsOf, update } from '../../db/db.ts';
import type { User } from '../../game/user.ts';
import { badRequest, notFound } from '../../lib/errors.ts';
import { isObject, uid } from '../../lib/util.ts';
import { PATHS } from '../../paths.ts';

export interface NoteFile { path: string; content: string; folder?: string }
interface ParsedNote { title: string; folder: string; body: string; sourceId: string | null }

/** O cabeçalho (--- apple-note-id: … ---) sai do texto; title nele vale mais que o nome do arquivo. */
function parseFile(file: NoteFile): ParsedNote {
  const [head = '', fields = ''] = /^---\n([\s\S]*?)\n---\n?/.exec(file.content) ?? [], parts = file.path.replace(/\\/g, '/').replace(/^\/+/, '').split('/'), name = parts.pop()!;
  const meta = Object.fromEntries([...fields.matchAll(/^([\w-]+):[^\S\n]*(.*)$/gm)].map(([, key = '', content = '']) => [key, content.trim()]));
  return {
    title: (meta.title || name).replace(/\.md$/i, '').trim(), folder: file.folder ?? parts.join('/'), body: file.content.slice(head.length).replace(/^\n+/, ''),
    sourceId: meta['apple-note-id'] || meta.id || null,
  };
}

export function importFiles(user: User, files: NoteFile[], source: string): NoteImport {
  const parsed = files.map(parseFile).filter(note => note.title), now = Date.now(), ids: string[] = [];
  const titles = new Map([
    ...rowsOf('notes', user, 'AND source_id IS NOT NULL').map(row => [row.source_id!.toLowerCase(), row.title] as const),
    ...parsed.filter(note => note.sourceId).map(note => [note.sourceId!.toLowerCase(), note.title] as const),
  ]);
  let created = 0;
  for (const { title, folder, body: original, sourceId } of parsed) {
    const body = withWikiLinks(original, titles);
    const known = sourceId ? rowOf('notes', user, 'AND source_id=?', sourceId) : rowOf('notes', user, 'AND title=? AND folder=?', title, folder), id = known?.id ?? uid();
    if (known) update('notes', id, { title, body, folder, source, updated_at: now });
    else {
      insert('notes', { id, user_id: user.id, title, body, folder, source, source_id: sourceId, created_at: now, updated_at: now });
      created++;
    }
    ids.push(id);
  }
  return { created, updated: parsed.length - created, total: parsed.length, note_ids: ids };
}
/** Link do Apple Notes (applenotes:note/<id>) vira [[Título]] se a nota de destino existe aqui; senão, só o texto. */
const withWikiLinks = (body: string, titles: Map<string, string>): string => body.replace(/\[([^\]]+)\]\(applenotes:note\/([\w-]+)[^)]*\)/gi, (_, text: string, id: string) => {
  const title = titles.get(id.toLowerCase());
  return !title ? text : title === text ? `[[${title}]]` : `[[${title}|${text}]]`;
});

export function importUpload(user: User, files: unknown[], source = 'upload'): NoteImport {
  if (!files.length) throw badRequest('files is empty');
  return importFiles(user, files.filter(isObject).map(file => ({
    path: String(file.path || file.name || 'Nota.md'), content: String(file.content || ''), folder: typeof file.folder === 'string' ? file.folder : undefined,
  })), source);
}

/* ---------- pastas que vieram com o servidor ---------- */
function readBundle(name: string): NoteFile[] {
  const root = path.join(PATHS.noteBundles, name);
  if (!fs.existsSync(root)) throw notFound('Bundle');
  return fs.readdirSync(root, { withFileTypes: true, recursive: true }).filter(entry => entry.isFile() && /\.md$/i.test(entry.name)).map(entry => {
    const file = path.join(entry.parentPath, entry.name);
    return { path: path.relative(root, file).split(path.sep).join('/'), content: fs.readFileSync(file, 'utf8') };
  });
}
export function bundles(user: User): NoteBundle[] {
  if (!fs.existsSync(PATHS.noteBundles)) return [];
  return fs.readdirSync(PATHS.noteBundles, { withFileTypes: true }).filter(entry => entry.isDirectory())
    .map(({ name }) => ({ name, files: readBundle(name).length, imported: countOf('notes', user, 'AND source=?', name) }));
}
export function importBundle(user: User, name: string): NoteImport {
  if (!/^[\w.-]+$/.test(name)) throw badRequest('Invalid bundle name');
  return importFiles(user, readBundle(name), name);
}
