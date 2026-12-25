import type { VoiceSample } from './enrollment';
import type { DownloadProgress, EarCommand, EarEvent, UsedDevice, Device, SpeechModel, VoiceLanguage } from './protocol';
import type { VoiceFilter } from './voiceprint';

export type EngineState = 'off' | 'loading' | 'ready' | 'error';
export interface EarHandlers {
  onReady(): void;
  onFailed(message: string): void;
  /** começou a falar */
  onSpeechStart(): void;
  onText(text: string): void;
  onMisfire?(): void;
  /** "Só a minha voz" ligado: alguém começou a falar, mas ainda não se sabe quem */
  onMaybe?(): void;
  /** "Só a minha voz" ligado: era outra pessoa (ou a TV), e a fala foi ignorada */
  onOtherVoice?(): void;
  /** calibragem: já dá para ler */
  onEnrolling?(): void;
  /** calibragem: uma frase lida */
  onSample?(sample: VoiceSample): void;
  /** o modelo que reconhece a voz não abriu: sem ele, qualquer voz passa */
  onFilterFailed?(message: string): void;
  /** volume do microfone, de 0 a 1 */
  onLevel?(level: number): void;
  onProgress?(progress: DownloadProgress): void;
}

/** Ouvido: escuta sem parar e devolve o texto de cada fala. Conversa com o worker voz-ouvido. */
export class Ear {
  state: EngineState = 'off';
  device: UsedDevice | '' = '';
  private worker: Worker | null = null;

  constructor(private readonly basePath: string, private readonly handlers: EarHandlers) {}

  start(options: { stt: SpeechModel; device: Device; lang: VoiceLanguage; filter: VoiceFilter | null }): void {
    if (this.worker) return;
    this.state = 'loading';
    this.worker = new Worker(this.basePath + '/voz-ouvido.js', { type: 'module' });
    this.worker.onmessage = ({ data }: MessageEvent<EarEvent>) => this.receive(data);
    this.worker.onerror = ({ message }) => this.fail(message || 'o worker não abriu');
    this.send({ type: 'init', ...options });
  }
  stop(): void { this.worker?.terminate(); this.worker = null; this.state = 'off'; }

  listen(on: boolean): void { this.send({ type: 'listen', on }); }
  strict(on: boolean): void { this.send({ type: 'strict', on }); }
  /** Deixa passar só uma voz (null: qualquer uma). */
  only(filter: VoiceFilter | null): void { this.send({ type: 'filter', filter }); }
  enroll(on: boolean): void { this.send({ type: 'enroll', on }); }
  connect(port: MessagePort | null): void { if (port) this.send({ type: 'mic', port }, [port]); }

  private send(command: EarCommand, transfer: Transferable[] = []): void { this.worker?.postMessage(command, transfer); }
  /** Solta o worker, para liberar a memória e poder tentar de novo na próxima vez. */
  private fail(message: string): void { this.stop(); this.state = 'error'; this.handlers.onFailed(message); }

  private receive(event: EarEvent): void {
    switch (event.type) {
      case 'progress': return this.handlers.onProgress?.(event);
      case 'warn': return console.warn('voz:', event.message);
      case 'ready': this.state = 'ready'; this.device = event.device; return this.handlers.onReady();
      case 'error':
        if (event.where === 'load') return this.fail(event.message);
        console.warn('voz:', event.where, event.message);
        return event.where === 'speaker' ? this.handlers.onFilterFailed?.(event.message) : undefined;
      case 'level': return this.handlers.onLevel?.(event.v);
      case 'start': return this.handlers.onSpeechStart();
      case 'maybe': return this.handlers.onMaybe?.();
      case 'other': return this.handlers.onOtherVoice?.();
      case 'enrolling': return this.handlers.onEnrolling?.();
      case 'sample': return this.handlers.onSample?.(event);
      case 'misfire': return this.handlers.onMisfire?.();
      case 'text': return this.handlers.onText(event.text);
    }
  }
}
