import { Component, computed, input } from '@angular/core';
import { hourNow, type ViceProgress } from '../../../model/vice-progress';

const CENTER = 115, RADIUS = 86;
function at(hour: number, radius = RADIUS) {
  const angle = hour / 24 * 2 * Math.PI - Math.PI / 2;
  return { x: CENTER + radius * Math.cos(angle), y: CENTER + radius * Math.sin(angle) };
}

/** Relógio de 24 horas com o horário de cada recaída e o de agora. */
@Component({ selector: 'sigo-relapse-clock', templateUrl: './relapse-clock.html', host: { class: 'vc-dial' } })
export class RelapseClock {
  readonly progress = input.required<ViceProgress>();
  protected readonly radius = RADIUS;
  protected readonly dots = computed(() => this.progress().relapseHours.map(hour => at(hour)));
  private readonly time = computed(() => { this.progress(); return hourNow(); });
  protected readonly now = computed(() => at(this.time()));
  protected readonly hour = computed(() => Math.floor(this.time()));
  protected readonly ticks = Array.from({ length: 48 }, (_, i) => {
    const big = i % 12 === 0, length = big ? 10 : i % 2 === 0 ? 6 : 3;
    return { big, from: at(i / 2, RADIUS - length), to: at(i / 2) };
  });
}
