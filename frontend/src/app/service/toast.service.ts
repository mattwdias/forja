import { Injectable, signal } from '@angular/core';
import type { IconName } from '../ui/icon/icons';
import { ConnectionError } from './api.service';

/** Aviso curto no canto da tela: [ícone] **destaque** texto **nome**. */
export interface Toast { text: string; lead?: string; tone?: 'plus' | 'minus'; name?: string; icon?: IconName; bad?: boolean }
export interface ShownToast extends Toast { id: number; leaving: boolean }

const VISIBLE_MS = 2600, LEAVE_MS = 300, MAX_VISIBLE = 4;

@Injectable({ providedIn: 'root' })
export class ToastService {
  private nextId = 0;
  readonly toasts = signal<ShownToast[]>([]);

  show(toast: string | Toast): void {
    const shown: ShownToast = { ...(typeof toast === 'string' ? { text: toast } : toast), id: this.nextId++, leaving: false };
    if (shown.bad && this.toasts().some(item => item.bad && !item.leaving && item.text === shown.text)) return; // o mesmo erro não empilha
    this.toasts.update(list => [...list, shown].slice(-MAX_VISIBLE));
    setTimeout(() => this.toasts.update(list => list.map(item => (item.id === shown.id ? { ...item, leaving: true } : item))), VISIBLE_MS);
    setTimeout(() => this.toasts.update(list => list.filter(item => item.id !== shown.id)), VISIBLE_MS + LEAVE_MS);
  }
  error(error: unknown): void {
    if (error instanceof ConnectionError && !error.writing) return; // era só uma busca: o aviso fixo já diz, e ela se repete quando a conexão voltar
    this.show({ text: error instanceof Error ? error.message : String(error), bad: true });
  }
}
