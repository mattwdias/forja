import { Component, ViewEncapsulation, computed, inject } from '@angular/core';
import { dayOfTimestamp, timeOfTimestamp, today } from '../../core/dates';
import { shortDay, sum } from '../../core/format';
import type { ChannelingDto } from '../../model/api.types';
import { StateService } from '../../service/state.service';
import { Empty } from '../../ui/empty/empty';
import { Icon } from '../../ui/icon/icon';
import { PageHead } from '../../ui/page-head/page-head';
import { ChannelLauncher } from './channel-flow/channel-launcher';

const RECENT = 8;

/** Fluir: levar a energia de um impulso para outro lugar agora, e ver as últimas vezes. */
@Component({
  selector: 'sigo-channelings',
  imports: [Empty, Icon, PageHead],
  templateUrl: './channelings.html',
  styleUrl: './channelings.scss',
  encapsulation: ViewEncapsulation.None,
})
export class Channelings {
  protected readonly launcher = inject(ChannelLauncher);
  protected readonly life = inject(StateService).life;
  protected readonly today = computed(() => this.life().channelings.filter(one => dayOfTimestamp(one.ts) === today()).length);
  protected readonly eyebrow = computed(() => `Fluir · ${this.today()} ${this.today() === 1 ? 'vez' : 'vezes'} hoje`);
  protected readonly recent = computed(() => [...this.life().channelings].sort((a, b) => b.ts - a.ts).slice(0, RECENT));
  protected readonly averageDrop = computed(() => {
    const drops = this.life().channelings.map(one => one.urge_before - one.urge_after);
    return drops.length ? (sum(drops) / drops.length).toFixed(1) : 0;
  });
  protected detail({ ts, breathing_minutes, note }: ChannelingDto): string {
    return `${shortDay(dayOfTimestamp(ts))} · ${timeOfTimestamp(ts)} · ${breathing_minutes} min respirando${note ? ' · ' + note : ''}`;
  }
}
