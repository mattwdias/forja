import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import type { ViceProgress } from '../../../model/vice-progress';
import { Count } from '../../../ui/count/count';
import { Icon } from '../../../ui/icon/icon';
import { Arc } from '../../../ui/rings/arc';

const CENTER = 150, RADIUS = 118;

/** Anel com os dias limpos até o próximo marco. O relógio embaixo anda de segundo em segundo. */
@Component({
  selector: 'sigo-vice-ring',
  imports: [Count, Icon],
  templateUrl: './vice-ring.html',
  host: { class: 'vc-ring anim', '[style.--C]': 'arc().dash', '[style.--off]': 'arc().offset' },
})
export class ViceRing {
  readonly progress = input.required<ViceProgress>();
  private readonly now = signal(Date.now());
  protected readonly radius = RADIUS;
  protected readonly arc = computed(() => new Arc(RADIUS, this.progress().ratio, 0));
  protected readonly tip = computed(() => this.arc().tip(CENTER));
  protected readonly clock = computed(() => this.progress().clock(this.now()));
  protected readonly ticks = Array.from({ length: 60 }, (_, i) => {
    const angle = i / 60 * 2 * Math.PI - Math.PI / 2, big = i % 5 === 0, inner = 140, outer = big ? 150 : 145;
    return { big, x1: CENTER + inner * Math.cos(angle), y1: CENTER + inner * Math.sin(angle), x2: CENTER + outer * Math.cos(angle), y2: CENTER + outer * Math.sin(angle) };
  });

  constructor() {
    const timer = setInterval(() => this.now.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
}
