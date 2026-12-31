// Banco na AWS: um SQLite em memória por pessoa, guardado no DynamoDB linha por linha.
//
// Tabela FORJA_TABLE (chave pk + sk):
//   U#<usuário> / <tabela>#<rowid>     uma linha de uma tabela (atributo d = JSON da linha; n = partes, se passou de 350 KB)
//   U#<usuário> / <tabela>#<rowid>~<i> parte i de uma linha grande
//   U#<usuário> / #meta                versão dos dados (ver), sobe 1 a cada gravação
//   E#<email>   / #                    e-mail      -> usuário  (login, cadastro, esqueci a senha)
//   T#<hash>    / #                    token       -> usuário  (sessão, token de API, link de e-mail)
//   P#<hash>    / #                    passkey     -> usuário  (entrar com biometria)
//   M#<id>      / #                    imagem      -> usuário  (GET /media/:id)
//   S#<nome>    / #                    segredo que as Lambdas dividem (atributo d)
//   X#<usuário> / #                    a última interrupção: conversa (d) e hora (at)
//   B#<usuário>#<id> / #<i>            bytes da imagem/anexo, em partes (base64)
//
// Os bytes das imagens (media.data) ficam fora da partição da pessoa: carregar tudo a cada Lambda nova leria MB de
// fotos e estouraria a cota grátis de leitura (25/s) e os 30 s do API Gateway. Na carga, media.data vem vazio, e
// fill() busca só as imagens que a requisição vai usar.
//
// A cada requisição: descobre de quem é (token, e-mail, token do link ou passkey), confere a versão (1 leitura) e reaproveita o
// SQLite que ficou em memória, ou carrega tudo de novo se outra Lambda gravou antes. Triggers anotam as linhas que
// mudaram; no fim, só elas são gravadas, numa transação que exige a versão lida (duas abas ao mesmo tempo: a segunda
// recarrega e tenta de novo). Assim o resto do código continua síncrono e igual ao modo arquivo.
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  BatchWriteCommand, DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, TransactWriteCommand, UpdateCommand, type TransactWriteCommandInput,
} from '@aws-sdk/lib-dynamodb';
import type { Database } from 'better-sqlite3';
import { config } from '../config.ts';
import { HttpError } from '../lib/errors.ts';
import { randomHex, sha256, sleep } from '../lib/util.ts';
import { openMemory } from './db.ts';

const TableName = config.table;
const PART_SIZE = 350 * 1024;
const MAX_TRANSACTION = { items: 100, bytes: 3.5e6 };
const MAX_CACHED_USERS = 20;

// no limite do grátis (25 gravações/s) o DynamoDB recusa o excesso: espera e tenta de novo, sem custo
const client = DynamoDBDocumentClient.from(new DynamoDBClient({ maxAttempts: 10, retryMode: 'adaptive' }), { marshallOptions: { removeUndefinedValues: true } });

export class Conflict extends HttpError {
  constructor() { super(409, 'conflict', 'Seus dados mudaram em outro aparelho agora mesmo. Tente de novo.'); }
}

/** O banco de uma pessoa, aberto em memória. */
export interface UserDb {
  db: Database;
  /** null = ainda não é de ninguém (cadastro, rotas públicas) */
  userId: string | null;
  version: number;
  isNew: boolean;
  /** chaves do diretório (E#, T#, P#, M#) já gravadas */
  directory: Set<string>;
  /** linhas grandes: sk -> em quantas partes estão */
  parts: Map<string, number>;
  /** imagens: sk da linha -> id e quantas partes de bytes */
  blobs: Map<string, { id: string; parts: number }>;
  /** requisição em andamento que abriu este banco */
  key: string;
  innerCalls: number;
  release: () => void;
}
interface Key { pk: string; sk: string }
interface StoredRow extends Key { d: string; n?: number }
type Row = Record<string, unknown>;
type TransactItem = NonNullable<TransactWriteCommandInput['TransactItems']>[number];

const userPk = (userId: string) => 'U#' + userId;
const blobPk = (userId: string, mediaId: string) => `B#${userId}#${mediaId}`;

/* ---------- linhas <-> JSON (bytes viram base64) ---------- */
const encode = (row: Row): string => JSON.stringify(mapValues(row, content => Buffer.isBuffer(content) ? { $b: content.toString('base64') } : content));
const decode = (text: string): Row => mapValues(JSON.parse(text) as Row, content => {
  const bytes = (content as { $b?: string } | null)?.$b;
  return bytes === undefined ? content : Buffer.from(bytes, 'base64');
});
const mapValues = (row: Row, change: (content: unknown) => unknown): Row => Object.fromEntries(Object.entries(row).map(([name, content]) => [name, change(content)]));

function splitInParts(text: string): string[] {
  const parts: string[] = [];
  for (let start = 0; start === 0 || start < text.length; start += PART_SIZE) parts.push(text.slice(start, start + PART_SIZE));
  return parts;
}
/** Junta as partes "#0", "#1"… na ordem. */
const joinBytes = (items: StoredRow[]): Buffer => Buffer.from(items.map(item => item.d).join(''), 'base64');
const byPartNumber = (a: Key, b: Key) => Number(a.sk.slice(1)) - Number(b.sk.slice(1));

/* ---------- registro de mudanças: triggers anotam tabela e rowid em _ch ---------- */
function watchChanges(db: Database): void {
  db.pragma('recursive_triggers = ON'); // INSERT OR REPLACE também avisa da linha apagada
  // sem chave única: dentro do trigger valeria a regra de conflito do comando que disparou (OR REPLACE etc.)
  db.exec('CREATE TEMP TABLE IF NOT EXISTS _ch (t TEXT NOT NULL, r INTEGER NOT NULL)');
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").pluck().all() as string[];
  for (const table of tables) {
    const note = (row: 'NEW' | 'OLD') => `INSERT INTO _ch VALUES ('${table}', ${row}.rowid);`;
    db.exec(`CREATE TEMP TRIGGER "_i_${table}" AFTER INSERT ON main."${table}" BEGIN ${note('NEW')} END;
             CREATE TEMP TRIGGER "_u_${table}" AFTER UPDATE ON main."${table}" BEGIN ${note('OLD')} ${note('NEW')} END;
             CREATE TEMP TRIGGER "_d_${table}" AFTER DELETE ON main."${table}" BEGIN ${note('OLD')} END;`);
  }
}
const changedRows = (db: Database) => db.prepare('SELECT DISTINCT t, r FROM _ch').all() as { t: string; r: number }[];
const forgetChanges = (db: Database) => { db.exec('DELETE FROM _ch'); };

/** As chaves do diretório que os dados desta pessoa pedem agora. */
function directoryKeys(db: Database): Set<string> {
  const pluck = (sql: string) => db.prepare(sql).pluck().all() as string[];
  return new Set([
    ...pluck('SELECT email FROM users').map(email => 'E#' + email.toLowerCase()),
    ...pluck('SELECT token_hash FROM api_tokens').map(hash => 'T#' + hash),
    ...pluck('SELECT token_hash FROM auth_tokens').map(hash => 'T#' + hash),
    ...pluck('SELECT credential_id FROM passkeys').map(id => 'P#' + sha256(id)),
    ...pluck('SELECT id FROM media').map(id => 'M#' + id),
  ]);
}

/* ---------- leitura ---------- */
async function lookup(key: string): Promise<string | null> {
  const { Item } = await client.send(new GetCommand({ TableName, Key: { pk: key, sk: '#' } }));
  return (Item?.uid as string | undefined) ?? null;
}
async function queryAll<T extends Key>(pk: string): Promise<T[]> {
  const items: T[] = [];
  let ExclusiveStartKey: Record<string, unknown> | undefined;
  do {
    // leitura forte: uma foto recém-enviada não sai pela metade
    const page = await client.send(new QueryCommand({ TableName, KeyConditionExpression: 'pk = :p', ExpressionAttributeValues: { ':p': pk }, ConsistentRead: true, ExclusiveStartKey }));
    items.push(...(page.Items ?? []) as T[]);
    ExclusiveStartKey = page.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return items;
}

/** Um segredo igual em todas as Lambdas: nasce no primeiro uso. Se duas criarem ao mesmo tempo, vale o da primeira. */
export async function sharedSecret(name: string): Promise<string> {
  const Key = { pk: 'S#' + name, sk: '#' };
  const read = async () => (await client.send(new GetCommand({ TableName, Key, ConsistentRead: true }))).Item?.d as string | undefined;
  const known = await read();
  if (known) return known;
  try { await client.send(new PutCommand({ TableName, Item: { ...Key, d: randomHex(32) }, ConditionExpression: 'attribute_not_exists(pk)' })); }
  catch (error) { if ((error as Error).name !== 'ConditionalCheckFailedException') throw error; }
  return (await read())!;
}

/* ---------- interromper uma resposta (ai/interrupt.ts) ---------- */
const interruptionKey = (userId: string): Key => ({ pk: 'X#' + userId, sk: '#' });
export async function markInterrupted(userId: string, conversationId: string): Promise<void> {
  await client.send(new PutCommand({ TableName, Item: { ...interruptionKey(userId), d: conversationId, at: Date.now() } }));
}
/** Quando a última interrupção desta conversa aconteceu; 0 = nunca, ou a última foi em outra conversa. */
export async function interruptedAt(userId: string, conversationId: string): Promise<number> {
  const { Item } = await client.send(new GetCommand({ TableName, Key: interruptionKey(userId) }));
  return Item?.d === conversationId ? Item.at as number : 0;
}

const emptyUserDb = (db: Database, userId: string | null): UserDb =>
  ({ db, userId, version: 0, isNew: false, directory: new Set(), parts: new Map(), blobs: new Map(), key: '', innerCalls: 0, release: () => {} });

async function load(userId: string): Promise<UserDb> {
  const items = await queryAll<StoredRow & { ver?: number }>(userPk(userId));
  const db = openMemory(), userDb = emptyUserDb(db, userId);
  const bySk = new Map(items.map(item => [item.sk, item])), columns = new Map<string, Set<string>>();
  db.pragma('foreign_keys = OFF'); // a ordem de carga não respeita pai antes de filho
  db.transaction(() => {
    for (const item of items) {
      if (item.sk === '#meta') { userDb.version = item.ver ?? 0; continue; }
      if (item.sk.includes('~')) continue; // parte de uma linha grande: entra junto com a primeira
      let text = item.d;
      for (let part = 1; part < (item.n ?? 1); part++) text += bySk.get(`${item.sk}~${part}`)!.d;
      if (item.n && item.n > 1) userDb.parts.set(item.sk, item.n);

      const [table, rowid] = item.sk.split('#') as [string, string];
      if (!columns.has(table)) columns.set(table, new Set((db.prepare(`PRAGMA table_info("${table}")`).all() as { name: string }[]).map(info => info.name)));
      const known = columns.get(table)!;
      if (!known.size) continue; // tabela que não existe mais

      const row = decode(text);
      const blobParts = table === 'media' ? (row.data as { $blob?: number } | null)?.$blob : undefined;
      if (blobParts !== undefined) { // bytes guardados à parte (B#): entra vazio, fill() traz quando precisar
        userDb.blobs.set(item.sk, { id: row.id as string, parts: blobParts });
        row.data = Buffer.alloc(0);
      }
      const cells = Object.entries(row).filter(([name]) => known.has(name));
      db.prepare(`INSERT INTO "${table}" (rowid${cells.map(([name]) => `, "${name}"`).join('')}) VALUES (?${', ?'.repeat(cells.length)})`)
        .run(Number(rowid), ...cells.map(([, content]) => content));
    }
  })();
  db.pragma('foreign_keys = ON');
  watchChanges(db); // só agora: carregar não conta como mudança
  userDb.directory = directoryKeys(db);
  return userDb;
}

/* ---------- abrir e fechar ---------- */
/** Bancos que ficaram em memória, enquanto a Lambda está ligada (o usado há mais tempo sai primeiro). */
const cache = new Map<string, UserDb>();
/** Requisições em andamento: a IA chama a própria API e reaproveita o banco já aberto, em vez de esperar a trava. */
const inProgress = new Map<string, UserDb>();
const locks = new Map<string, Promise<void>>();

/** Uma requisição por vez para cada pessoa. */
async function lock(userId: string): Promise<() => void> {
  const previous = locks.get(userId) ?? Promise.resolve();
  let release = () => {};
  const mine = new Promise<void>(done => { release = done; });
  locks.set(userId, previous.then(() => mine));
  await previous;
  return release;
}

export interface OwnerHints { innerCall: string; token: string; linkToken: string; email: string; passkey: string; mediaId: string | undefined }

/** Abre o banco da pessoa dona desta requisição (ou um em branco: cadastro, rotas públicas). */
export async function open(hints: OwnerHints): Promise<UserDb> {
  const outer = inProgress.get(hints.innerCall);
  if (outer) { outer.innerCalls++; return outer; }
  if (hints.token) return openUser(await lookup('T#' + sha256(hints.token)));
  if (hints.linkToken) return openUser(await lookup('T#' + sha256(hints.linkToken)));
  if (hints.email) return openUser(await lookup('E#' + hints.email));
  if (hints.passkey) return openUser(await lookup('P#' + sha256(hints.passkey)));
  if (hints.mediaId) return openUser(await lookup('M#' + hints.mediaId));
  return openUser(null);
}

export async function openUser(userId: string | null): Promise<UserDb> {
  if (!userId) {
    const db = openMemory();
    watchChanges(db);
    return emptyUserDb(db, null);
  }
  const release = await lock(userId);
  try {
    const { Item: meta } = await client.send(new GetCommand({ TableName, Key: { pk: userPk(userId), sk: '#meta' }, ConsistentRead: true }));
    let userDb = cache.get(userId);
    if (!userDb || !meta || userDb.version !== meta.ver) userDb = await load(userId);
    cache.delete(userId); // volta para o fim da fila
    cache.set(userId, userDb);
    if (cache.size > MAX_CACHED_USERS) cache.delete(cache.keys().next().value!);
    Object.assign(userDb, { release, innerCalls: 0, key: randomHex(16) });
    inProgress.set(userDb.key, userDb);
    return userDb;
  } catch (error) { release(); throw error; }
}

export function close(userDb: UserDb): void {
  if (userDb.innerCalls) { userDb.innerCalls--; return; } // chamada interna: quem abriu é que fecha
  if (userDb.key) inProgress.delete(userDb.key);
  userDb.release();
}

/** A requisição falhou depois de mudar algo: joga fora a cópia em memória (a próxima recarrega). */
export function abort({ db, userId }: UserDb): void {
  if (!userId) return;
  try { if (changedRows(db).length) cache.delete(userId); } catch { cache.delete(userId); }
}

/**
 * Traz para este mesmo banco, no meio da requisição, o que outra Lambda gravou depois que ele abriu. O que ainda não foi
 * gravado se perde: quem chama refaz.
 */
export async function reload(userDb: UserDb): Promise<void> {
  if (!userDb.userId) return;
  const { db, version, directory, parts, blobs } = await load(userDb.userId);
  Object.assign(userDb, { db, version, directory, parts, blobs, isNew: false });
  cache.set(userDb.userId, userDb);
}

/* ---------- bytes das imagens ---------- */
/** Traz do DynamoDB os bytes das imagens e anexos pedidos (só os que ainda não estão na memória). */
export async function fill({ db, userId, blobs }: UserDb, ids: string[]): Promise<void> {
  if (!userId) return;
  for (const id of new Set(ids.map(String))) {
    const row = db.prepare('SELECT rowid, length(data) size FROM media WHERE id = ?').get(id) as { rowid: number; size: number } | undefined;
    const blob = row && !row.size ? blobs.get(`media#${row.rowid}`) : undefined;
    if (!row || !blob?.parts) continue;
    const items = (await queryAll<StoredRow>(blobPk(userId, blob.id))).sort(byPartNumber);
    // não conta como mudança: some do registro tudo o que este UPDATE anotou
    const mark = db.prepare('SELECT coalesce(max(rowid), 0) FROM _ch').pluck().get();
    db.prepare('UPDATE media SET data = ? WHERE rowid = ?').run(joinBytes(items), row.rowid);
    db.prepare('DELETE FROM _ch WHERE rowid > ?').run(mark);
  }
}

/**
 * GET /media/:id pelo caminho curto: dono pelo diretório (M#) e bytes direto das partes (B#), sem trava e sem carregar
 * os dados da pessoa. Sem isto, uma tela com 15 fotos abria 15 Lambdas, cada uma lendo tudo, e as fotos quebravam.
 * Só serve o que tem cara de imagem; o resto (anexos com nome, imagens antigas guardadas na linha) devolve null e
 * segue o caminho normal.
 */
export async function mediaShortcut(id: string): Promise<{ mime: string; data: Buffer } | null> {
  if (!/^[0-9a-f]{32}$/.test(id)) return null;
  const userId = await lookup('M#' + id);
  if (!userId) return null;
  const items = (await queryAll<StoredRow>(blobPk(userId, id))).sort(byPartNumber);
  if (!items.length || items.some((item, index) => item.sk !== '#' + index)) return null; // faltou uma parte: o caminho normal decide
  const data = joinBytes(items), mime = imageType(data);
  return mime ? { mime, data } : null;
}
function imageType(bytes: Buffer): string | null {
  const ascii = (start: number, end: number) => bytes.toString('latin1', start, end);
  if (bytes.length > 8 && bytes.readUInt32BE(0) === 0x89504e47) return 'image/png';
  if (bytes.length > 3 && bytes.readUIntBE(0, 3) === 0xffd8ff) return 'image/jpeg';
  if (bytes.length > 6 && ascii(0, 4) === 'GIF8') return 'image/gif';
  if (bytes.length > 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  return null;
}

/* ---------- gravação ---------- */
interface Changes { puts: StoredRow[]; deletes: Key[]; parts: UserDb['parts']; blobs: UserDb['blobs'] }

/** Grava no DynamoDB as linhas que mudaram desde a última gravação. */
export async function commit(userDb: UserDb): Promise<void> {
  const { db } = userDb;
  if (!changedRows(db).length) return;
  if (!userDb.userId) { // cadastro: agora o banco tem dono
    userDb.userId = db.prepare('SELECT id FROM users LIMIT 1').pluck().get() as string | undefined ?? null;
    if (!userDb.userId) { forgetChanges(db); return; }
    userDb.isNew = true;
  }
  const { userId } = userDb, changes = collectChanges(userDb, userId);
  const directory = directoryKeys(db), version = userDb.version + 1;
  const added = [...directory].filter(key => !userDb.directory.has(key)), removed = [...userDb.directory].filter(key => !directory.has(key));
  try {
    await write(versionItem(userDb, userId, version), added.map(key => directoryItem(key, userId)), removed.map(pk => ({ pk, sk: '#' })), changes);
  } catch (error) { throw explain(error, added.length); }
  Object.assign(userDb, { version, directory, parts: changes.parts, blobs: changes.blobs, isNew: false });
  forgetChanges(db);
  cache.set(userId, userDb);
}

function collectChanges(userDb: UserDb, userId: string): Changes {
  const pk = userPk(userId), puts: StoredRow[] = [], deletes: Key[] = [], parts = new Map(userDb.parts), blobs = new Map(userDb.blobs);
  const dropBlob = ({ id, parts }: { id: string; parts: number }, from = 0) => {
    for (let part = from; part < parts; part++) deletes.push({ pk: blobPk(userId, id), sk: '#' + part });
  };
  /** Os bytes vão para partições próprias (B#); na linha fica só quantas partes são. */
  const splitMedia = (sk: string, row: Row | undefined): Row | undefined => {
    const old = blobs.get(sk), bytes = row?.data as Buffer | undefined;
    if (row && bytes?.length) { // bytes novos
      const chunks = splitInParts(bytes.toString('base64')), id = row.id as string;
      if (old) dropBlob(old, old.id === id ? chunks.length : 0);
      chunks.forEach((d, part) => puts.push({ pk: blobPk(userId, id), sk: '#' + part, d }));
      blobs.set(sk, { id, parts: chunks.length });
    } else if (old && old.id !== row?.id) { dropBlob(old); blobs.delete(sk); }
    return row && { ...row, data: { $blob: blobs.get(sk)?.parts ?? 0 } };
  };

  for (const { t: table, r: rowid } of changedRows(userDb.db)) {
    const sk = `${table}#${rowid}`, before = parts.get(sk) ?? 1;
    let row = userDb.db.prepare(`SELECT * FROM "${table}" WHERE rowid = ?`).get(rowid) as Row | undefined;
    if (table === 'media') row = splitMedia(sk, row);
    const chunks = row ? splitInParts(encode(row)) : [];
    chunks.forEach((d, part) => puts.push({ pk, sk: part ? `${sk}~${part}` : sk, d, ...(part === 0 && chunks.length > 1 ? { n: chunks.length } : {}) }));
    for (let part = chunks.length; part < before; part++) deletes.push({ pk, sk: part ? `${sk}~${part}` : sk });
    if (chunks.length > 1) parts.set(sk, chunks.length); else parts.delete(sk);
  }
  return { puts, deletes, parts, blobs };
}

/** Sobe a versão, exigindo a que foi lida: se outra aba gravou no meio, falha. */
const versionItem = ({ isNew, version: read }: UserDb, userId: string, version: number): TransactItem => isNew
  ? { Put: { TableName, Item: { pk: userPk(userId), sk: '#meta', ver: version }, ConditionExpression: 'attribute_not_exists(pk)' } }
  : { Update: { TableName, Key: { pk: userPk(userId), sk: '#meta' }, UpdateExpression: 'SET ver = :n', ConditionExpression: 'ver = :v', ExpressionAttributeValues: { ':n': version, ':v': read } } };
/** Uma chave do diretório só pode ter um dono: é o que impede duas contas com o mesmo e-mail. */
const directoryItem = (pk: string, userId: string): TransactItem =>
  ({ Put: { TableName, Item: { pk, sk: '#', uid: userId }, ConditionExpression: 'attribute_not_exists(pk) OR uid = :u', ExpressionAttributeValues: { ':u': userId } } });

async function write(version: TransactItem, directory: TransactItem[], oldKeys: Key[], { puts, deletes }: Changes): Promise<void> {
  const items: TransactItem[] = [
    version, ...directory, ...oldKeys.map(Key => ({ Delete: { TableName, Key } })),
    ...puts.map(Item => ({ Put: { TableName, Item } })), ...deletes.map(Key => ({ Delete: { TableName, Key } })),
  ];
  const bytes = puts.reduce((total, put) => total + put.d.length + 200, 0);
  if (items.length <= MAX_TRANSACTION.items && bytes < MAX_TRANSACTION.bytes) await client.send(new TransactWriteCommand({ TransactItems: items }));
  else await writeInBatches(version, directory, oldKeys, puts, deletes);
}

/** Muitas linhas de uma vez (dados de exemplo, importar backup, apagar tudo): reserva a versão e grava em lotes. */
async function writeInBatches(version: TransactItem, directory: TransactItem[], oldKeys: Key[], puts: StoredRow[], deletes: Key[]): Promise<void> {
  if (version.Put) await client.send(new PutCommand(version.Put));
  else await client.send(new UpdateCommand(version.Update!));
  for (const item of directory) await client.send(new TransactWriteCommand({ TransactItems: [item] }));
  const requests = [...puts.map(Item => ({ PutRequest: { Item } })), ...[...deletes, ...oldKeys].map(Key => ({ DeleteRequest: { Key } }))];
  for (let start = 0; start < requests.length; start += 25) {
    let batch: object[] = requests.slice(start, start + 25);
    for (let attempt = 0; batch.length; attempt++) {
      if (attempt) await sleep(Math.min(2000, 50 * 2 ** attempt));
      const { UnprocessedItems } = await client.send(new BatchWriteCommand({ RequestItems: { [TableName]: batch } }));
      batch = UnprocessedItems?.[TableName] ?? [];
    }
  }
}

/** Traduz a recusa do DynamoDB: versão velha vira conflito, e chave com outro dono, e-mail já usado. */
function explain(error: unknown, directoryItems: number): unknown {
  const { name, CancellationReasons: reasons = [] } = error as { name?: string; CancellationReasons?: { Code?: string }[] };
  if (name === 'ConditionalCheckFailedException') return new Conflict();
  if (name !== 'TransactionCanceledException') return error;
  if (reasons[0]?.Code === 'ConditionalCheckFailed') return new Conflict();
  if (reasons.some(reason => reason?.Code === 'TransactionConflict')) return new Conflict(); // outra gravação no mesmo instante
  const refused = reasons.findIndex(reason => reason?.Code === 'ConditionalCheckFailed');
  return refused > 0 && refused <= directoryItems ? new HttpError(409, 'email_taken', 'Este e-mail já tem uma conta') : error;
}
