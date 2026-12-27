import { Component, computed, inject, output } from '@angular/core';
import { type Device, type SpeechModel, usesWhisper } from '../../../../../voice/protocol';
import { isLightDevice, isMobileDevice } from '../../../../../voice/device';
import { loadVoiceprint } from '../../../../../voice/voiceprint-store';
import { SYSTEM_VOICE, VOICES, type VoiceSettings } from '../../../../../voice/settings';
import { LANGUAGE, LOCALE } from '../../../../core/i18n/language';
import type { Option } from '../../../../model/labels';
import { Field } from '../../../../ui/field/field';
import { Icon } from '../../../../ui/icon/icon';
import { Segment } from '../../../../ui/segment/segment';
import { Switch } from '../../../../ui/switch/switch';
import { RIGORS } from '../voice-calibration/voice-calibration';
import { VoiceModeService } from '../voice-mode.service';

/** Ajustes da voz: ficam no aparelho e valem na hora. */
@Component({
  selector: 'sigo-voice-settings',
  imports: [Field, Icon, Segment, Switch],
  templateUrl: './voice-settings.html',
  host: { class: 'av-cfg card', role: 'dialog', 'aria-label': 'Ajustes da voz' },
})
export class VoiceSettingsPanel {
  readonly closed = output();
  protected readonly voice = inject(VoiceModeService);
  protected readonly settings = this.voice.settings;

  protected readonly voiceLabel = `Voz (${LOCALE})`;
  protected readonly voices: Option<string>[] = isMobileDevice() ? [[SYSTEM_VOICE, 'Do celular'], ...VOICES[LANGUAGE]] : VOICES[LANGUAGE];
  /** celular fraco: sem as opções que fazem a página fechar sozinha */
  protected readonly light = isLightDevice();
  protected readonly english = LANGUAGE === 'en';
  protected readonly models: Option<SpeechModel>[] = [
    ['fast', 'Rápido'], ...(this.english ? [] : [['base', 'Com inglês'] satisfies Option<SpeechModel>]), ...(this.light ? [] : [['small', 'Preciso'] satisfies Option<SpeechModel>]),
  ];
  protected readonly model = computed(() => (usesWhisper(LANGUAGE, this.settings().stt) ? this.settings().stt : 'fast'));
  /** só o Whisper sabe usar a placa de vídeo */
  protected readonly canChooseDevice = computed(() => !this.light && usesWhisper(LANGUAGE, this.settings().stt));
  protected readonly devices: Option<Device>[] = [['auto', 'Automático'], ['webgpu', 'Placa de vídeo'], ['wasm', 'Processador']];
  protected readonly engines: Option<VoiceSettings['engine']>[] = [['local', 'No aparelho'], ['browser', 'Do navegador']];
  protected readonly rigors = RIGORS;
  /** a calibragem precisa do ouvido aberto */
  protected readonly canCalibrate = computed(() => this.voice.engine() === 'local');
  protected readonly speedText = computed(() => `${this.settings().speed.toLocaleString(LOCALE, { minimumFractionDigits: 2 })}×`);

  protected toggleOnlyMe(): void {
    if (this.settings().onlyMe || loadVoiceprint()) this.voice.change({ onlyMe: !this.settings().onlyMe }); else this.calibrate();
  }
  protected repair(): void { this.closed.emit(); void this.voice.repair(); }
  protected calibrate(): void { this.closed.emit(); this.voice.calibrate(); }
}
