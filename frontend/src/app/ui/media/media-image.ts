import { Component, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { MediaQueue } from './media-queue';

/** A Lambda às vezes recusa ou demora uma foto, e o navegador não tenta de novo sozinho. */
const RETRY_MS = [1500, 4000, 9000];

/** Foto guardada no servidor (/media/…): entra na fila, tenta de novo se falhar e, no fim, oferece o "Tentar de novo". */
@Component({
  selector: 'sigo-media-image',
  template: `
    <img [attr.src]="shown() || null" [alt]="alt()" [class.img-ok]="loaded()" [class.img-fail]="failed()" (load)="finish(true)" (error)="retryLater()">
    @if (failed()) { <div class="img-err"><span>A imagem não carregou.</span><button class="btn sm" (click)="retry($event)">Tentar de novo</button></div> }`,
})
export class MediaImage {
  readonly url = input.required<string>();
  readonly alt = input('');
  /** carregou, ou desistiu depois das tentativas */
  readonly settled = output<boolean>();
  protected readonly shown = signal('');
  protected readonly loaded = signal(false);
  protected readonly failed = signal(false);
  private readonly queue = inject(MediaQueue);
  private leaveQueue = () => {};
  private attempts = 0;
  private timer = 0;

  constructor() {
    effect(() => { const url = this.url(); untracked(() => this.start(url)); });
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  private start(url: string): void {
    this.stop();
    this.attempts = 0;
    this.shown.set('');
    this.loaded.set(false);
    this.failed.set(false);
    this.leaveQueue = this.queue.enter(() => this.shown.set(url));
  }
  private stop(): void { clearTimeout(this.timer); this.leaveQueue(); }
  /** ?r= no endereço para o navegador não reaproveitar a resposta ruim. */
  private fetchAgain(mark: number): void { this.shown.set(`${this.url()}${this.url().includes('?') ? '&' : '?'}r=${mark}`); }

  protected retryLater(): void {
    this.leaveQueue();
    if (this.attempts === RETRY_MS.length) return this.finish(false);
    this.timer = window.setTimeout(() => this.fetchAgain(this.attempts), RETRY_MS[this.attempts++]);
  }
  protected finish(loaded: boolean): void {
    this.leaveQueue();
    this.loaded.set(loaded);
    this.failed.set(!loaded);
    this.settled.emit(loaded);
  }
  protected retry(event: Event): void {
    event.stopPropagation();
    this.attempts = 0;
    this.failed.set(false);
    this.fetchAgain(Date.now());
  }
}
