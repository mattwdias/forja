import { Component, computed, inject } from '@angular/core';
import { minutesOf, timeOf, today, weekdayOf } from '../../../core/dates';
import { clamp } from '../../../core/format';
import { BLOCK_COLOR } from '../../../model/labels';
import { StateService } from '../../../service/state.service';

const MAX_BLOCKS = 6;

/** Linha do tempo com os blocos de hoje: o de agora em destaque, os que faltam e, se couber, os que já passaram. */
@Component({
  selector: 'sigo-today-routine',
  template: `
    @if (blocks().length) {
      <div class="tl2">
        @for (block of blocks(); track block.id) {
          <div class="tl2-i" [class.on]="block.now" [class.past]="block.past" [style.--c]="block.color">
            <span class="tl2-h">{{ block.start }}</span><span class="tl2-dot"></span>
            <div class="tl2-b">
              <div class="row between gap8"><b>{{ block.name }}</b><span class="tiny muted">{{ block.note }}</span></div>
              @if (block.now) { <div class="bar"><i [style.width.%]="block.percent" style="background:var(--c)"></i></div> }
            </div>
          </div>
        }
      </div>
    } @else { <div class="muted small">Nenhum bloco hoje. A rotina é onde o dia ganha forma.</div> }`,
})
export class TodayRoutine {
  private readonly life = inject(StateService).life;
  protected readonly blocks = computed(() => {
    const now = minutesOf(timeOf()), all = this.life().blocksOn(weekdayOf(today()));
    const next = all.findIndex(block => minutesOf(block.end) > now), wanted = next < 0 ? all.length : Math.max(0, next - 1);
    const first = clamp(wanted, 0, Math.max(0, all.length - MAX_BLOCKS));
    return all.slice(first, first + MAX_BLOCKS).map(block => {
      const start = minutesOf(block.start), end = minutesOf(block.end), current = now >= start && now < end;
      return {
        ...block, color: BLOCK_COLOR[block.category], now: current, past: now >= end, percent: Math.round((now - start) / Math.max(1, end - start) * 100),
        note: current ? `agora · faltam ${end - now} min` : `${block.start}–${block.end}`,
      };
    });
  });
}
