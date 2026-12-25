import { Injectable, computed, signal } from '@angular/core';

export const MOBILE_MAX_WIDTH = 760;

/** Tamanho da janela. `mobile` é o mesmo corte dos estilos (760 px). */
@Injectable({ providedIn: 'root' })
export class Viewport {
  readonly width = signal(innerWidth);
  readonly height = signal(innerHeight);
  readonly mobile = computed(() => this.width() <= MOBILE_MAX_WIDTH);

  constructor() {
    addEventListener('resize', () => { this.width.set(innerWidth); this.height.set(innerHeight); });
  }
}
