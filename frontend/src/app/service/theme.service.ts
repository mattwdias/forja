import { Injectable, computed, inject } from '@angular/core';
import { mediaUrl } from '../core/base-path';
import { StateService } from './state.service';
import { BACKGROUNDS, DEFAULT_BACKGROUND } from '../model/appearance';

const channels = (hex: string) => (hex.replace('#', '').match(/.{2}/g) ?? ['ff', 'ff', 'ff']).map(part => parseInt(part, 16));

/** Cor de destaque e fundo escolhidos no Perfil. Antes de entrar na conta, o fundo que vem com o app. */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly store = inject(StateService);
  private readonly settings = computed(() => this.store.state()?.settings);

  readonly background = computed(() => {
    const settings = this.settings(), id = settings?.background_preset ?? DEFAULT_BACKGROUND;
    if (id === 'photo' && settings?.background_url) return `url(${mediaUrl(settings.background_url)})`;
    return BACKGROUNDS.find(background => background.id === id)?.css ?? '';
  });
  /** véu escuro por cima do fundo, para o texto continuar legível */
  readonly shade = computed(() => {
    const settings = this.settings();
    if (!settings || !this.background()) return '';
    const dim = settings.background_dim ?? .6;
    return `radial-gradient(1200px 600px at 80% -10%,rgba(${channels(settings.accent_color)},.10),transparent 60%),`
      + `linear-gradient(180deg,rgba(11,11,13,${Math.max(0, dim - .25)}),rgba(11,11,13,${dim}))`;
  });

  /** Aplica a cor de destaque nas variáveis dos estilos. */
  applyAccent(): void {
    const accent = this.settings()?.accent_color;
    if (!accent) return;
    const [r, g, b] = channels(accent), root = document.documentElement.style;
    root.setProperty('--accent', accent);
    root.setProperty('--accent-rgb', `${r},${g},${b}`);
    root.setProperty('--accent-2', `rgb(${Math.min(255, r + 50)},${Math.min(255, g + 55)},${Math.min(255, b + 45)})`);
  }
}
