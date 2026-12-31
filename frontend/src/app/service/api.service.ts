import { Injectable, inject, signal } from '@angular/core';
import { BASE_PATH } from '../core/base-path';
import { LANGUAGE } from '../core/i18n/language';
import { readLines } from '../core/ndjson';
import { NetworkActivity } from '../core/network-activity';
import { ConnectionService } from './connection.service';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export class ApiError extends Error {
  constructor(message: string, readonly code = '', readonly status = 0) { super(message); }
}

/** O pedido não chegou ao servidor: sem internet, ou servidor fora do ar. O aviso fixo de "sem conexão" já está na tela. */
export class ConnectionError extends ApiError {
  constructor(readonly writing: boolean) { super(writing ? 'Sem conexão: não deu para enviar. Tente de novo quando ela voltar.' : 'Sem conexão com o servidor.', 'offline'); }
}

const TOKEN_KEY = 'forja.token';

/** Única porta para a API REST. O navegador guarda só o token: o resto vem do servidor. */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly activity = inject(NetworkActivity);
  private readonly connection = inject(ConnectionService);
  private readonly tokenSignal = signal(readToken());
  readonly token = this.tokenSignal.asReadonly();

  setToken(token: string | null): void {
    this.tokenSignal.set(token || '');
    try { token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY); } catch { /* navegação privada */ }
  }

  get<T>(path: string): Promise<T> { return this.request<T>('GET', path); }

  /** `quiet`: chamada de fundo (lembretes, tempo dos Shorts), não mostra carregando. */
  async request<T>(method: HttpMethod, path: string, body?: unknown, { quiet = false } = {}): Promise<T> {
    const done = quiet ? null : this.activity.start();
    let response: Response;
    try { response = await this.fetch(method, path, body); }
    finally { done?.(); }
    const json = await response.json().catch(() => ({}));
    if (!response.ok) throw this.failure(response.status, json.error);
    return json as T;
  }

  /** Resposta em pedaços: chama `onLine` a cada linha. Cancelada pelo `signal`, lança o motivo dele. */
  async stream<T>(path: string, body: unknown, onLine: (line: T) => void, signal?: AbortSignal): Promise<void> {
    const response = await this.fetch('POST', path, body, {}, signal);
    if (!response.ok || !response.body) throw this.failure(response.status, (await response.json().catch(() => ({}))).error);
    await readLines(response.body, onLine);
  }

  /** Manda um arquivo como está (o nome vai num cabeçalho). */
  async upload<T>(path: string, file: File, mime: string): Promise<T> {
    const response = await this.fetch('POST', path, file, { 'content-type': mime, 'x-filename': encodeURIComponent(file.name || 'arquivo') });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) throw this.failure(response.status, json.error);
    return (json as { data: T }).data;
  }

  private async fetch(method: HttpMethod, path: string, body?: unknown, extraHeaders: Record<string, string> = {}, signal?: AbortSignal): Promise<Response> {
    const headers: Record<string, string> = { 'content-type': 'application/json', 'x-lang': LANGUAGE, ...extraHeaders };
    if (this.token()) headers['authorization'] = 'Bearer ' + this.token();
    let response: Response;
    try { response = await fetch(BASE_PATH + path, { method, headers, signal, body: body == null ? undefined : body instanceof Blob ? body : JSON.stringify(body) }); }
    catch { signal?.throwIfAborted(); this.connection.fail(); throw new ConnectionError(method !== 'GET'); }
    this.connection.reached();
    return response;
  }

  private failure(status: number, error?: { message?: string; code?: string }): ApiError {
    // senha errada num formulário de quem já está dentro também é 401, mas a sessão continua valendo
    if (status === 401 && error?.code !== 'invalid_credentials' && this.token()) { this.setToken(null); return new ApiError('Sessão expirada. Entre de novo.', 'session_expired', status); }
    return new ApiError(error?.message ?? `Erro ${status}`, error?.code, status);
  }
}

function readToken(): string { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; } }
