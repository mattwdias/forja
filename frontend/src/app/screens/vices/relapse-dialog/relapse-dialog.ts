import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { hourMark } from '../../../core/format';
import type { ViceDto } from '../../../model/api.types';
import { TRIGGERS, ViceProgress } from '../../../model/vice-progress';
import { SoundService } from '../../../service/sound.service';
import { StateService } from '../../../service/state.service';
import { ViceService } from '../../../service/vice.service';
import { EgoAvatar } from '../../../ui/ego-avatar/ego-avatar';
import { Icon } from '../../../ui/icon/icon';
import { ModalService } from '../../../ui/modal/modal.service';

const HOLD_MS = 1300;

/** Registrar uma recaída: escolher o gatilho e segurar o botão até a barra encher. */
@Component({ selector: 'sigo-relapse-dialog', imports: [EgoAvatar, FormsModule, Icon], templateUrl: './relapse-dialog.html' })
export class RelapseDialog {
  readonly vice = input.required<ViceDto>();
  /** chamado com o id da recaída, para oferecer o "Desfazer" */
  readonly registered = input.required<(relapseId: string) => void>();
  protected readonly modal = inject(ModalService);
  private readonly vices = inject(ViceService);
  private readonly sound = inject(SoundService);
  protected readonly life = inject(StateService).life;

  protected readonly triggers = TRIGGERS;
  protected readonly now = hourMark(Date.now());
  protected readonly rules = computed(() => this.life().rules);
  protected readonly egos = computed(() => this.life().isOn('egos'));
  protected readonly consequence = computed(() => {
    const best = new ViceProgress(this.vice()).best;
    return `O contador volta pra zero. Seu recorde de ${best} dia${best === 1 ? '' : 's'} fica guardado${this.egos() ? `, e a recaída conta como voto do ${this.life().egoName('bad')} hoje` : ''}.`;
  });
  protected readonly trigger = signal('');
  protected readonly noting = signal(false);
  protected readonly note = signal('');
  protected readonly holding = signal(false);
  protected readonly sent = signal(false);
  private timer = 0;

  constructor() { inject(DestroyRef).onDestroy(() => clearTimeout(this.timer)); }

  protected hold(event: Event): void {
    if (this.sent()) return;
    event.preventDefault();
    this.holding.set(true);
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => void this.register(), HOLD_MS);
    navigator.vibrate?.(10);
  }
  protected holdKey(event: KeyboardEvent): void { if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) this.hold(event); }
  protected release(): void {
    if (this.sent()) return;
    this.holding.set(false);
    clearTimeout(this.timer);
  }

  private async register(): Promise<void> {
    this.sent.set(true);
    navigator.vibrate?.([20, 40, 20]);
    const result = await this.vices.relapse(this.vice(), this.trigger(), this.note().trim());
    if (!result) { this.sent.set(false); this.holding.set(false); return; }
    this.modal.close();
    this.sound.play('relapse');
    this.registered()(result.data.relapse_id);
  }
}
