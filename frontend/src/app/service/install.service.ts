import { Injectable, inject } from '@angular/core';
import { BASE_PATH } from '../core/base-path';
import { ToastService } from './toast.service';
import { InstallGuide } from '../layout/install-guide/install-guide';
import { ModalService } from '../ui/modal/modal.service';

interface InstallPrompt extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isAndroid = () => /android/i.test(navigator.userAgent);

/** Instalar o Sigo como app (PWA): registra o service worker e oferece a instalação. */
@Injectable({ providedIn: 'root' })
export class InstallService {
  private readonly toast = inject(ToastService);
  private readonly modal = inject(ModalService);
  private prompt: InstallPrompt | null = null;

  start(): void {
    addEventListener('beforeinstallprompt', event => { event.preventDefault(); this.prompt = event as InstallPrompt; });
    addEventListener('appinstalled', () => { this.prompt = null; this.toast.show('App instalado. Abra pela tela inicial.'); });
    if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register(BASE_PATH + '/sw.js').catch(() => undefined);
  }

  get installed(): boolean {
    return matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  }

  /** Usa a janela do navegador quando existe; senão, mostra o passo a passo. */
  async install(): Promise<void> {
    if (this.installed) return this.toast.show('Você já está usando a versão instalada.');
    const prompt = this.prompt;
    if (!prompt) return void this.modal.open(InstallGuide);
    this.prompt = null;
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    if (outcome === 'accepted') this.toast.show('Instalando…');
  }
}
