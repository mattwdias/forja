// Os dados de exemplo são gravados em português. Para quem usa o app em inglês, cada texto passa por texts.en.json.
import { all, column, run } from '../db/db.ts';
import { USER_TABLES } from '../db/tables.ts';
import type { User } from '../game/user.ts';
import { isObject } from '../lib/util.ts';
import TEXTS from './texts.en.json' with { type: 'json' };

const texts: Record<string, string> = TEXTS;
/** "Treino: X": traduz as duas partes. */
const PREFIXES = ['Meta alcançada: ', 'Ação: ', 'Treino: ', 'Recaída: ', 'Quest: '];

function translate(text: string): string {
  if (texts[text] !== undefined) return texts[text];
  const prefix = PREFIXES.find(start => text.startsWith(start));
  if (prefix) return (texts[prefix] ?? prefix) + translate(text.slice(prefix.length));
  if (!/^[[{]/.test(text)) return text;
  try { return JSON.stringify(translateDeep(JSON.parse(text))); } catch { return text; } // JSON guardado como texto: traduz por dentro
}
function translateDeep<T>(content: T): T {
  if (typeof content === 'string') return translate(content) as T;
  if (Array.isArray(content)) return content.map(translateDeep) as T;
  return isObject(content) ? Object.fromEntries(Object.entries(content).map(([key, item]) => [key, translateDeep(item)])) as T : content;
}

/** Os títulos dos vídeos ficam como no YouTube. */
export function toEnglish(user: User): void {
  for (const table of USER_TABLES.filter(name => name !== 'videos')) {
    const columns = column<string>(`SELECT name FROM pragma_table_info('${table}')`).filter(name => name !== 'user_id' && name !== 'id');
    for (const row of all<Record<string, string | number | null> & { rowid: number }>(`SELECT rowid, * FROM ${table} WHERE user_id=?`, user.id)) {
      const changes = columns.map(name => [name, row[name], translateDeep(row[name])] as const).filter(([, before, after]) => before !== after);
      if (changes.length) run(`UPDATE ${table} SET ${changes.map(([name]) => `"${name}"=?`).join(',')} WHERE rowid=?`, ...changes.map(([, , after]) => after), row.rowid);
    }
  }
  user.settings = translateDeep(user.settings);
}
