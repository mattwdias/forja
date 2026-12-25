import type { Device, SpeechModel, VoiceLanguage } from './protocol';

export interface VoiceSettings {
  engine: 'local' | 'browser'; voice: string; speed: number;
  /** só presta atenção depois de ouvir "Sigo" */
  wake: boolean;
  stt: SpeechModel; device: Device;
}

const STORAGE_KEY = 'forja.voz';
const DEFAULTS: VoiceSettings = { engine: 'local', voice: 'pf_dora', speed: 1.05, wake: true, stt: 'base', device: 'auto' };

/** Ficam no aparelho (cada um tem a sua placa de vídeo e o seu microfone); o app e o companion usam as mesmas. */
export function loadVoiceSettings(): VoiceSettings {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') as Partial<VoiceSettings> }; } catch { return { ...DEFAULTS }; }
}
export function saveVoiceSettings(settings: VoiceSettings): void {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(settings)); } catch { /* navegação privada: vale até fechar */ }
}

export const VOICES: Record<VoiceLanguage, [id: string, name: string][]> = {
  pt: [['pf_dora', 'Dora'], ['pm_alex', 'Alex'], ['pm_santa', 'Santa']],
  en: [['am_michael', 'Michael'], ['af_heart', 'Heart'], ['af_bella', 'Bella']],
};
/** A voz guardada tem de ser da língua do app: quem troca de língua não fica com a voz da outra. */
export const voiceFor = (language: VoiceLanguage, saved: string) =>
  VOICES[language].some(([id]) => id === saved) ? saved : VOICES[language][0][0];

type UserAgentData = { mobile?: boolean; brands?: { brand: string }[] };
const userAgentData = (navigator as Navigator & { userAgentData?: UserAgentData }).userAgentData;
export const isMobileDevice = () =>
  userAgentData?.mobile ?? (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform)));
export const isChromium = () => !!userAgentData?.brands?.some(({ brand }) => /Chromium/i.test(brand));

/** Os modelos de voz rodam neste aparelho? */
export const canRunVoiceModels = () =>
  isSecureContext && typeof WebAssembly === 'object' && 'AudioWorkletNode' in window && !!navigator.mediaDevices?.getUserMedia && typeof Worker !== 'undefined';
/** No celular a voz roda no processador (92 MB); no computador, na placa de vídeo, se houver. */
export const mouthDevice = (device: Device): Device => (device === 'auto' && isMobileDevice() ? 'wasm' : device);
