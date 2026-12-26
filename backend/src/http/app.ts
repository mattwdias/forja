// O servidor HTTP: segurança da entrada, rotas da API, arquivos e o site. Roda igual no computador e na Lambda.
import express, { type ErrorRequestHandler, type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import type { IncomingHttpHeaders } from 'node:http';
import path from 'node:path';
import { config } from '../config.ts';
import { HttpError } from '../lib/errors.ts';
import { addressOf, appOrigins } from '../game/extensions.ts';
import '../modules/index.ts';
import { PATHS } from '../paths.ts';
import { serveModelFiles } from '../voice/model-files.ts';
import { serveMedia } from './media.ts';
import { router } from './router.ts';

export const app = express();
app.disable('x-powered-by');
if (config.trustProxy) app.set('trust proxy', config.trustProxy);
if (config.originSecret) app.use(onlyFromCdn(Buffer.from(config.originSecret)));
app.use('/api', allowOtherApps);
app.use(express.json({ limit: '12mb', type: isJsonBody }));
app.use(router);
serveModelFiles(app);
app.get('/media/:id', serveMedia);
// o Companion morava aqui: quem guardou o link ou instalou o app antigo chega ao novo (o que vem depois do # segue junto)
app.get('/companion.html', (_req, res) => res.redirect(addressOf('companion') || './'));
if (fs.existsSync(PATHS.site)) app.use(express.static(PATHS.site, { setHeaders: (res, file) => res.set('Cache-Control', siteCache(path.basename(file))) }));
app.use('/api', (req, res) => void res.status(404).json(errorBody('not_found', `No route ${req.method} ${req.originalUrl}. See GET /api for the full list.`)));
app.use(errorHandler());

/** Com CDN, quem não vem dele (sem o cabeçalho secreto) fica de fora. O /api/health é livre para o monitor. */
function onlyFromCdn(secret: Buffer): RequestHandler {
  return (req, res, next) => {
    const given = Buffer.from(req.get('x-forja-origin') ?? '');
    if (req.path === '/api/health' || (given.length === secret.length && crypto.timingSafeEqual(given, secret))) return next();
    res.status(403).json(errorBody('forbidden', 'Acesso direto não permitido.'));
  };
}

/** Com nome de arquivo no cabeçalho, o corpo é um anexo: um .json enviado no chat não é um pedido. */
function isJsonBody({ headers }: { headers: IncomingHttpHeaders }): boolean {
  return !headers['x-filename'] && /^application\/json\b/i.test(headers['content-type'] ?? '');
}

/** Os outros apps do ecossistema moram em endereços próprios e chamam a API de lá. O navegador pergunta antes (OPTIONS) e guarda a resposta por 2 horas. */
function allowOtherApps(req: Request, res: Response, next: NextFunction): void {
  const origin = req.get('origin');
  if (!origin || !appOrigins.has(origin)) return next();
  res.vary('Origin').set('Access-Control-Allow-Origin', origin);
  if (req.method !== 'OPTIONS') return next();
  res.set({ 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'authorization, content-type, x-filename, x-lang', 'Access-Control-Max-Age': '7200' }).status(200).end();
}

/** O que tem hash no nome nunca muda; páginas, service worker e workers de voz são conferidos a cada abertura (as mesmas regras do infra/deploy.sh). */
function siteCache(file: string): string {
  if (/^(main|styles|chunk)-/.test(file)) return 'public, max-age=31536000, immutable';
  return /\.(html|js)$/.test(file) ? 'no-cache' : 'public, max-age=3600';
}

function errorBody(code: string, message: string, details?: unknown) {
  return { error: { code, message, details } };
}
function errorHandler(): ErrorRequestHandler {
  return (error, _req, res, _next) => {
    const isOurs = error instanceof HttpError;
    if (res.headersSent) { // o streaming já começou
      if (!isOurs) console.error(error);
      return void res.end();
    }
    if (isOurs) return void res.status(error.status).json(errorBody(error.code, error.message, error.details));
    if (error.type === 'entity.parse.failed') return void res.status(400).json(errorBody('invalid_json', 'Body is not valid JSON'));
    if (error.type === 'entity.too.large') return void res.status(413).json(errorBody('too_large', 'Body too large (limit 12 MB)'));
    console.error(error);
    res.status(500).json(errorBody('internal_error', error.message));
  };
}
