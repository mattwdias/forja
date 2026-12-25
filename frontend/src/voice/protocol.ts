import type { VoiceSample } from './enrollment';
import type { VoiceFilter } from './voiceprint';

/** Mensagens entre a página e os workers de voz (src/workers). Tudo roda no aparelho: só o texto vai para o servidor. */

export type Device = 'auto' | 'webgpu' | 'wasm';
export type UsedDevice = Exclude<Device, 'auto'>;
export type SpeechModel = 'tiny' | 'base' | 'small';
export type VoiceLanguage = 'pt' | 'en';
/** Em inglês quem ouve é o Moonshine, a não ser que a pessoa peça o mais preciso (Whisper small). */
export const usesMoonshine = (language: VoiceLanguage, model: SpeechModel) => language === 'en' && model !== 'small';

export interface DownloadProgress { type: 'progress'; who: 'vad' | 'stt' | 'spk' | 'tts'; file: string; loaded: number; total: number }
export interface Warning { type: 'warn'; message: string }

/** Ouvido: detector de fala (Silero) + transcrição (Whisper, ou Moonshine em inglês) e, em "Só a minha voz", quem está falando (WeSpeaker). */
export type EarCommand =
  | { type: 'init'; stt: SpeechModel; device: Device; lang: VoiceLanguage; filter: VoiceFilter | null }
  /** canal por onde chegam os quadros do microfone, direto da AudioWorklet */
  | { type: 'mic'; port: MessagePort }
  | { type: 'listen'; on: boolean }
  /** enquanto o Sigo fala, só uma voz clara e contínua conta como fala (não o eco) */
  | { type: 'strict'; on: boolean }
  /** só esta voz conta (null: qualquer uma) */
  | { type: 'filter'; filter: VoiceFilter | null }
  /** calibragem: cada fala volta como `sample`, sem texto */
  | { type: 'enroll'; on: boolean };
export type EarEvent =
  | DownloadProgress | Warning
  | { type: 'ready'; device: UsedDevice; model: string }
  | { type: 'error'; where: 'load' | 'stt' | 'vad' | 'speaker'; message: string }
  | { type: 'level'; v: number; p: number }
  | { type: 'start' } | { type: 'end' }
  /** com filtro: alguém começou a falar, ainda não se sabe quem. Se for a voz certa, vem `start`; se não, `other` */
  | { type: 'maybe' } | { type: 'other' }
  /** o modelo abriu: já dá para ler as frases da calibragem */
  | { type: 'enrolling' }
  | { type: 'sample' } & VoiceSample
  /** barulho curto demais para ser fala */
  | { type: 'misfire' }
  | { type: 'text'; text: string; ms: number; dur: number };

/** Boca: Paradee 8M. As frases chegam em fonemas e voltam em áudio, uma de cada vez. */
export type MouthCommand =
  | { type: 'init'; voice: string }
  | { type: 'voice'; voice: string }
  | SayCommand
  | { type: 'cancel'; id: number };
export interface SayCommand { type: 'say'; id: number; i: number; ps: string; voice: string; speed: number }
export type MouthEvent =
  | DownloadProgress
  | { type: 'ready' }
  | { type: 'error'; message: string }
  | { type: 'audio'; id: number; i: number; audio: Float32Array<ArrayBuffer>; sr: number; ms: number }
  | { type: 'sayError'; id: number; i: number; message: string };

/** O microfone chega a 16 kHz, em quadros deste tamanho (32 ms). */
export const FRAME_SAMPLES = 512;
export const SAMPLE_RATE = 16000;
