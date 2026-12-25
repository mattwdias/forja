import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { BASE_PATH } from '../core/base-path';

/** Espera antes de cada nova tentativa. A última se repete até a conexão voltar. */
const RETRY_MS = [2_000, 4_000, 8_000, 15_000, 30_000];
const CHECK_TIMEOUT_MS = 8_000;
/** Caiu de novo antes disto? A espera continua de onde parou, para nunca virar uma tentativa atrás da outra. */
const STABLE_MS = 60_000;
/** Tempo mínimo para dar para ver que o toque funcionou. */
const TRYING_MS = 600;

/** O que o `reloadWhenBack` precisa de um `resource()`. */
interface Reloadable { error(): unknown; reload(): boolean }

/**
 * Sabe se o servidor está ao alcance. Quando não está, é o único que tenta de novo sozinho, cada vez com mais espera;
 * as telas não repetem pedidos por conta própria: registram com `whenBack` o que buscar quando a conexão voltar.
 */
@Injectable({ providedIn: 'root' })
export class ConnectionService {
  private readonly down = signal(false);
  readonly lost = this.down.asReadonly();
  /** a pessoa tocou em tentar agora (as tentativas sozinhas não mexem na tela, para nada piscar) */
  readonly trying = signal(false);
  private readonly actions = new Set<() => void>();
  private probe: Promise<boolean> | null = null;
  private attempts = 0;
  private timer = 0;
  private backAt = 0;

  constructor() {
    addEventListener('offline', () => void this.check()); // no computador o servidor pode ser local, então confere
    addEventListener('online', () => { if (this.lost()) void this.check(); });
    document.addEventListener('visibilitychange', () => { if (this.lost() && !document.hidden) void this.check(); });
  }

  /** O ApiService avisa que um pedido não chegou ao servidor. */
  fail(): void {
    if (this.lost()) return;
    if (this.stable()) this.attempts = 0;
    this.down.set(true);
    this.retryLater();
  }

  /** O ApiService avisa que um pedido chegou. Se parecia sem conexão, confere já, a não ser que ela esteja oscilando. */
  reached(): void { if (this.lost() && this.stable()) void this.check(); }

  /** Pergunta ao servidor se ele está no ar. */
  check(): Promise<boolean> { return this.probe ??= this.ask().finally(() => { this.probe = null; }); }

  async tryNow(): Promise<void> {
    this.trying.set(true);
    await Promise.all([this.check(), new Promise(resolve => setTimeout(resolve, TRYING_MS))]);
    this.trying.set(false);
  }

  /** Roda `action` cada vez que a conexão volta, enquanto existir a tela ou o serviço que pediu. Use no construtor. */
  whenBack(action: () => void): void {
    this.actions.add(action);
    inject(DestroyRef).onDestroy(() => this.actions.delete(action));
  }
  reloadWhenBack(...resources: Reloadable[]): void { this.whenBack(() => resources.forEach(item => { if (item.error()) item.reload(); })); }

  private async ask(): Promise<boolean> {
    clearTimeout(this.timer);
    try { await fetch(BASE_PATH + '/api/health', { cache: 'no-store', signal: AbortSignal.timeout(CHECK_TIMEOUT_MS) }); }
    catch {
      if (this.lost()) this.retryLater(); else this.fail();
      return false;
    }
    if (this.lost()) this.back();
    return true;
  }
  private stable(): boolean { return Date.now() - this.backAt > STABLE_MS; }
  private back(): void {
    this.backAt = Date.now();
    this.down.set(false);
    for (const action of [...this.actions]) action();
  }
  /** Com o app em segundo plano não tenta: ele confere quando a pessoa voltar. */
  private retryLater(): void {
    clearTimeout(this.timer);
    if (document.hidden) return;
    this.timer = window.setTimeout(() => void this.check(), RETRY_MS[Math.min(this.attempts++, RETRY_MS.length - 1)]);
  }
}
