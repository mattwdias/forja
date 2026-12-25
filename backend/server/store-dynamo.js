// Banco na AWS: um SQLite em memória por pessoa, guardado no DynamoDB linha por linha.
//
// Tabela FORJA_TABLE (chave pk + sk):
//   U#<usuário> / <tabela>#<rowid>     uma linha de uma tabela (atributo d = JSON da linha; n = partes, se passou de 350 KB)
//   U#<usuário> / <tabela>#<rowid>~<i> parte i de uma linha grande
//   U#<usuário> / #meta                 versão dos dados (ver), sobe 1 a cada gravação
//   E#<email>   / #                     e-mail      -> usuário  (login, cadastro, esqueci a senha)
//   T#<hash>    / #                     token       -> usuário  (sessão, token de API, link de e-mail)
//   M#<id>      / #                     imagem      -> usuário  (GET /media/:id)
//   B#<usuário>#<id> / #<i>             bytes da imagem/anexo, em partes (base64)
//
// Os bytes das imagens (media.data) ficam fora da partição da pessoa: carregar tudo a cada Lambda nova
// leria MB de fotos e estouraria a cota grátis de leitura (25/s) e os 30 s do API Gateway. Na carga,
// media.data vem vazio, e fill() busca só as imagens que a requisição vai usar.
//
// A cada requisição: descobre de quem é (token, e-mail ou token do link), confere a versão (1 leitura) e
// reaproveita o SQLite que ficou em memória, ou carrega tudo de novo se outra Lambda gravou antes.
// Triggers anotam as linhas que mudaram; no fim, só elas são gravadas, numa transação que exige a versão
// lida (duas abas ao mesmo tempo: a segunda recarrega e tenta de novo). Assim engine.js e os módulos
// continuam síncronos e iguais ao modo arquivo.
const crypto = require('crypto');
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, GetCommand, QueryCommand, TransactWriteCommand, BatchWriteCommand, UpdateCommand } = require('@aws-sdk/lib-dynamodb');
const { memoryDb } = require('./db');
const { HttpError } = require('./util');

const TABLE = process.env.FORJA_TABLE || 'forja-data';
const PART = 350 * 1024;
// no limite do grátis (25 gravações/s) o DynamoDB recusa o excesso: espera e tenta de novo, sem custo
const doc = DynamoDBDocumentClient.from(new DynamoDBClient({ maxAttempts: 10, retryMode: 'adaptive' }), { marshallOptions: { removeUndefinedValues: true } });
const hash = t => crypto.createHash('sha256').update(t).digest('hex');

class Conflict extends HttpError { constructor() { super(409, 'conflict', 'Seus dados mudaram em outro aparelho agora mesmo. Tente de novo.'); } }

/* ---------- linhas <-> JSON (BLOB vira base64) ---------- */
const enc = row => JSON.stringify(Object.fromEntries(Object.entries(row).map(([k, v]) => [k, Buffer.isBuffer(v) ? { $b: v.toString('base64') } : v])));
const dec = s => Object.fromEntries(Object.entries(JSON.parse(s)).map(([k, v]) => [k, v && typeof v === 'object' && v.$b !== undefined ? Buffer.from(v.$b, 'base64') : v]));

/* ---------- SQLite em memória com registro de mudanças ---------- */
function tablesOf(db) {
  return db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").pluck().all();
}
function watch(db) {
  db.pragma('recursive_triggers = ON'); // INSERT OR REPLACE também avisa da linha apagada
  // sem chave única: dentro do trigger valeria a regra de conflito do comando que disparou (OR REPLACE etc.)
  db.exec('CREATE TEMP TABLE IF NOT EXISTS _ch (t TEXT NOT NULL, r INTEGER NOT NULL)');
  for (const t of tablesOf(db)) {
    const q = `"${t}"`, ins = (x) => `INSERT INTO _ch VALUES ('${t}', ${x}.rowid);`;
    db.exec(`CREATE TEMP TRIGGER "_i_${t}" AFTER INSERT ON main.${q} BEGIN ${ins('NEW')} END;
             CREATE TEMP TRIGGER "_u_${t}" AFTER UPDATE ON main.${q} BEGIN ${ins('OLD')} ${ins('NEW')} END;
             CREATE TEMP TRIGGER "_d_${t}" AFTER DELETE ON main.${q} BEGIN ${ins('OLD')} END;`);
  }
}
// chaves do diretório (E#, T#, M#) que os dados desta pessoa têm agora
function dirKeys(db) {
  const k = new Set();
  for (const e of db.prepare('SELECT email FROM users').pluck().all()) k.add('E#' + String(e).toLowerCase());
  for (const h of db.prepare('SELECT token_hash FROM api_tokens').pluck().all()) k.add('T#' + h);
  for (const h of db.prepare('SELECT token_hash FROM auth_tokens').pluck().all()) k.add('T#' + h);
  for (const id of db.prepare('SELECT id FROM media').pluck().all()) k.add('M#' + id);
  return k;
}
function blank() {
  const db = memoryDb(); watch(db);
  return { db, uid: null, ver: 0, dir: new Set(), parts: new Map(), blobs: new Map() };
}
const blobPk = (uid, id) => `B#${uid}#${id}`;

/* ---------- leitura ---------- */
async function lookup(key) {
  const r = await doc.send(new GetCommand({ TableName: TABLE, Key: { pk: key, sk: '#' } }));
  return r.Item ? r.Item.uid : null;
}
async function load(uid) {
  const items = []; let start;
  do {
    const r = await doc.send(new QueryCommand({ TableName: TABLE, KeyConditionExpression: 'pk = :p', ExpressionAttributeValues: { ':p': 'U#' + uid }, ConsistentRead: true, ExclusiveStartKey: start }));
    items.push(...r.Items); start = r.LastEvaluatedKey;
  } while (start);
  const db = memoryDb(), c = { db, uid, ver: 0, dir: new Set(), parts: new Map(), blobs: new Map() };
  const byKey = new Map(items.map(i => [i.sk, i])), cols = {};
  db.pragma('foreign_keys = OFF'); // a ordem de carga não respeita pai antes de filho
  db.transaction(() => {
    for (const it of items) {
      if (it.sk === '#meta') { c.ver = it.ver; continue; }
      if (it.sk.includes('~')) continue;
      let d = it.d;
      for (let i = 1; i < (it.n || 1); i++) d += byKey.get(`${it.sk}~${i}`).d;
      if (it.n > 1) c.parts.set(it.sk, it.n);
      const [t, rid] = it.sk.split('#');
      cols[t] = cols[t] || new Set(db.prepare(`PRAGMA table_info("${t}")`).all().map(x => x.name));
      if (!cols[t].size) continue; // tabela que não existe mais
      const obj = dec(d);
      // bytes guardados à parte (B#): entra vazio, fill() traz quando precisar
      if (t === 'media' && obj.data && obj.data.$blob !== undefined) { c.blobs.set(it.sk, { id: obj.id, n: obj.data.$blob }); obj.data = Buffer.alloc(0); }
      const row = Object.entries(obj).filter(([k]) => cols[t].has(k));
      db.prepare(`INSERT INTO "${t}" (rowid${row.map(([k]) => `, "${k}"`).join('')}) VALUES (?${', ?'.repeat(row.length)})`).run(+rid, ...row.map(([, v]) => v));
    }
  })();
  db.pragma('foreign_keys = ON');
  watch(db); // só agora: carregar não conta como mudança
  c.dir = dirKeys(db);
  return c;
}

/* ---------- cache por Lambda (enquanto ela fica ligada) ---------- */
const cache = new Map(), MAX_CACHE = 20;
const locks = new Map();
async function lock(uid) {
  const prev = locks.get(uid) || Promise.resolve(); let release;
  const next = new Promise(r => { release = r; });
  locks.set(uid, prev.then(() => next));
  await prev;
  return () => { release(); if (locks.get(uid) === next) locks.delete(uid); };
}

// abre o banco da pessoa dona desta requisição (ou um em branco: cadastro, rotas públicas)
async function begin(req) {
  const h = req.get('authorization') || '', bearer = h.startsWith('Bearer ') ? h.slice(7).trim() : (req.get('x-api-key') || '').trim();
  const b = req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body) ? req.body : {};
  const inner = live.get(req.get('x-forja-ctx') || '');
  if (inner) { inner.depth++; return inner; }
  let uid = null;
  if (bearer) uid = await lookup('T#' + hash(bearer));
  else if (typeof b.token === 'string' && b.token) uid = await lookup('T#' + hash(b.token));
  else if (typeof b.email === 'string' && b.email) uid = await lookup('E#' + b.email.trim().toLowerCase());
  else if (req.forjaMedia) uid = await lookup('M#' + req.forjaMedia);
  return openUser(uid);
}
// requisições em andamento: a IA chama a própria API (essenciais.js) com o cabeçalho x-forja-ctx e
// reaproveita o banco já aberto, em vez de esperar a trava que a chamada do assistente está segurando
const live = new Map();
async function openUser(uid) {
  if (!uid) return { ...blank(), release: () => { } };
  const release = await lock(uid);
  try {
    const meta = (await doc.send(new GetCommand({ TableName: TABLE, Key: { pk: 'U#' + uid, sk: '#meta' }, ConsistentRead: true }))).Item;
    let c = cache.get(uid);
    if (!c || !meta || c.ver !== meta.ver) c = await load(uid);
    cache.delete(uid); cache.set(uid, c);
    if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value);
    c.release = release; c.depth = 0;
    c.key = crypto.randomBytes(16).toString('hex'); live.set(c.key, c);
    return c;
  } catch (e) { release(); throw e; }
}

// traz do DynamoDB os bytes das imagens/anexos pedidos (só os que ainda não estão na memória)
async function fill(c, ids) {
  if (!c || !c.uid) return;
  for (const id of new Set(ids.map(String))) {
    const r = c.db.prepare('SELECT rowid, length(data) len FROM media WHERE id = ?').get(id);
    const b = r && !r.len && c.blobs.get(`media#${r.rowid}`);
    if (!b || !b.n) continue;
    const items = []; let start;
    do {
      const q = await doc.send(new QueryCommand({ TableName: TABLE, KeyConditionExpression: 'pk = :p', ExpressionAttributeValues: { ':p': blobPk(c.uid, b.id) }, ConsistentRead: true, ExclusiveStartKey: start }));
      items.push(...q.Items); start = q.LastEvaluatedKey;
    } while (start);
    items.sort((x, y) => x.sk.slice(1) - y.sk.slice(1));
    // não conta como mudança: some do registro tudo o que este UPDATE anotou
    const mark = c.db.prepare('SELECT coalesce(max(rowid), 0) FROM _ch').pluck().get();
    c.db.prepare('UPDATE media SET data = ? WHERE rowid = ?').run(Buffer.from(items.map(i => i.d).join(''), 'base64'), r.rowid);
    c.db.prepare('DELETE FROM _ch WHERE rowid > ?').run(mark);
  }
}

/* ---------- gravação ---------- */
function partsOf(sk, d) {
  const out = [];
  for (let i = 0; i < d.length || i === 0; i += PART) out.push(d.slice(i, i + PART));
  return out.map((p, i) => ({ sk: i ? `${sk}~${i}` : sk, d: p, n: out.length }));
}
async function commit(c) {
  const db = c.db, ch = db.prepare('SELECT DISTINCT t, r FROM _ch').all();
  if (!ch.length) return;
  if (!c.uid) { c.uid = db.prepare('SELECT id FROM users LIMIT 1').pluck().get(); if (!c.uid) { db.exec('DELETE FROM _ch'); return; } c.isNew = true; }
  const pk = 'U#' + c.uid, puts = [], dels = [], parts = new Map(c.parts), blobs = new Map(c.blobs);
  const dropBlob = b => { for (let i = 0; i < b.n; i++) dels.push({ pk: blobPk(c.uid, b.id), sk: '#' + i }); };
  for (const { t, r } of ch) {
    const sk = `${t}#${r}`, before = parts.get(sk) || 1;
    let row = db.prepare(`SELECT * FROM "${t}" WHERE rowid = ?`).get(r);
    if (t === 'media') {
      const old = blobs.get(sk);
      if (row && row.data.length) { // bytes novos: grava à parte
        const ps = partsOf('#', row.data.toString('base64'));
        if (old && old.id === row.id) { for (let i = ps.length; i < old.n; i++) dels.push({ pk: blobPk(c.uid, old.id), sk: '#' + i }); }
        else if (old) dropBlob(old);
        ps.forEach((p, i) => puts.push({ pk: blobPk(c.uid, row.id), sk: '#' + i, d: p.d }));
        blobs.set(sk, { id: row.id, n: ps.length });
      } else if (row && old && old.id !== row.id) { dropBlob(old); blobs.delete(sk); }
      else if (!row && old) { dropBlob(old); blobs.delete(sk); }
      if (row) row = { ...row, data: { $blob: (blobs.get(sk) || { n: 0 }).n } };
    }
    if (row) {
      const ps = partsOf(sk, enc(row));
      for (const p of ps) puts.push({ pk, sk: p.sk, d: p.d, ...(ps.length > 1 && p.sk === sk ? { n: ps.length } : {}) });
      for (let i = ps.length; i < before; i++) dels.push({ pk, sk: `${sk}~${i}` });
      ps.length > 1 ? parts.set(sk, ps.length) : parts.delete(sk);
    } else {
      dels.push({ pk, sk });
      for (let i = 1; i < before; i++) dels.push({ pk, sk: `${sk}~${i}` });
      parts.delete(sk);
    }
  }
  const dir = dirKeys(db), newDir = [...dir].filter(k => !c.dir.has(k)), oldDir = [...c.dir].filter(k => !dir.has(k));
  const ver = (c.ver || 0) + 1;
  const meta = c.isNew
    ? { Put: { TableName: TABLE, Item: { pk, sk: '#meta', ver }, ConditionExpression: 'attribute_not_exists(pk)' } }
    : { Update: { TableName: TABLE, Key: { pk, sk: '#meta' }, UpdateExpression: 'SET ver = :n', ConditionExpression: 'ver = :v', ExpressionAttributeValues: { ':n': ver, ':v': c.ver } } };
  const dirPut = k => ({ Put: { TableName: TABLE, Item: { pk: k, sk: '#', uid: c.uid }, ConditionExpression: 'attribute_not_exists(pk) OR uid = :u', ExpressionAttributeValues: { ':u': c.uid } } });
  const dirDel = k => ({ Delete: { TableName: TABLE, Key: { pk: k, sk: '#' } } });
  const ops = [meta, ...newDir.map(dirPut), ...oldDir.map(dirDel), ...puts.map(Item => ({ Put: { TableName: TABLE, Item } })), ...dels.map(Key => ({ Delete: { TableName: TABLE, Key } }))];
  const size = puts.reduce((n, p) => n + p.d.length + 200, 0);
  try {
    if (ops.length <= 100 && size < 3.5e6) await doc.send(new TransactWriteCommand({ TransactItems: ops }));
    else await bulk(c, meta, newDir, oldDir, puts, dels);
  } catch (e) {
    if (e.name === 'TransactionCanceledException') {
      const reasons = e.CancellationReasons || [];
      if (reasons[0] && reasons[0].Code === 'ConditionalCheckFailed') throw new Conflict();
      if (reasons.some(x => x && x.Code === 'TransactionConflict')) throw new Conflict(); // outra gravação no mesmo instante
      const i = reasons.findIndex(x => x && x.Code === 'ConditionalCheckFailed');
      if (i > 0 && i <= newDir.length) throw new HttpError(409, 'email_taken', 'Este e-mail já tem uma conta');
    }
    if (e.name === 'ConditionalCheckFailedException') throw new Conflict();
    throw e;
  }
  c.ver = ver; c.dir = dir; c.parts = parts; c.blobs = blobs; c.isNew = false;
  db.exec('DELETE FROM _ch');
  cache.set(c.uid, c);
}
// muitas linhas de uma vez (dados de exemplo, importar backup, apagar tudo): reserva a versão e grava em lotes
async function bulk(c, meta, newDir, oldDir, puts, dels) {
  await doc.send(meta.Put ? new (require('@aws-sdk/lib-dynamodb').PutCommand)(meta.Put) : new UpdateCommand(meta.Update));
  for (const k of newDir) await doc.send(new TransactWriteCommand({ TransactItems: [{ Put: { TableName: TABLE, Item: { pk: k, sk: '#', uid: c.uid }, ConditionExpression: 'attribute_not_exists(pk) OR uid = :u', ExpressionAttributeValues: { ':u': c.uid } } }] }));
  const reqs = [...puts.map(Item => ({ PutRequest: { Item } })), ...dels.map(Key => ({ DeleteRequest: { Key } })), ...oldDir.map(k => ({ DeleteRequest: { Key: { pk: k, sk: '#' } } }))];
  for (let i = 0; i < reqs.length; i += 25) {
    let batch = reqs.slice(i, i + 25), tries = 0;
    while (batch.length) {
      const r = await doc.send(new BatchWriteCommand({ RequestItems: { [TABLE]: batch } }));
      batch = (r.UnprocessedItems && r.UnprocessedItems[TABLE]) || [];
      if (batch.length) await new Promise(ok => setTimeout(ok, Math.min(2000, 100 * 2 ** tries++)));
    }
  }
}
// a requisição falhou depois de mudar algo: joga fora a cópia em memória (a próxima recarrega)
function abort(c) {
  if (!c) return;
  try { if (c.uid && c.db.prepare('SELECT 1 FROM _ch LIMIT 1').get()) cache.delete(c.uid); } catch { if (c.uid) cache.delete(c.uid); }
}
const end = c => {
  if (!c) return;
  if (c.depth) { c.depth--; return; } // chamada interna: quem abriu é que fecha
  if (c.key) live.delete(c.key);
  if (c.release) c.release();
};

// GET /media/:id de uma imagem, pelo caminho curto: dono pelo diretório (M#) e bytes direto das partes (B#),
// sem trava e sem carregar os dados da pessoa. Uma tela com 15 fotos abria 15 Lambdas, cada uma lendo tudo:
// estourava a cota de leitura e o tempo do API Gateway, e as fotos quebravam. Só serve o que tem cara de
// imagem (PNG, JPEG, GIF, WebP); o resto (anexos com nome, imagens antigas guardadas na linha) volta null
// e segue o caminho normal.
function sniff(b) {
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 6 && b.toString('latin1', 0, 4) === 'GIF8') return 'image/gif';
  if (b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}
async function mediaFast(id) {
  if (!/^[0-9a-f]{32}$/.test(String(id))) return null;
  const uid = await lookup('M#' + id); if (!uid) return null;
  const items = []; let start;
  do {
    const q = await doc.send(new QueryCommand({ TableName: TABLE, KeyConditionExpression: 'pk = :p', ExpressionAttributeValues: { ':p': blobPk(uid, id) }, ConsistentRead: true, ExclusiveStartKey: start })); // leitura forte: uma foto recém-enviada não sai pela metade
    items.push(...q.Items); start = q.LastEvaluatedKey;
  } while (start);
  if (!items.length) return null;
  items.sort((x, y) => x.sk.slice(1) - y.sk.slice(1));
  if (items.some((it, i) => it.sk !== '#' + i)) return null; // faltou uma parte: o caminho normal decide
  const data = Buffer.from(items.map(i => i.d).join(''), 'base64'), mime = sniff(data);
  return mime ? { mime, data } : null;
}

module.exports = { begin, openUser, commit, abort, end, fill, mediaFast, Conflict, TABLE };
