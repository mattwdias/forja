import { Component, computed, inject, output } from '@angular/core';
import type { Device, SpeechModel } from '../../../../../voice/protocol';
import { isLightDevice, isMobileDevice } from '../../../../../voice/device';
import { SYSTEM_VOICE, VOICES, type VoiceSettings } from '../../../../../voice/settings';
import { LANGUAGE, LOCALE } from '../../../../core/i18n/language';
import type { Option } from '../../../../model/labels';
import { Field } from '../../../../ui/field/field';
import { Icon } from '../../../../ui/icon/icon';
import { Segment } from '../../../../ui/segment/segment';
import { Switch } from '../../../../ui/switch/switch';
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

  protected readonly voiceLabel = `Voz (Kokoro, ${LOCALE})`;
  protected readonly voices: Option<string>[] = isMobileDevice() ? [[SYSTEM_VOICE, 'Do celular'], ...VOICES[LANGUAGE]] : VOICES[LANGUAGE];
  /** celular fraco: sem as opções que fazem a página fechar sozinha */
  protected readonly light = isLightDevice();
  protected readonly models: Option<SpeechModel>[] = [['tiny', 'Ultra leve'], ['base', 'Rápido'], ...(this.light ? [] : [['small', 'Preciso'] satisfies Option<SpeechModel>])];
  protected readonly devices: Option<Device>[] = [['auto', 'Automático'], ['webgpu', 'Placa de vídeo'], ['wasm', 'Processador']];
  protected readonly engines: Option<VoiceSettings['engine']>[] = [['local', 'No aparelho'], ['browser', 'Do navegador']];
  protected readonly speedText = computed(() => `${this.settings().speed.toLocaleString(LOCALE, { minimumFractionDigits: 2 })}×`);
}
