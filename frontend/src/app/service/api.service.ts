import { Injectable, inject, signal } from '@angular/core';
import { LANGUAGE } from '../core/i18n/language';
import { NetworkActivity } from '../core/network-activity';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export class ApiError extends Error {
  constructor(message: string, readonly code = '', readonly status = 0) { super(message); }
}

/** Prefixo do endereço do app: '' no computador e no CDN; '/prod' quando o site vem direto do API Gateway. */
export const BASE_PATH = location.pathname.replace(/\/[^/]*$/, '');
/** Endereço que a API devolve (/media/…) com o prefixo do app; links de fora ficam como estão. */
export const mediaUrl = (url: string | null | undefined) => (url && /^\/(?!\/)/.test(url) ? BASE_PATH + url : url ?? '');

const TOKEN_KEY = 'forja.token';

/** Única porta para a API REST. O navegador guarda só o token: o resto vem do servidor. */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly activity = inject(NetworkActivity);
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

  /** Resposta em pedaços (NDJSON): chama `onLine` a cada linha. */
  async stream<T>(path: string, body: unknown, onLine: (line: T) => void, signal?: AbortSignal): Promise<void> {
    const response = await this.fetch('POST', path, body, signal);
    if (!response.ok || !response.body) throw this.failure(response.status, (await response.json().catch(() => ({}))).error);
    const reader = response.body.getReader(), decoder = new TextDecoder();
    let pending = '';
    for (;;) {
      const { value, done } = await reader.read();
      pending += decoder.decode(value, { stream: !done });
      const parts = pending.split('\n');
      pending = done ? '' : parts.pop()!;
      for (const part of parts) if (part.trim()) onLine(JSON.parse(part) as T);
      if (done) return;
    }
  }

  private async fetch(method: HttpMethod, path: string, body?: unknown, signal?: AbortSignal): Promise<Response> {
    const headers: Record<string, string> = { 'content-type': 'application/json', 'x-lang': LANGUAGE };
    if (this.token()) headers['authorization'] = 'Bearer ' + this.token();
    try { return await fetch(BASE_PATH + path, { method, headers, body: body == null ? undefined : JSON.stringify(body), signal }); }
    catch (error) {
      if (signal?.aborted) throw error;
      throw new ApiError('Sem conexão com o servidor.');
    }
  }

  private failure(status: number, error?: { message?: string; code?: string }): ApiError {
    if (status === 401 && this.token()) { this.setToken(null); return new ApiError('Sessão expirada. Entre de novo.', 'session_expired', status); }
    return new ApiError(error?.message ?? `Erro ${status}`, error?.code, status);
  }
}

function readToken(): string { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; } }
