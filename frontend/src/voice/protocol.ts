/** Mensagens entre a página e os workers de voz (src/workers). Tudo roda no aparelho: só o texto vai para o servidor. */

export type Device = 'auto' | 'webgpu' | 'wasm';
export type UsedDevice = Exclude<Device, 'auto'>;
export type SpeechModel = 'tiny' | 'base' | 'small';
export type VoiceLanguage = 'pt' | 'en';

export interface DownloadProgress { type: 'progress'; who: 'vad' | 'stt' | 'tts'; file: string; loaded: number; total: number }
export interface Warning { type: 'warn'; message: string }

/** Ouvido: detector de fala (Silero) + transcrição (Whisper). */
export type EarCommand =
  | { type: 'init'; stt: SpeechModel; device: Device; lang: VoiceLanguage }
  /** canal por onde chegam os quadros do microfone, direto da AudioWorklet */
  | { type: 'mic'; port: MessagePort }
  | { type: 'listen'; on: boolean }
  /** enquanto o Sigo fala, só uma voz clara e contínua conta como fala (não o eco) */
  | { type: 'strict'; on: boolean };
export type EarEvent =
  | DownloadProgress | Warning
  | { type: 'ready'; device: UsedDevice; model: string }
  | { type: 'error'; where: 'load' | 'stt' | 'vad'; message: string }
  | { type: 'level'; v: number; p: number }
  | { type: 'start' } | { type: 'end' }
  /** barulho curto demais para ser fala */
  | { type: 'misfire' }
  | { type: 'text'; text: string; ms: number; dur: number };

/** Boca: Kokoro 82M. As frases chegam em fonemas e voltam em áudio, uma de cada vez. */
export type MouthCommand =
  | { type: 'init'; device: Device; voice: string }
  | { type: 'voice'; voice: string }
  | SayCommand
  | { type: 'cancel'; id: number };
export interface SayCommand { type: 'say'; id: number; i: number; ps: string; voice: string; speed: number }
export type MouthEvent =
  | DownloadProgress | Warning
  | { type: 'ready'; device: UsedDevice } | { type: 'device'; device: UsedDevice }
  | { type: 'error'; message: string }
  | { type: 'audio'; id: number; i: number; audio: Float32Array<ArrayBuffer>; sr: number; ms: number }
  | { type: 'sayError'; id: number; i: number; message: string };

/** O microfone chega a 16 kHz, em quadros deste tamanho (32 ms). */
export const FRAME_SAMPLES = 512;
export const SAMPLE_RATE = 16000;

/** Frase pronta para falar: o texto e os fonemas que o servidor calculou. */
export interface SpokenSentence { text: string; ps?: string }
