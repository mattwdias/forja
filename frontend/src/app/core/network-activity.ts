import { Injectable } from '@angular/core';

/** Mostra que o app está esperando o servidor: barra no topo e um spinner no botão que a pessoa acabou de tocar. */
@Injectable({ providedIn: 'root' })
export class NetworkActivity {
  private running = 0;
  private timer = 0;
  private lastTap: { element: Element; at: number } | null = null;

  constructor() {
    document.addEventListener('click', event => this.remember((event.target as Element).closest('button, label, a.btn, a.chip')), true);
    document.addEventListener('change', event => {
      const field = event.target as HTMLInputElement;
      if (field.type === 'file') this.remember(field.closest('label'));
    }, true);
  }

  /** Começa a contar uma chamada. Devolve a função que a encerra. */
  start(): () => void {
    const button = this.claimTap();
    button?.classList.add('is-loading');
    button?.setAttribute('aria-busy', 'true');
    if (++this.running === 1) this.timer = window.setTimeout(() => document.body.classList.add('net-busy'), 120);
    let ended = false;
    return () => {
      if (ended) return;
      ended = true;
      button?.classList.remove('is-loading');
      button?.removeAttribute('aria-busy');
      if (--this.running > 0) return;
      clearTimeout(this.timer);
      document.body.classList.remove('net-busy');
    };
  }

  private remember(element: Element | null): void { this.lastTap = element && { element, at: performance.now() }; }

  /** O toque vale para a primeira chamada logo depois dele, menos em chaves e seletores. */
  private claimTap(): Element | null {
    const tap = this.lastTap;
    this.lastTap = null;
    const fresh = tap && performance.now() - tap.at < 800 && tap.element.isConnected && !tap.element.matches('.switch, .seg button');
    return fresh ? tap.element : null;
  }
}
