import type { EngineState } from './ear';
import type { SpokenSentence } from '../app/model/api.types';
import type { DownloadProgress, MouthCommand, MouthEvent } from './protocol';
import type { VoiceAudio } from './voice-audio';
import { repairVoiceFiles } from './voice-repair';

/** `failed`: nenhuma frase saiu, use a voz do navegador; `stopped`: alguém interrompeu. */
export type SpeechOutcome = 'done' | 'stopped' | 'failed';
/** Uma frase, ou o que falta dela: `from` é o segundo em que ela começa a tocar. */
interface Piece { buffer: AudioBuffer; from: number }
interface Playing extends Piece { source: AudioBufferSourceNode; at: number }
interface Speech {
  id: number; total: number; received: number; playUntil: number; playing: Playing[];
  /** em espera (`hold`): o que ainda vai tocar */
  waiting: Piece[];
  /** a última frase já veio, ou falhou */
  complete: boolean;
  timeout: ReturnType<typeof setTimeout>; finish(outcome: SpeechOutcome): void;
}
export interface MouthHandlers { onChange?(): void; onProgress?(progress: DownloadProgress): void }

const TIMEOUT_MS = 25_000;
/** o que a fala usa, com o runtime, e o arquivo que diz se dá para baixar de novo */
const FILES = /\/Paradee-|\/onnxruntime-web/, PROBE = '/ai/hf/eraldohug/Paradee-8M-PtBr/resolve/main/config.json';

/** Boca: fala frases já em fonemas com o Paradee, emendando uma na outra. Conversa com o worker voz-fala. */
export class Mouth {
  state: EngineState = 'off';
  private worker: Worker | null = null;
  private speech: Speech | null = null;
  private lastId = 0;
  private held = false;
  /** apagando os arquivos estragados: abrir agora leria a mesma cópia */
  private repairing = false;

  private readonly basePath: string;
  private readonly handlers: MouthHandlers;
  constructor(basePath: string, handlers: MouthHandlers = {}) { this.basePath = basePath; this.handlers = handlers; }

  start(voice: string): void {
    if (this.repairing) this.state = 'error'; // abre sozinha quando o conserto terminar
    if (this.worker || this.repairing) return;
    this.state = 'loading';
    this.worker = new Worker(this.basePath + '/voz-fala.js', { type: 'module' });
    this.worker.onmessage = ({ data }: MessageEvent<MouthEvent>) => data.type === 'error' ? void this.fail(data.message, voice) : this.receive(data);
    this.worker.onerror = ({ message }) => void this.fail(message || 'o worker não abriu', voice);
    this.send({ type: 'init', voice });
  }
  stop(): void { this.silence(); this.worker?.terminate(); this.worker = null; this.state = 'off'; }
  preload(voice: string): void { this.send({ type: 'voice', voice }); }

  say(audio: VoiceAudio, sentences: Required<SpokenSentence>[], voice: string, speed: number): Promise<SpeechOutcome> {
    this.silence();
    this.audio = audio;
    const id = ++this.lastId;
    return new Promise(resolve => {
      const speech: Speech = {
        id, total: sentences.length, received: 0, playUntil: 0, playing: [], waiting: [], complete: false,
        timeout: setTimeout(() => { console.warn('voz: o Paradee não respondeu em 25 s'); this.send({ type: 'cancel', id }); speech.finish('failed'); }, TIMEOUT_MS),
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

  /** Para na hora e joga fora o que ainda ia tocar. */
  silence(): void {
    this.held = false;
    const { speech } = this;
    if (!speech) return;
    this.cut(speech);
    this.send({ type: 'cancel', id: speech.id });
    speech.finish('stopped');
  }
  /** Para na hora, mas guarda o que falta: alguém começou a falar, e ainda não se sabe se é a pessoa. Depois disso, `silence` ou `release`. */
  hold(): void {
    if (this.held) return;
    this.held = true;
    const { speech, audio } = this;
    if (!speech || !audio) return;
    const now = audio.context.currentTime;
    speech.waiting = this.cut(speech).map(({ buffer, from, at }) => ({ buffer, from: from + Math.max(0, now - at) }));
  }
  /** Não era a pessoa: continua de onde parou. */
  release(): void {
    if (!this.held) return;
    this.held = false;
    const { speech } = this;
    if (speech) for (const piece of speech.waiting.splice(0)) this.schedule(speech, piece);
  }
  /** Um fade curtinho, para não estalar. Devolve o que estava tocando ou na fila. */
  private cut(speech: Speech): Playing[] {
    const { audio } = this, playing = speech.playing.splice(0);
    if (!audio || !playing.length) return playing;
    const now = audio.context.currentTime, { gain } = audio.voice;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(0, now, 0.015);
    for (const { source } of playing) { source.onended = null; try { source.stop(now + 0.07); } catch { /* já tinha acabado */ } }
    gain.setValueAtTime(1, now + 0.09);
    speech.playUntil = now + 0.1;
    return playing;
  }

  private send(command: MouthCommand): void { this.worker?.postMessage(command); }
  /** Solta o worker, para liberar a memória. Se o que estava guardado no aparelho estragou, baixa de novo e abre outra vez; senão, fica para a próxima. */
  private async fail(message: string, voice: string): Promise<void> {
    console.warn('voz: fala local falhou:', message);
    this.stop();
    this.repairing = true;
    this.change('error'); // enquanto isso, fala com a voz do navegador
    const repaired = await repairVoiceFiles(FILES, this.basePath + PROBE);
    this.repairing = false;
    if (!repaired || this.state !== 'error') return; // fechou a voz enquanto isso
    console.warn('voz: arquivos da fala apagados, baixando de novo');
    this.start(voice);
    this.handlers.onChange?.();
  }
  private change(state: EngineState): void { this.state = state; this.handlers.onChange?.(); }

  private receive(event: Exclude<MouthEvent, { type: 'error' }>): void {
    switch (event.type) {
      case 'progress': return this.handlers.onProgress?.(event);
      case 'ready': return this.change('ready');
      case 'audio': return this.play(event);
      case 'sayError':
        console.warn('voz: frase não saiu:', event.message);
        if (this.speech?.id === event.id) this.received(this.speech, event.i);
    }
  }

  /** Cada frase entra logo depois da anterior, sem esperar as próximas. */
  private play({ id, i, audio: samples, sr }: Extract<MouthEvent, { type: 'audio' }>): void {
    const { speech, audio } = this;
    if (!speech || speech.id !== id || !audio) return;
    speech.received++;
    clearTimeout(speech.timeout);
    const buffer = audio.context.createBuffer(1, samples.length, sr);
    buffer.copyToChannel(samples, 0);
    if (this.held) speech.waiting.push({ buffer, from: 0 }); else this.schedule(speech, { buffer, from: 0 });
    this.received(speech, i);
  }
  private schedule(speech: Speech, { buffer, from }: Piece): void {
    const { context, voice } = this.audio!, source = context.createBufferSource(), at = Math.max(context.currentTime + 0.03, speech.playUntil), piece = { buffer, from, source, at };
    source.buffer = buffer;
    source.connect(voice);
    source.start(at, from);
    speech.playUntil = at + buffer.duration - from;
    speech.playing.push(piece);
    source.onended = () => { speech.playing.splice(speech.playing.indexOf(piece), 1); this.finishIfOver(speech); };
  }
  /** A frase `i` veio, ou falhou. */
  private received(speech: Speech, i: number): void {
    speech.complete ||= i === speech.total - 1;
    this.finishIfOver(speech);
  }
  /** Termina quando as que saíram acabarem de tocar, mesmo que a última tenha falhado. */
  private finishIfOver({ complete, playing, waiting, received, finish }: Speech): void {
    if (complete && !playing.length && !waiting.length) finish(received ? 'done' : 'failed');
  }
}
