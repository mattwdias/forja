// Cada rota se descreve: método, caminho, resumo, corpo de exemplo e parâmetros. O catálogo que sai daqui é o
// GET /api, o docs/API.md (scripts/docs.ts) e as rotas do API Gateway (infra/api.ts).
//
//   const route = moduleRoutes('quests');
//   route('GET', '/api/quests/:id', { tag: 'Quests', summary: 'Uma quest.' }, ({ user, params }) => quests.get(user, params.id));
import express, { type NextFunction, type Request, type Response } from 'express';
import { config } from '../config.ts';
import { transaction } from '../db/db.ts';
import { closeDays } from '../game/day-close.ts';
import type { AppId } from '../game/extensions.ts';
import type { User } from '../game/user.ts';
import { effectsOf, startXp, type XpContext } from '../game/xp.ts';
import { HttpError } from '../lib/errors.ts';
import { langFromHeader, runInLang } from '../lib/lang.ts';
import { authenticate } from './session.ts';
import { INNER_PROOF, INNER_PROOF_HEADER, withStore } from './store.ts';

export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
type ParamNames<Path> = Path extends `${string}:${infer Name}/${infer Rest}` ? Name | ParamNames<Rest> : Path extends `${string}:${infer Name}` ? Name : never;

export interface RouteInfo {
  tag: string;
  summary: string;
  /** false = não precisa de token */
  auth?: boolean;
  /** Rota que espera algo de fora (IA, YouTube, e-mail): não roda numa transação só nem se repete em conflito. */
  async?: boolean;
  status?: number;
  query?: Record<string, string>;
  /** corpo de exemplo, para o catálogo */
  body?: unknown;
  /** os outros apps do ecossistema que podem chamar com o token deles; sem isso, só o Sigo (e os tokens de API) */
  apps?: AppId[];
  /** aceita corpo binário até este tamanho (upload de arquivo) */
  raw?: string;
}
export interface CatalogRoute extends RouteInfo { method: Method; path: string; auth: boolean; module?: string }

interface BaseCall<Path> {
  req: Request;
  res: Response;
  /** o corpo como chegou: leia os campos com read() (validate.ts) */
  body: Record<string, unknown>;
  params: Record<ParamNames<Path>, string>;
  query: Record<string, string | undefined>;
}
interface UserCall<Path> extends BaseCall<Path> { user: User; xp: XpContext }

export const CATALOG: CatalogRoute[] = [];
export const router = express.Router();

/** As rotas de um módulo. O nome aparece no catálogo e nos logs, e decide a Lambda que atende (infra/api.ts). */
export function moduleRoutes(module?: string) {
  function route<const Path extends string>(method: Method, path: Path, info: RouteInfo & { auth: false }, handler: (call: BaseCall<Path>) => unknown): void;
  function route<const Path extends string>(method: Method, path: Path, info: RouteInfo & { auth?: true }, handler: (call: UserCall<Path>) => unknown): void;
  function route(method: Method, path: string, info: RouteInfo, handler: (call: never) => unknown): void {
    const entry: CatalogRoute = { method, path, auth: true, ...(module ? { module } : {}), ...info };
    CATALOG.push(entry);
    const register = router[method.toLowerCase() as Lowercase<Method>].bind(router);
    const serve = serveRoute(entry, handler as (call: BaseCall<string>) => unknown);
    if (info.raw) register(path, express.raw({ type: () => true, limit: info.raw }), serve);
    else register(path, serve);
  }
  return route;
}

/** Abre o banco da pessoa, confere o token, fecha os dias que passaram, chama a rota e grava. */
const serveRoute = (entry: CatalogRoute, handler: (call: BaseCall<string> & { user?: User; xp?: XpContext }) => unknown) =>
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (config.logRequests) logWhenDone(entry, req, res);
    const lang = langFromHeader(req.get('x-lang'));
    try {
      const answer = await runInLang(lang, () => withStore(req, async () => {
        const call: Parameters<typeof handler>[0] = { req, res, body: req.body || {}, params: req.params, query: req.query as Record<string, string | undefined> };
        if (entry.auth) {
          call.user = authenticate(req);
          requireReach(entry, call.user, req);
          closeDays(call.user);
          call.xp = startXp(call.user);
        }
        const result = (entry.async ? await handler(call) : transaction(() => handler(call))) ?? { ok: true };
        if (res.headersSent) return null; // a rota já respondeu (streaming)
        return entry.method === 'GET' || !call.xp ? result : { data: result, effects: effectsOf(call.xp) };
      }, entry.async ? 0 : 4)); // na AWS, conflito com outra aba: repete (só rotas síncronas)
      if (answer && !res.headersSent) res.status(entry.status ?? 200).json(answer);
    } catch (error) { next(error); }
  };

/** O token de outro app só alcança as rotas marcadas para ele: o Companion conversa, mas não lê o cofre nem troca a senha. */
function requireReach({ apps }: CatalogRoute, { token }: User, req: Request): void {
  if (token?.kind !== 'app' || apps?.includes(token.name as AppId) || req.get(INNER_PROOF_HEADER) === INNER_PROOF) return;
  throw new HttpError(403, 'app_not_allowed', `The "${token.name}" app cannot use this route.`);
}

// [finance] POST /api/finance/entries 201 84ms
function logWhenDone(entry: CatalogRoute, req: Request, res: Response): void {
  const start = Date.now();
  res.on('finish', () => console.log(`[${entry.module ?? 'api'}] ${entry.method} ${req.originalUrl.split('?')[0]} ${res.statusCode} ${Date.now() - start}ms`));
}
