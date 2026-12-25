import { Injectable } from '@angular/core';

/** A conta da AWS roda no máximo 10 Lambdas ao mesmo tempo, e cada foto ocupa uma. */
const MAX_LOADING = 4;

/** Fila das fotos guardadas no servidor: poucas por vez, na ordem da tela. */
@Injectable({ providedIn: 'root' })
export class MediaQueue {
  private loading = 0;
  private readonly waiting: (() => void)[] = [];

  /** Chama `start` quando houver vaga. Devolve como desistir ou liberar a vaga. */
  enter(start: () => void): () => void {
    let state: 'waiting' | 'loading' | 'left' = 'waiting';
    const begin = () => { state = 'loading'; this.loading++; start(); };
    const leave = () => {
      if (state === 'loading') { this.loading--; this.next(); }
      if (state === 'waiting') this.waiting.splice(this.waiting.indexOf(begin), 1);
      state = 'left';
    };
    this.waiting.push(begin);
    this.next();
    return leave;
  }
  private next(): void { while (this.loading < MAX_LOADING && this.waiting.length) this.waiting.shift()!(); }
}
