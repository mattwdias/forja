import { Injectable, computed, inject, signal } from '@angular/core';
import { ApiService, type HttpMethod } from './api.service';
import { SoundService } from './sound.service';
import { type Toast, ToastService } from './toast.service';
import { followAccount, LANGUAGE, languageSaved, languageStep } from '../core/i18n/language';
import { NetworkActivity } from '../core/network-activity';
import { setTimeZone } from '../core/dates';
import { LifeState } from '../model/life-state';
import type { Effects, ReminderDto, StateDto, WriteResult } from '../model/api.types';

/** Guarda o retrato dos dados da pessoa. Toda escrita passa por `write`: chama a API, mostra o XP e recarrega o retrato. */
@Injectable({ providedIn: 'root' })
export class StateService {
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);
  private readonly sound = inject(SoundService);
  private readonly activity = inject(NetworkActivity);
  private readonly current = signal<LifeState | null>(null);

  /** null até entrar na conta */
  readonly state = this.current.asReadonly();
  /** Para as telas, que só abrem com a pessoa dentro. */
  readonly life = computed(() => this.current()!);
  private get gamified(): boolean { return !!this.current()?.gamified; }
  /** A pessoa entrou, mas os dados ainda não vieram. */
  readonly failed = signal(false);

  async refresh({ quiet = false } = {}): Promise<void> {
    this.failed.set(false);
    let dto: StateDto;
    try { dto = await this.api.request<StateDto>('GET', '/api/state', undefined, { quiet }); }
    catch (error) { this.failed.set(!this.current()); throw error; }
    if (this.agreeOnLanguage(dto.settings.language)) return; // a página vai recarregar na língua da conta
    setTimeZone(dto.settings.timezone);
    this.sound.enabled = dto.settings.sounds_enabled;
    this.current.set(new LifeState(dto));
  }

  /** A língua da conta vale em todo navegador; a que a pessoa acabou de escolher aqui vai para a conta. true: a página vai recarregar. */
  private agreeOnLanguage(account: StateDto['settings']['language']): boolean {
    const step = languageStep(account);
    if (step === 'save') void this.api.request('PATCH', '/api/profile', { language: LANGUAGE }, { quiet: true }).then(languageSaved, () => undefined); // não deu? tenta no próximo retrato
    return step === 'switch' && followAccount(account!);
  }

  clear(): void { this.current.set(null); }
  updateReminders(reminders: ReminderDto[]): void { this.current.update(life => life?.withReminders(reminders) ?? null); }

  /** Devolve null se a API recusou (o motivo já apareceu num aviso). */
  async write<T = unknown>(method: HttpMethod, path: string, body?: unknown, done?: string | Toast): Promise<WriteResult<T> | null> {
    const finished = this.activity.start(); // o spinner segue até o retrato novo chegar
    try {
      const result = await this.api.request<WriteResult<T>>(method, path, body, { quiet: true });
      this.celebrate(result.effects);
      if (done && !(this.gamified && result.effects?.xp_events.length)) this.toast.show(done);
      await this.refresh({ quiet: true });
      return result;
    } catch (error) {
      if (!this.api.token()) this.clear();
      this.toast.error(error);
      return null;
    } finally { finished(); }
  }

  /** Mostra o XP, as medalhas e o nível que vieram com uma escrita. Sem gamificação, nada aparece. */
  celebrate(effects?: Effects): void {
    if (!effects || !this.gamified) return;
    effects.xp_events.forEach(({ amount, reason }, i) =>
      setTimeout(() => this.toast.show({ lead: `${amount > 0 ? '+' : ''}${amount} XP`, tone: amount > 0 ? 'plus' : 'minus', text: reason }), i * 250));
    if (effects.xp_events.length) this.sound.play(effects.xp_delta >= 0 ? 'gain' : 'lose');
    const level = effects.level_up;
    if (level) setTimeout(() => { this.sound.play('levelup'); this.toast.show({ lead: `Nível ${level.to}!`, tone: 'plus', text: 'Você subiu de nível.' }); }, 500);
    effects.new_badges.forEach((badge, i) =>
      setTimeout(() => { this.sound.play('badge'); this.toast.show({ icon: 'trophy', text: 'Medalha nova:', name: badge.name }); }, 900 + i * 500));
  }
}
