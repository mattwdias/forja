import { isLightDevice, isMobileDevice } from './device';
import type { Device, SpeechModel, VoiceLanguage } from './protocol';
import type { Rigor, VoiceFilter } from './voiceprint';
import { loadVoiceprint } from './voiceprint-store';

export interface VoiceSettings {
  engine: 'local' | 'browser';
  /** uma voz de VOICES ou SYSTEM_VOICE */
  voice: string; speed: number;
  /** só presta atenção depois de ouvir "Sigo" */
  wake: boolean;
  stt: SpeechModel; device: Device;
  /** ignora quem não é a pessoa que calibrou */
  onlyMe: boolean; rigor: Rigor;
}

/** A voz do próprio celular: não baixa nada, quase não gasta memória e começa a falar na hora. */
export const SYSTEM_VOICE = 'system';

const STORAGE_KEY = 'forja.voz', VERSION = 5;
const DEFAULTS: VoiceSettings = { engine: 'local', voice: 'pm_alex', speed: 1.05, wake: true, stt: 'fast', device: 'auto', onlyMe: false, rigor: 'normal' };
/** O que cabe num celular fraco: o modelo leve, no processador. */
const LIGHT = { stt: 'fast', device: 'auto' } as const satisfies Partial<VoiceSettings>;
/** Se nem isso couber: também sem a voz do Sigo. */
const LIGHTEST = { ...LIGHT, voice: SYSTEM_VOICE } as const;

/** Ficam no aparelho (cada um tem a sua placa de vídeo e o seu microfone); o Sigo e o Companion, cada um as suas. */
export function loadVoiceSettings(light = isLightDevice()): VoiceSettings {
  const defaults = light ? { ...DEFAULTS, ...LIGHT } : DEFAULTS;
  try {
    const { v = 0, ...saved } = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') as Partial<VoiceSettings> & { v?: number };
    if (v < 4 && saved.stt !== 'small') delete saved.stt; // eram o Whisper tiny e o base, de fábrica: agora é o Bem-te-vi
    if (v < 5 && saved.voice === 'pf_dora') delete saved.voice; // era a de fábrica: agora é o Alex
    // os ajustes de antes da versão 2 não sabiam o que é um celular fraco: os modelos guardados ali derrubariam a página
    // e, antes da 3, a voz do Sigo pesava 92 MB: por isso a de fábrica ali era a do celular
    return { ...defaults, ...saved, ...(light && !v ? LIGHT : {}), ...(light && v < 3 && saved.voice === SYSTEM_VOICE ? { voice: DEFAULTS.voice } : {}) };
  } catch { return { ...defaults }; }
}
export function saveVoiceSettings(settings: VoiceSettings): void {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...settings, v: VERSION })); } catch { /* navegação privada: vale até fechar */ }
}

/** O filtro de "Só a minha voz", se está ligado e a voz já foi calibrada neste aparelho. */
export function voiceFilter({ onlyMe, rigor }: VoiceSettings): VoiceFilter | null {
  const voiceprint = onlyMe ? loadVoiceprint() : null;
  return voiceprint && { voiceprint, rigor };
}

/** Um degrau mais leve, para quando a página morreu com a voz ligada: primeiro os modelos leves e a voz do celular, depois só o navegador. */
export function lighter(settings: VoiceSettings, browserCanListen: boolean): VoiceSettings {
  const isLightest = settings.voice === LIGHTEST.voice && settings.stt === LIGHTEST.stt && settings.device !== 'webgpu';
  return isLightest && browserCanListen ? { ...settings, engine: 'browser' } : { ...settings, ...LIGHTEST };
}

export const VOICES: Record<VoiceLanguage, [id: string, name: string][]> = {
  pt: [['pm_alex', 'Alex'], ['pf_dora', 'Dora']],
  en: [['am_puck', 'Puck'], ['af_heart', 'Heart']],
};
/** A voz guardada tem de ser da língua do app: quem troca de língua não fica com a voz da outra. */
export const voiceFor = (language: VoiceLanguage, saved: string) =>
  saved === SYSTEM_VOICE || VOICES[language].some(([id]) => id === saved) ? saved : VOICES[language][0][0];

/** Os modelos de voz rodam neste aparelho? */
export const canRunVoiceModels = () =>
  isSecureContext && typeof WebAssembly === 'object' && 'AudioWorkletNode' in window && !!navigator.mediaDevices?.getUserMedia && typeof Worker !== 'undefined';
/** No celular, o ouvido roda no processador: a placa de vídeo pede os modelos sem compactar, várias vezes maiores. */
export const voiceDevice = (device: Device): Device => (device === 'auto' && isMobileDevice() ? 'wasm' : device);
