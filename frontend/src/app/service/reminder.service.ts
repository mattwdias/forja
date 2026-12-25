import { Injectable, inject } from '@angular/core';
import { BASE_PATH } from '../core/base-path';
import type { ReminderDto } from '../model/api.types';
import { ApiService } from './api.service';
import { SoundService } from './sound.service';
import { StateService } from './state.service';
import { ToastService } from './toast.service';

const CHECK_MS = 15_000, RELOAD_MS = 60_000;

/** Lembretes: avisa na hora marcada enquanto o app está aberto (som, aviso na tela e notificação do sistema). */
@Injectable({ providedIn: 'root' })
export class ReminderService {
  private readonly api = inject(ApiService);
  private readonly sound = inject(SoundService);
  private readonly store = inject(StateService);
  private readonly toast = inject(ToastService);
  private readonly notified = new Set<string>();
  /** O modo voz, quando ligado, fala o lembrete. */
  announce: (text: string) => void = () => undefined;

  start(): void {
    setInterval(() => this.notifyDue(), CHECK_MS);
    setInterval(() => void this.reload(), RELOAD_MS);
  }
  markDone(reminder: ReminderDto) { return this.store.write('POST', `/api/reminders/${reminder.id}/done`, undefined, 'Feito'); }

  private get active(): boolean { return !!this.store.state()?.isOn('assistant'); }

  /** Busca os que a IA ou outro aparelho criaram. */
  private async reload(): Promise<void> {
    if (!this.active || document.visibilityState !== 'visible') return;
    try { this.store.updateReminders(await this.api.request<ReminderDto[]>('GET', '/api/reminders', undefined, { quiet: true })); } catch { return; /* tenta no próximo minuto */ }
    this.notifyDue();
  }

  private notifyDue(): void {
    if (!this.active) return;
    const now = Date.now();
    for (const reminder of this.store.life().pendingReminders) {
      if (!reminder.due_at || Date.parse(reminder.due_at) > now || reminder.notified_at || this.notified.has(reminder.id)) continue;
      this.notified.add(reminder.id);
      this.sound.play('badge', { force: true });
      this.toast.show({ icon: 'bell', lead: 'Lembrete:', text: reminder.text });
      void showNotification(reminder);
      this.announce(`Lembrete: ${reminder.text}`);
      this.api.request('POST', `/api/reminders/${reminder.id}/notified`, undefined, { quiet: true }).catch(() => undefined);
    }
  }
}

async function showNotification({ id, text }: ReminderDto): Promise<void> {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const title = 'Sigo · Lembrete', options = { body: text, icon: BASE_PATH + '/icon-192.png', tag: id };
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration) await registration.showNotification(title, options); else new Notification(title, options);
  } catch { /* sem notificação do sistema: o aviso na tela já apareceu */ }
}
