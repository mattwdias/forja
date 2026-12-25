// Servidor HTTP: Express + catálogo de rotas autodescritivo (GET /api).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const { db, MODE, als } = require('./db');
const { langOf, runLang } = require('./lang');
const E = require('./engine');
const { HttpError } = require('./util');

const app = express();
app.disable('x-powered-by');
// na AWS o IP real vem em X-Forwarded-For; FORJA_TRUST_PROXY = quantos proxies confiar (2 com o CloudFront, 1 sem ele)
if (process.env.FORJA_TRUST_PROXY) app.set('trust proxy', +process.env.FORJA_TRUST_PROXY || process.env.FORJA_TRUST_PROXY);
// na AWS com CDN (FORJA_VIA_CDN=1) só o CloudFront pode falar com o servidor: ele manda este cabeçalho secreto (o /api/health fica livre para o monitor).
// Sem CDN o próprio API Gateway é a porta de entrada e o site vem dele, então o cabeçalho não é exigido.
if (process.env.FORJA_ORIGIN_SECRET && process.env.FORJA_VIA_CDN === '1') {
  const want = Buffer.from(process.env.FORJA_ORIGIN_SECRET);
  app.use((req, res, next) => {
    if (req.path === '/api/health') return next();
    const got = Buffer.from(String(req.get('x-forja-origin') || ''));
    if (got.length === want.length && crypto.timingSafeEqual(got, want)) return next();
    res.status(403).json({ error: { code: 'forbidden', message: 'Acesso direto não permitido.' } });
  });
}
app.use(express.json({ limit: '12mb' }));

/* ---------------- tokens ---------------- */
const SESSION_DAYS = 30;
const hashToken = t => crypto.createHash('sha256').update(t).digest('hex');
function issueToken(userId, kind = 'session', name = 'session') {
  const token = 'fj_' + crypto.randomBytes(24).toString('base64url');
  const now = Date.now(), id = crypto.randomBytes(8).toString('hex');
  const expires = kind === 'session' ? now + SESSION_DAYS * 864e5 : null;
  db.prepare('INSERT INTO api_tokens (id,user_id,token_hash,name,kind,created_at,expires_at) VALUES (?,?,?,?,?,?,?)').run(id, userId, hashToken(token), name, kind, now, expires);
  return { id, token, token_type: 'Bearer', kind, name, expires_at: expires ? new Date(expires).toISOString() : null };
}
function authenticate(req) {
  const h = req.get('authorization') || '';
  const token = h.startsWith('Bearer ') ? h.slice(7).trim() : (req.get('x-api-key') || '').trim();
  if (!token) throw new HttpError(401, 'unauthorized', 'Missing token. Send "Authorization: Bearer <token>" (get one at POST /api/auth/login).');
  const row = db.prepare('SELECT * FROM api_tokens WHERE token_hash = ?').get(hashToken(token));
  if (!row || (row.expires_at && row.expires_at < Date.now())) throw new HttpError(401, 'unauthorized', 'Invalid or expired token. Log in again at POST /api/auth/login.');
  db.prepare('UPDATE api_tokens SET last_used_at = ? WHERE id = ?').run(Date.now(), row.id);
  const u = E.loadUser(row.user_id);
  if (!u) throw new HttpError(401, 'unauthorized', 'User no longer exists');
  u.token = row;
  return u;
}

/* ---------------- banco por requisição (modo dynamo) ---------------- */
const STORE = MODE === 'dynamo' ? require('./store-dynamo') : null;
async function withStore(req, fn, retries = 0) {
  if (!STORE) return fn();
  for (let attempt = 0; ; attempt++) {
    const c = await STORE.begin(req);
    try { return await als.run(c, async () => { const out = await fn(); await STORE.commit(c); return out; }); }
    catch (e) {
      STORE.abort(c);
      if (e instanceof STORE.Conflict && attempt < retries) { await new Promise(r => setTimeout(r, 40 + Math.random() * 160 * (attempt + 1))); continue; }
      throw e;
    }
    finally { STORE.end(c); }
  }
}

// grava agora o que a requisição já mudou (na AWS); no modo arquivo já está gravado
async function saveNow() { const c = STORE && als.getStore(); if (c) await STORE.commit(c); }
// na AWS, media.data chega vazio e os bytes vêm sob demanda: chame antes de ler media.data (no modo arquivo não faz nada)
async function loadMedia(ids) { const c = STORE && als.getStore(); if (c && Array.isArray(ids) && ids.length) await STORE.fill(c, ids); }

/* ---------------- catálogo de rotas ---------------- */
// Cada rota se descreve: método, caminho, resumo, corpo de exemplo e parâmetros.
// GET /api devolve esse catálogo, e scripts/docs.js gera o API.md com curls a partir dele.
const CATALOG = [];
// uma linha por chamada: sempre na AWS (CloudWatch), e no local com FORJA_LOG=1
const LOG = !!process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.FORJA_LOG === '1';
const router = express.Router();
function route(method, pathStr, meta, handler) {
  meta = { auth: true, ...meta };
  CATALOG.push({ method, path: pathStr, ...meta });
  const mw = meta.raw ? [express.raw({ type: () => true, limit: meta.raw })] : []; // corpo binário (upload de arquivo)
  router[method.toLowerCase()](pathStr, ...mw, async (req, res, next) => {
    const t0 = Date.now();
    if (LOG) res.on('finish', () => console.log(`[${meta.module || 'api'}] ${method} ${req.originalUrl.split('?')[0]} ${res.statusCode} ${Date.now() - t0}ms`));
    try {
      // na AWS, abre o banco da pessoa e grava no fim; conflito com outra aba: repete (só rotas síncronas)
      const out = await runLang(langOf(req), () => withStore(req, async () => {
        let u = null, ctx = null;
        if (meta.auth) { u = authenticate(req); u.lang = langOf(req); E.closeDays(u); ctx = E.ctxFor(u); }
        const args = { req, res, u, ctx, body: req.body || {}, params: req.params, query: req.query };
        const result = meta.async ? await handler(args) : db.transaction(() => handler(args))();
        if (res.headersSent) return null;
        const status = meta.status || 200;
        if (method === 'GET' || !ctx) return [status, result ?? { ok: true }];
        return [status, { data: result ?? { ok: true }, effects: E.effects(ctx) }];
      }, meta.async ? 0 : 4));
      if (out && !res.headersSent) res.status(out[0]).json(out[1]);
    } catch (e) { next(e); }
  });
}

const MODULES = ['auth', 'core', 'profile', 'dashboard', 'checklist', 'diary', 'quests', 'vices', 'routine', 'challenges', 'channelings', 'egos', 'calendar', 'workouts', 'finance', 'goals', 'vision-board', 'videos', 'notes', 'assistant', 'personas', 'voice'];
// route() com o nome do módulo: aparece no catálogo (GET /api) e nos logs ([finance] POST /api/finance/entries 201 84ms)
const moduleRoute = mod => (method, p, meta, handler) => route(method, p, { module: mod, ...meta }, handler);

module.exports = { app, router, route, moduleRoute, langOf, CATALOG, issueToken, hashToken, MODULES, withStore, saveNow, loadMedia };

/* ---------------- rotas ---------------- */
// um módulo por tela (backend/server/modules/<nome>.js). O nome é o mesmo da tela (#/<nome>), do prefixo da API e dos logs.
for (const m of MODULES) require('./modules/' + m);

route('GET', '/api', { auth: false, tag: 'Meta', summary: 'Catálogo de todas as rotas da API, com corpo de exemplo. Comece por aqui.' }, () => ({
  name: 'Sigo API', version: '1.0',
  auth: 'POST /api/auth/login (ou /register) devolve um token. Envie em todas as outras rotas: "Authorization: Bearer <token>". Para agentes, crie um token sem validade em POST /api/auth/tokens.',
  conventions: {
    dates: 'Dias no formato YYYY-MM-DD, sempre no fuso do usuário (settings.timezone). Horários HH:MM.',
    responses: 'GET devolve o recurso direto. POST/PUT/PATCH/DELETE devolvem { data, effects }: effects diz quanto XP entrou ou saiu, medalhas novas e se subiu de nível.',
    errors: '{ error: { code, message } } com o status HTTP certo (400 validação, 401 token, 404 não encontrado, 409 conflito).',
    ids: 'Ids são strings opacas. Use os valores devolvidos pelas rotas de listagem.',
  },
  endpoints: CATALOG.map(r => ({ method: r.method, path: r.path, tag: r.tag, summary: r.summary, auth: r.auth, query: r.query, body: r.body })),
}));
route('GET', '/api/health', { auth: false, tag: 'Meta', summary: 'Verifica se o servidor está no ar.' }, () => ({ ok: true, time: new Date().toISOString() }));

app.use(router);

// arquivos dos modelos de voz (baixados uma vez e servidos daqui)
require('./voz/arquivos').mount(app);

// imagens enviadas (avatar, fundo, vision board): id aleatório e impossível de adivinhar
app.get('/media/:id', async (req, res, next) => {
  req.forjaMedia = req.params.id;
  // erro ou resposta vazia não pode ficar no cache do navegador (o "immutable" de um ano vale só para os bytes certos)
  const fail = (status, e) => { if (e) console.error('media', req.params.id, e.name || e.message); res.set('Cache-Control', 'no-store').status(status).end(); };
  if (STORE && STORE.mediaFast && !req.query.download) {
    try { const f = await STORE.mediaFast(req.params.id); if (f) return res.set('Content-Type', f.mime).set('Cache-Control', 'private, max-age=31536000, immutable').send(f.data); }
    catch (e) { console.error('media rápido', req.params.id, e.name || e.message); } // segue pelo caminho normal
  }
  let m; try { m = await withStore(req, async () => { await loadMedia([req.params.id]); return db.prepare('SELECT mime, data, name FROM media WHERE id = ?').get(req.params.id); }); } catch (e) { return fail(503, e); }
  if (!m) return fail(404);
  if (!m.data || !m.data.length) return fail(503, new Error('bytes vazios'));
  if (m.name) res.set('Content-Disposition', `${req.query.download ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(m.name)}`);
  if ((!/^(image|audio|video)\//.test(m.mime) && m.mime !== 'application/pdf') || /svg|xml|html/.test(m.mime)) res.set('X-Content-Type-Options', 'nosniff').set('Content-Security-Policy', "sandbox; default-src 'none'");
  res.set('Content-Type', m.mime).set('Cache-Control', 'private, max-age=31536000, immutable').send(m.data);
});

// o site: frontend/dist no computador; na Lambda vai junto no pacote, em backend/site (infra/deploy.sh)
const SITE = [path.join(__dirname, '..', 'site'), path.join(__dirname, '..', '..', 'frontend', 'dist')].find(d => fs.existsSync(d));
// o que tem hash no nome nunca muda; páginas, service worker e workers de voz são conferidos a cada abertura (as mesmas regras do infra/deploy.sh)
const siteCache = f => /^(main|styles|chunk)-/.test(f) ? 'public, max-age=31536000, immutable' : /\.(html|js)$/.test(f) ? 'no-cache' : 'public, max-age=3600';
if (SITE) app.use(express.static(SITE, { index: 'index.html', setHeaders: (res, f) => { res.set('Cache-Control', siteCache(path.basename(f))); } }));
app.use('/api', (req, res) => res.status(404).json({ error: { code: 'not_found', message: `No route ${req.method} ${req.originalUrl}. See GET /api for the full list.` } }));

app.use((err, req, res, next) => {
  if (res.headersSent) { if (!(err instanceof HttpError)) console.error(err); return res.end(); } // streaming já começou
  if (err instanceof HttpError) return res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: { code: 'invalid_json', message: 'Body is not valid JSON' } });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: { code: 'too_large', message: 'Body too large (limit 12 MB)' } });
  console.error(err);
  res.status(500).json({ error: { code: 'internal_error', message: err.message } });
});
