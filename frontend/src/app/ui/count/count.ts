import { Component, DestroyRef, inject, input, linkedSignal, type OnInit } from '@angular/core';

const DURATION_MS = 900;

/** Número que sobe do zero quando a tela abre; depois só acompanha o valor. */
@Component({ selector: 'sigo-count', template: `<span>{{ shown() }}</span>` })
export class Count implements OnInit {
  readonly value = input.required<number>();
  protected readonly shown = linkedSignal(() => this.value());
  private readonly destroyed = inject(DestroyRef);

  ngOnInit(): void {
    const target = this.value(), start = performance.now();
    if (target <= 0) return;
    let frame = 0;
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / DURATION_MS);
      if (this.value() === target) this.shown.set(Math.round(target * (1 - (1 - progress) ** 3)));
      if (progress < 1 && this.value() === target) frame = requestAnimationFrame(step);
    };
    this.shown.set(0);
    frame = requestAnimationFrame(step);
    this.destroyed.onDestroy(() => cancelAnimationFrame(frame));
  }
}
