import type { EngineState } from './ear';
import type { SpokenSentence } from '../app/model/api.types';
import type { Device, DownloadProgress, MouthCommand, MouthEvent, UsedDevice } from './protocol';
import type { VoiceAudio } from './voice-audio';

/** `failed`: nenhuma frase saiu, use a voz do navegador; `stopped`: alguém interrompeu. */
export type SpeechOutcome = 'done' | 'stopped' | 'failed';
interface Speech {
  id: number; total: number; received: number; playUntil: number; sources: AudioBufferSourceNode[];
  timeout: ReturnType<typeof setTimeout>; finish(outcome: SpeechOutcome): void;
}
export interface MouthHandlers { onChange?(): void; onProgress?(progress: DownloadProgress): void }

const TIMEOUT_MS = 25_000;

/** Boca: fala frases já em fonemas com o Kokoro, emendando uma na outra. Conversa com o worker voz-fala. */
export class Mouth {
  state: EngineState = 'off';
  device: UsedDevice | '' = '';
  private worker: Worker | null = null;
  private speech: Speech | null = null;
  private lastId = 0;

  constructor(private readonly basePath: string, private readonly handlers: MouthHandlers = {}) {}

  start(options: { device: Device; voice: string }): void {
    if (this.worker) return;
    this.state = 'loading';
    this.worker = new Worker(this.basePath + '/voz-fala.js', { type: 'module' });
    this.worker.onmessage = ({ data }: MessageEvent<MouthEvent>) => this.receive(data);
    this.worker.onerror = ({ message }) => this.fail(message || 'o worker não abriu');
    this.send({ type: 'init', ...options });
  }
  stop(): void { this.silence(); this.worker?.terminate(); this.worker = null; this.state = 'off'; }
  preload(voice: string): void { this.send({ type: 'voice', voice }); }

  say(audio: VoiceAudio, sentences: Required<SpokenSentence>[], voice: string, speed: number): Promise<SpeechOutcome> {
    this.silence();
    this.audio = audio;
    const id = ++this.lastId;
    return new Promise(resolve => {
      const speech: Speech = {
        id, total: sentences.length, received: 0, playUntil: 0, sources: [],
        timeout: setTimeout(() => { console.warn('voz: o Kokoro não respondeu em 25 s'); this.send({ type: 'cancel', id }); speech.finish('failed'); }, TIMEOUT_MS),
        finish: outcome => {
          if (this.speech !== speech) return;
          clearTimeout(speech.timeout);
          this.speech = null;
          resolve(outcome);
        },
      };
      this.speech = speech;
      sentences.forEach(({ ps }, i) => this.send({ type: 'say', id, i, ps, voice, speed }));
    });
  }
  private audio: VoiceAudio | null = null;

  /** Para na hora, com um fade curtinho para não estalar. */
  silence(): void {
    const { speech, audio } = this;
    if (!speech || !audio) return;
    if (speech.sources.length) {
      const now = audio.context.currentTime, { gain } = audio.voice;
      gain.cancelScheduledValues(now);
      gain.setTargetAtTime(0, now, 0.015);
      for (const source of speech.sources) { source.onended = null; try { source.stop(now + 0.07); } catch { /* já tinha acabado */ } }
      gain.setValueAtTime(1, now + 0.09);
    }
    this.send({ type: 'cancel', id: speech.id });
    speech.finish('stopped');
  }

  private send(command: MouthCommand): void { this.worker?.postMessage(command); }
  /** Solta o worker, para liberar a memória e poder tentar de novo na próxima vez. */
  private fail(message: string): void { console.warn('voz: fala local falhou:', message); this.stop(); this.change('error'); }
  private change(state: EngineState): void { this.state = state; this.handlers.onChange?.(); }

  private receive(event: MouthEvent): void {
    switch (event.type) {
      case 'progress': return this.handlers.onProgress?.(event);
      case 'warn': return console.warn('voz:', event.message);
      case 'ready': this.device = event.device; return this.change('ready');
      case 'device': this.device = event.device; return this.handlers.onChange?.();
      case 'error': return this.fail(event.message);
      case 'audio': return this.play(event);
      case 'sayError':
        console.warn('voz: frase não saiu:', event.message);
        if (this.speech?.id === event.id && event.i === this.speech.total - 1) this.finishAfterAudio(this.speech);
    }
  }

  /** Cada frase entra logo depois da anterior, sem esperar as próximas. */
  private play({ id, i, audio: samples, sr }: Extract<MouthEvent, { type: 'audio' }>): void {
    const { speech, audio } = this;
    if (!speech || speech.id !== id || !audio) return;
    speech.received++;
    clearTimeout(speech.timeout);
    const { context } = audio, buffer = context.createBuffer(1, samples.length, sr), source = context.createBufferSource();
    buffer.copyToChannel(samples, 0);
    source.buffer = buffer;
    source.connect(audio.voice);
    const at = Math.max(context.currentTime + 0.03, speech.playUntil);
    source.start(at);
    speech.playUntil = at + buffer.duration;
    speech.sources.push(source);
    if (i === speech.total - 1) source.onended = () => speech.finish('done');
  }
  /** A última frase falhou: termina quando as que saíram acabarem de tocar. */
  private finishAfterAudio(speech: Speech): void {
    if (!speech.received || !this.audio) return speech.finish('failed');
    setTimeout(() => speech.finish('done'), Math.max(0, (speech.playUntil - this.audio.context.currentTime) * 1000));
  }
}
