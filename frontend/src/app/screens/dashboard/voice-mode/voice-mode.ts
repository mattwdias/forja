import { Component, ViewEncapsulation, computed, inject, signal } from '@angular/core';
import { speakable } from '../../../../voice/browser-speech';
import { Icon } from '../../../ui/icon/icon';
import { Progress } from '../../../ui/progress/progress';
import type { IconName } from '../../../ui/icon/icons';
import { SYSTEM_VOICE } from '../../../../voice/settings';
import { VoiceModeService, type VoiceState } from './voice-mode.service';
import { VoiceCalibration } from './voice-calibration/voice-calibration';
import { VoiceSettingsPanel } from './voice-settings/voice-settings';

const LABEL: Record<VoiceState, string> = {
  loading: 'Preparando a voz…', sleeping: 'Diga “Sigo” para me chamar', listening: 'Pode falar', hearing: 'Ouvindo…', thinking: 'Pensando…',
  speaking: 'Falando · fale para interromper', idle: 'Toque no círculo para falar',
};
const ICON: Partial<Record<VoiceState, IconName>> = { speaking: 'volume', sleeping: 'moon' };
const DEVICE: Record<string, string> = { webgpu: 'placa de vídeo', wasm: 'processador' };
const MAX_REPLY = 600;

/** Tela do modo voz: o círculo mostra o que está acontecendo, com o que a pessoa disse e a resposta embaixo. */
@Component({
  selector: 'sigo-voice-mode',
  imports: [Icon, Progress, VoiceCalibration, VoiceSettingsPanel],
  templateUrl: './voice-mode.html',
  styleUrl: './voice-mode.scss',
  encapsulation: ViewEncapsulation.None,
  host: { '(document:keydown.escape)': 'onEscape()' },
})
export class VoiceMode {
  protected readonly voice = inject(VoiceModeService);
  protected readonly settingsOpen = signal(false);

  protected readonly label = computed(() => {
    const state = this.voice.state();
    if (state === 'loading') return `Preparando a voz · ${this.voice.loading().percent}%`;
    if (this.voice.otherVoice() && (state === 'listening' || state === 'sleeping')) return 'Ouvi outra voz';
    return state === 'sleeping' && this.voice.stirring() ? 'Ouvi alguém…' : LABEL[state];
  });
  protected readonly detail = computed(() => {
    const { totalMb, loadedMb, opening } = this.voice.loading();
    switch (this.voice.state()) {
      case 'loading': return opening ? 'Tudo baixado. Abrindo no aparelho…' : `Baixando os modelos uma vez só (${loadedMb} de ${totalMb} MB). Depois abre na hora, mesmo sem internet no servidor.`;
      case 'sleeping': return 'Escutando no aparelho. Nada sai daqui até você chamar.';
      default: return '';
    }
  });
  protected readonly icon = computed(() => ICON[this.voice.state()] ?? 'mic');
  protected readonly level = computed(() => (['hearing', 'listening'].includes(this.voice.state()) ? this.voice.level() : 0));
  protected readonly reply = computed(() => speakable(this.voice.reply()).slice(0, MAX_REPLY));
  protected readonly showHint = computed(() => !['loading', 'sleeping'].includes(this.voice.state()));
  protected readonly engineText = computed(() => {
    if (this.voice.engine() === 'browser') return 'reconhecimento do navegador';
    const { ear, mouth, direct } = this.voice.engines(), device = (name: string) => DEVICE[name] ?? '…';
    const voice = this.voice.settings().voice === SYSTEM_VOICE ? 'do celular' : mouth === 'ready' ? device('wasm') : mouth === 'error' ? 'do navegador' : 'carregando';
    return `no aparelho · ${this.voice.settings().onlyMe && !this.voice.filterFailed() ? 'só a sua voz · ' : ''}ouvido: ${device(ear)} · voz: ${voice} · ${direct ? 'saída direta' : 'saída sem eco'}`;
  });

  protected onEscape(): void { if (this.voice.calibrating()) this.voice.endCalibration(); else if (this.settingsOpen()) this.settingsOpen.set(false); else this.voice.stop(); }
}
