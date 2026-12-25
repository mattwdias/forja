import type { ZipFile } from './zip';
import { LOCALE } from './i18n/language';

export interface BackupNote {
  id: string; title: string; body: string | null; folder: string | null; tags: string | null; pinned: number; hidden: number; created_at: number; updated_at: number;
}
export interface Backup { exported_at?: number | string; tables: Record<string, unknown[]> & { notes?: BackupNote[] } }

/** Nome de arquivo seguro em Windows, Mac e Linux. */
const safeName = (text: string) =>
  text.replace(/[/\\:*?"<>|\x00-\x1f]/g, '-').replace(/^[.\s]+/, '').replace(/\s+/g, ' ').trim().slice(0, 80);

/** Cada nota vira notas/<pasta>/<título>.md, com os dados dela no topo; as do cofre vão em notas/Cofre/. */
function noteFiles(notes: BackupNote[]): ZipFile[] {
  const used = new Set<string>(), quote = (text: string) => JSON.stringify(text), iso = (ts: number) => new Date(ts).toISOString();
  return notes.map(note => {
    const folder = ['notas', ...(note.hidden ? ['Cofre'] : []), ...(note.folder ?? '').split('/').map(safeName).filter(Boolean)].join('/');
    const base = safeName(note.title) || 'Sem título';
    let name = `${folder}/${base}.md`;
    for (let copy = 2; used.has(name.toLowerCase()); copy++) name = `${folder}/${base} (${copy}).md`;
    used.add(name.toLowerCase());
    const tags = parseTags(note.tags);
    const header = [
      '---', `title: ${quote(note.title)}`, `id: ${quote(note.id)}`, note.folder && `folder: ${quote(note.folder)}`, tags.length && `tags: [${tags.map(quote).join(', ')}]`,
      note.pinned && 'pinned: true', note.hidden && 'cofre: true', `created: ${iso(note.created_at)}`, `updated: ${iso(note.updated_at)}`, '---',
    ];
    return { name, data: `${header.filter(Boolean).join('\n')}\n\n${note.body ?? ''}\n` };
  });
}
function parseTags(tags: string | null): string[] { try { return JSON.parse(tags || '[]') as string[]; } catch { return []; } }

const readme = (backup: Backup) => `Backup do Sigo · ${new Date(backup.exported_at!).toLocaleString(LOCALE)}

backup.json   todos os seus dados (hábitos, metas, rotina, diário, notas, fotos e o resto). Para restaurar,
              use Perfil → Importar backup e escolha este .zip (ou só o backup.json). Importar SUBSTITUI tudo.
notas/        cada nota em Markdown, por pasta, com título, tags e datas no topo (front-matter).
              Abrem em qualquer editor e no Obsidian. As do cofre ficam em notas/Cofre/.
              Mudar um .md aqui não muda o backup: a restauração sai do backup.json.
              Para trazer notas soltas, use Notas → Importar arquivos .md.
`;

export const backupFiles = (backup: Backup): ZipFile[] => [
  { name: 'backup.json', data: JSON.stringify(backup, null, 2) }, ...noteFiles(backup.tables.notes ?? []), { name: 'LEIA-ME.txt', data: readme(backup) },
];
