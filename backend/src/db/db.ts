// O banco (SQLite), em dois modos com o mesmo código em cima:
//   file:   um arquivo só (backend/data/forja.db), criado na primeira execução. É o `npm start`.
//   dynamo: na AWS, cada requisição usa um SQLite em memória com os dados de uma pessoa, carregado do DynamoDB
//           e gravado de volta no fim (dynamo.ts).
// O resto do código usa as funções daqui sem saber o modo: elas falam com o banco da requisição atual.
import { AsyncLocalStorage } from 'node:async_hooks';
import fs from 'node:fs';
import path from 'node:path';
import Sqlite, { type Database, type RunResult } from 'better-sqlite3';
import { config } from '../config.ts';
import { notFound } from '../lib/errors.ts';
import { createSchema } from './schema.ts';
import type { Json, OwnedTable, Table, Tables } from './tables.ts';

/** O banco da requisição atual, no modo dynamo. */
export const requestDb = new AsyncLocalStorage<{ db: Database }>();

const fileDb = config.store === 'file' ? openFile(config.databaseFile) : null;

function openFile(file: string): Database {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Sqlite(file);
  db.pragma('journal_mode = WAL');
  createSchema(db);
  return db;
}

export function openMemory(): Database {
  const db = new Sqlite(':memory:');
  createSchema(db);
  return db;
}

function current(): Database {
  const db = requestDb.getStore()?.db ?? fileDb;
  if (!db) throw new Error('Nenhum banco aberto nesta requisição (modo dynamo).');
  return db;
}

/* ---------- consultas ---------- */
export type Value = string | number | bigint | Buffer | null | undefined;

export const all = <Row>(sql: string, ...args: Value[]) => current().prepare(sql).all(...args) as Row[];
export const one = <Row>(sql: string, ...args: Value[]) => current().prepare(sql).get(...args) as Row | undefined;
/** Só a primeira coluna de cada linha. */
export const column = <T>(sql: string, ...args: Value[]) => current().prepare(sql).pluck().all(...args) as T[];
/** Um valor só (COUNT, SUM, uma coluna de uma linha). */
export const value = <T>(sql: string, ...args: Value[]) => current().prepare(sql).pluck().get(...args) as T | undefined;
export const exists = (sql: string, ...args: Value[]): boolean => current().prepare(sql).get(...args) !== undefined;
export const run = (sql: string, ...args: Value[]): RunResult => current().prepare(sql).run(...args);
/** Tudo ou nada: se `work` falhar, nenhuma mudança fica. */
export const transaction = <T>(work: () => T): T => current().transaction(work)();

/* ---------- linhas de uma tabela, com nomes e tipos conferidos ---------- */
interface Owner { id: string }

/** As linhas da pessoa. `rest` continua o WHERE: rowsOf('quests', user, 'AND status=? ORDER BY due_day', 'active'). */
export const rowsOf = <T extends Exclude<Table, 'users'>>(table: T, user: Owner, rest = '', ...args: Value[]) =>
  all<Tables[T]>(`SELECT * FROM ${table} WHERE user_id=? ${rest}`, user.id, ...args);
export const rowOf = <T extends Exclude<Table, 'users'>>(table: T, user: Owner, rest = '', ...args: Value[]) =>
  one<Tables[T]>(`SELECT * FROM ${table} WHERE user_id=? ${rest}`, user.id, ...args);
export const countOf = (table: Exclude<Table, 'users'>, user: Owner, rest = '', ...args: Value[]) =>
  value<number>(`SELECT COUNT(*) FROM ${table} WHERE user_id=? ${rest}`, user.id, ...args) ?? 0;

/** Nome de cada coisa nas mensagens de erro ("Quest not found"). */
const LABELS: Partial<Record<OwnedTable, string>> = {
  habits: 'Habit', quests: 'Quest', vices: 'Vice', relapses: 'Relapse', channelings: 'Channeling', challenges: 'Challenge', routine_blocks: 'Block',
  workout_plans: 'Plan', workout_sessions: 'Session', finance_entries: 'Entry', finance_recurring: 'Recurring', savings_goals: 'Savings goal',
  goals: 'Goal', goal_actions: 'Action', vision_items: 'Vision item', video_categories: 'Category', video_channels: 'Channel', course_links: 'Course', notes: 'Note',
  reminders: 'Reminder', chat_conversations: 'Conversation', personas: 'Persona', api_tokens: 'Token', passkeys: 'Passkey',
};
/** A linha, só se for da pessoa. Senão, 404. */
export function owned<T extends OwnedTable>(table: T, id: string, user: Owner): Tables[T] {
  const row = rowOf(table, user, 'AND id=?', id);
  if (!row) throw notFound(LABELS[table] ?? table);
  return row;
}

type Columns<T extends Table> = Partial<Tables[T]>;
const defined = (row: object) => Object.entries(row).filter(([, content]) => content !== undefined);

/** Grava uma linha nova. Coluna sem valor (undefined) fica com o padrão do esquema. */
export function insert<T extends Table>(table: T, row: Columns<T>, onConflict: '' | 'OR IGNORE' = ''): RunResult {
  const columns = defined(row);
  return run(`INSERT ${onConflict} INTO ${table} (${columns.map(([name]) => name).join(',')}) VALUES (${columns.map(() => '?').join(',')})`, ...columns.map(([, content]) => content));
}
/** Muda só as colunas que vieram (undefined não mexe). */
export function update<T extends OwnedTable | 'users'>(table: T, id: string, changes: Columns<T>): void {
  const columns = defined(changes);
  if (columns.length) run(`UPDATE ${table} SET ${columns.map(([name]) => `${name}=?`).join(',')} WHERE id=?`, ...columns.map(([, content]) => content), id);
}
export const remove = (table: OwnedTable, id: string): RunResult => run(`DELETE FROM ${table} WHERE id=?`, id);

/* ---------- colunas com JSON ---------- */
export const json = <T>(content: T): Json<T> => JSON.stringify(content);
/** O conteúdo da coluna, ou `fallback` se estiver vazia ou quebrada. */
export function fromJson<T>(text: Json<T> | null | undefined, fallback: T): T {
  try { return (JSON.parse(text ?? 'null') as T) || fallback; } catch { return fallback; }
}
