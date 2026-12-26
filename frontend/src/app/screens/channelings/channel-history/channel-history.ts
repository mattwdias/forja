import { Component, ViewEncapsulation, inject } from '@angular/core';
import { dayOfTimestamp, timeOfTimestamp, today } from '../../../core/dates';
import { shortDay, sum } from '../../../core/format';
import type { ChannelingDto } from '../../../model/api.types';
import { StateService } from '../../../service/state.service';
import { Empty } from '../../../ui/empty/empty';

const RECENT = 20;

/** O histórico do Fluir, dentro da própria janela: os números da pessoa e as últimas vezes. */
@Component({
  selector: 'sigo-channel-history',
  imports: [Empty],
  templateUrl: './channel-history.html',
  styleUrl: './channel-history.scss',
  encapsulation: ViewEncapsulation.None,
})
export class ChannelHistory {
  private readonly all = inject(StateService).life().channelings;
  protected readonly total = this.all.length;
  protected readonly today = this.all.filter(one => dayOfTimestamp(one.ts) === today()).length;
  protected readonly averageDrop = (sum(this.all.map(one => one.urge_before - one.urge_after)) / this.total).toFixed(1);
  protected readonly recent = [...this.all].sort((a, b) => b.ts - a.ts).slice(0, RECENT);
  protected detail({ ts, breathing_minutes, note }: ChannelingDto): string {
    return `${shortDay(dayOfTimestamp(ts))} · ${timeOfTimestamp(ts)} · ${breathing_minutes} min respirando${note ? ' · ' + note : ''}`;
  }
}
