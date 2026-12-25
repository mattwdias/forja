import { Component, DestroyRef, ViewEncapsulation, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { dayOfTimestamp, daysSince, today } from '../../core/dates';
import { hourMark, longDay, plural, shortDay } from '../../core/format';
import type { RelapseDto, ViceDto } from '../../model/api.types';
import { MILESTONES, milestoneText, ViceProgress } from '../../model/vice-progress';
import { StateService } from '../../service/state.service';
import { TipsService } from '../../service/tips.service';
import { ViceService } from '../../service/vice.service';
import { EgoAvatar } from '../../ui/ego-avatar/ego-avatar';
import { Empty } from '../../ui/empty/empty';
import { Icon } from '../../ui/icon/icon';
import { ModalService } from '../../ui/modal/modal.service';
import { ChannelLauncher } from '../channelings/channel-flow/channel-launcher';
import { CleanCalendar } from './clean-calendar/clean-calendar';
import { PlanDialog } from './plan-dialog/plan-dialog';
import { RelapseClock } from './relapse-clock/relapse-clock';
import { RelapseDialog } from './relapse-dialog/relapse-dialog';
import { ReviewDialog } from './review-dialog/review-dialog';
import { ViceForm } from './vice-form/vice-form';
import { ViceRing } from './vice-ring/vice-ring';

const UNDO_MS = 10_000;
interface Undo { vice: ViceDto; relapseId: string }

/** O que a pessoa está vencendo: um vício por vez em destaque, com a sequência, o que derruba e as vontades vencidas. */
@Component({
  selector: 'sigo-vices',
  imports: [CleanCalendar, EgoAvatar, Empty, Icon, RelapseClock, RouterLink, ViceRing],
  templateUrl: './vices.html',
  styleUrl: './vices.scss',
  encapsulation: ViewEncapsulation.None,
})
export class Vices {
  private readonly modal = inject(ModalService);
  protected readonly vices = inject(ViceService);
  protected readonly tips = inject(TipsService);
  protected readonly channel = inject(ChannelLauncher);
  protected readonly life = inject(StateService).life;

  protected readonly milestones = MILESTONES;
  protected readonly milestoneText = milestoneText;
  protected readonly plural = plural;
  protected readonly shortDay = shortDay;
  protected readonly hourMark = hourMark;
  protected readonly daysOf = (vice: ViceDto) => daysSince(vice.clean_since_ts);
  protected readonly dayOf = (ts: number) => shortDay(dayOfTimestamp(ts));
  protected readonly yearOf = (ts: number) => dayOfTimestamp(ts).slice(0, 4);
  protected readonly dayTitle = longDay(today(), { weekday: 'long', day: 'numeric', month: 'short' }).replace('.', '');

  protected readonly egos = computed(() => this.life().isOn('egos'));
  protected readonly votes = computed(() => (this.egos() ? this.life().votes() : null));
  protected readonly goodName = computed(() => this.life().egoName('good'));
  protected readonly progress = computed(() => { const vice = this.life().focusedVice; return vice ? new ViceProgress(vice) : null; });
  protected readonly weeks = computed(() => this.progress()!.lastFiveWeeks());
  protected readonly history = computed(() => [...this.progress()!.vice.relapses].reverse());
  protected readonly wins = computed(() => this.progress()!.recentWins(this.life().channelings, this.life().vices.length === 1));
  protected readonly lastWins = computed(() => this.wins().slice(-3).reverse());
  protected readonly urges = computed(() => this.wins().length + this.progress()!.recentLosses);
  protected readonly showHistory = signal(false);

  protected readonly undoable = signal<Undo | null>(null);
  private undoTimer = 0;

  constructor() { inject(DestroyRef).onDestroy(() => clearTimeout(this.undoTimer)); }

  protected add(): void { this.modal.open(ViceForm); }
  protected editPlan(vice: ViceDto): void { this.modal.open(PlanDialog, { inputs: { vice } }); }
  protected review(vice: ViceDto, relapse: RelapseDto): void { this.modal.open(ReviewDialog, { inputs: { vice, relapse } }); }
  protected relapse(vice: ViceDto): void {
    this.modal.open(RelapseDialog, { inputs: { vice, registered: relapseId => this.offerUndo({ vice, relapseId }) } });
  }
  protected async remove(vice: ViceDto): Promise<void> {
    const yes = await this.modal.confirm({ title: 'Parar de rastrear?', text: `"${vice.name}" e o histórico de recaídas serão apagados.`, ok: 'Apagar' });
    if (yes) await this.vices.remove(vice);
  }

  private offerUndo(undo: Undo): void {
    clearTimeout(this.undoTimer);
    this.undoable.set(undo);
    this.undoTimer = window.setTimeout(() => this.undoable.set(null), UNDO_MS);
  }
  protected undoRelapse({ vice, relapseId }: Undo): void {
    this.undoable.set(null);
    void this.vices.undoRelapse(vice, relapseId);
  }
}
