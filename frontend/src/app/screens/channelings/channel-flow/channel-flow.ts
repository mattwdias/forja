import { Component, DestroyRef, ViewEncapsulation, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { clock } from '../../../core/format';
import { ChannelingService } from '../../../service/channeling.service';
import { SoundService } from '../../../service/sound.service';
import { StateService } from '../../../service/state.service';
import { ToastService } from '../../../service/toast.service';
import { Field } from '../../../ui/field/field';
import { Icon } from '../../../ui/icon/icon';
import { ModalService } from '../../../ui/modal/modal.service';
import { Scale } from '../../../ui/scale/scale';
import { ChannelHistory } from '../channel-history/channel-history';
import { BreathingTimer } from './breathing-timer';

/** O motivo fica guardado só neste navegador. */
const REASON_KEY = 'forja.reason';
const STEPS = [1, 2, 3, 4];

/** Fluir em quatro passos: respirar, escolher para onde a energia vai, fazer e contar como ficou. Abre direto na respiração; o histórico fica num botão. */
@Component({
  selector: 'sigo-channel-flow',
  imports: [ChannelHistory, Field, FormsModule, Icon, Scale],
  templateUrl: './channel-flow.html',
  styleUrl: './channel-flow.scss',
  encapsulation: ViewEncapsulation.None,
})
export class ChannelFlow {
  readonly viceId = input<string>();

  protected readonly modal = inject(ModalService);
  private readonly channelings = inject(ChannelingService);
  private readonly sound = inject(SoundService);
  private readonly toast = inject(ToastService);
  private readonly actions = inject(StateService).life().catalog.channeling_actions;
  /** "Corpo: treinar agora" é um caminho, em destaque; as outras são ideias rápidas. */
  protected readonly paths = this.actions.filter(isPath).map(action => { const [area, what] = action.split(': '); return { action, area, what }; });
  protected readonly quick = this.actions.filter(action => !isPath(action));

  protected readonly steps = STEPS;
  protected readonly step = signal(1);
  protected readonly before = signal(7);
  protected readonly after = signal(3);
  protected readonly reason = signal(savedReason());
  protected readonly action = signal('');
  protected readonly custom = signal('');
  protected readonly note = signal('');

  protected readonly breathing = new BreathingTimer(() => { this.sound.play('reflection'); this.toast.show('Respiração concluída'); });
  protected readonly breathingClock = computed(() => clock(this.breathing.left()));
  private readonly doingSeconds = signal(0);
  protected readonly doingClock = computed(() => clock(this.doingSeconds()));
  private doingTimer = 0;

  constructor() {
    this.breathing.begin();
    inject(DestroyRef).onDestroy(() => { this.breathing.pause(); clearInterval(this.doingTimer); });
  }

  protected readonly showHistory = signal(false);
  private wasBreathing = false;
  /** A respiração espera enquanto a pessoa olha o histórico. */
  protected openHistory(): void { this.wasBreathing = this.breathing.running(); this.breathing.pause(); this.showHistory.set(true); }
  protected closeHistory(): void { this.showHistory.set(false); if (this.wasBreathing) this.breathing.toggle(); }

  protected toggleBreathing(event?: Event): void { event?.preventDefault(); this.breathing.toggle(); }
  protected leaveBreathing(): void {
    try { localStorage.setItem(REASON_KEY, this.reason()); } catch { /* navegação privada */ }
    this.breathing.pause();
    this.step.set(2);
  }

  protected choose(action: string): void { this.action.set(action); this.custom.set(''); }
  protected startAction(): void {
    const action = this.custom().trim() || this.action();
    if (!action) return this.toast.show('Escolha uma ação.');
    this.action.set(action);
    this.beginDoing();
  }
  protected beginDoing(): void {
    const start = Date.now();
    this.doingSeconds.set(0);
    clearInterval(this.doingTimer);
    this.doingTimer = window.setInterval(() => this.doingSeconds.set(Math.floor((Date.now() - start) / 1000)), 1000);
    this.step.set(3);
  }
  protected leaveDoing(step: number): void { clearInterval(this.doingTimer); this.step.set(step); }

  protected async save(): Promise<void> {
    const saved = await this.modal.closeAfter(this.channelings.save({
      vice_id: this.viceId(), urge_before: this.before(), urge_after: this.after(), action: this.action(),
      breathing_minutes: this.breathing.minutes(), reason: this.reason(), note: this.note().trim(),
    }));
    if (saved) this.sound.play('channel');
  }
}

const isPath = (action: string) => action.includes(': ');
function savedReason(): string { try { return localStorage.getItem(REASON_KEY) ?? ''; } catch { return ''; } }
