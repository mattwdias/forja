import { BASE_PATH } from '../app/core/base-path';
import { EN, LANGUAGE, LOCALE } from '../app/core/i18n/language';
import type { MessageDto, SpokenSentence } from '../app/model/api.types';
import { BrowserVoice, canUseBrowserRecognition, type Dictation, hasBrowserRecognition, isMicrophoneDenied, recognizeOnce } from '../voice/browser-speech';
import { voiceCrashed, voiceStarted, voiceStopped } from '../voice/crash-guard';
import { isLightDevice, isMobileDevice } from '../voice/device';
import { Ear } from '../voice/ear';
import type { VoiceSample } from '../voice/enrollment';
import { asksForSilence } from '../voice/hush';
import { expectedMb, type Loading, loadingOf } from '../voice/loading';
import { Mouth } from '../voice/mouth';
import type { DownloadProgress } from '../voice/protocol';
import { lighter, loadVoiceSettings, saveVoiceSettings, SYSTEM_VOICE, voiceDevice, voiceFilter } from '../voice/settings';
import { VoiceAudio } from '../voice/voice-audio';
import { loadVoiceprint } from '../voice/voiceprint-store';
import { TEXT } from './texts';

export type Phase = 'listen' | 'think' | 'speak';
export interface VoiceEvents {
  onPhase(phase: Phase, label: string): void;
  onText(text: string): void;
  /** volume do microfone, de 0 a 1 */
  onLevel(level: number): void;
  /** quanto falta para o ouvido abrir (null: abriu) */
  onLoading(loading: Loading | null): void;
  onStop(reason: string): void;
}
/** Quem está lendo as frases da calibragem (calibration.ts). */
export interface Calibration { onLoading(loading: Loading): void; onReady(): void; onSample(sample: VoiceSample): void; onFailed(): void }

const IDLE_MS = 3 * 60_000; // ninguém fala há 3 min: desliga (bateria)
const QUICK_END_MS = 1_000, MAX_WAIT_MS = 5_000;
const OTHER_VOICE_MS = 2_500;
/** Em inglês, voz masculina americana (Puck); em português, a Dora. */
const VOICE = EN ? 'am_puck' : 'pf_dora';

/**
 * Conversa por voz, sem as mãos: ouve, manda, fala a resposta e volta a ouvir, até tocar em parar.
 * Ouvir e falar usam o mesmo motor do modo voz do app (src/voice). A conversa só começa com o ouvido aberto: o reconhecimento
 * do navegador ouve uma fala por vez e fica surdo enquanto o Sigo fala, então serve só de reserva. Falou por cima, ele para.
 */
export class VoiceConversation {
  private on = false;
  private phase: Phase = 'listen';
  private audio: VoiceAudio | null = null;
  private dictation: Dictation | null = null;
  private calibration: Calibration | null = null;
  /** a fala que está chegando começou por cima da voz dele, ou enquanto ele pensava */
  private talkedOver = false;
  /** pediram silêncio enquanto ele pensava: a resposta só aparece escrita */
  private hushed = false;
  /** o modelo de "Só a minha voz" não abriu */
  private filterFailed = false;
  /** quanto do ouvido já baixou */
  private percent = 0;
  private downloads = new Map<string, DownloadProgress>();
  private otherVoice: ReturnType<typeof setTimeout> | undefined;
  private idle: ReturnType<typeof setTimeout> | undefined;
  /** quantas vezes seguidas o reconhecimento do navegador acabou logo ao começar */
  private quickEnds = 0;
  private wakeLock: WakeLockSentinel | null = null;
  private settings = loadVoiceSettings();
  private readonly browserVoice = new BrowserVoice(LOCALE);
  private readonly mouth = new Mouth(BASE_PATH);
  private readonly ear = new Ear(BASE_PATH, {
    onReady: () => {
      this.events.onLoading(null);
      this.useEar();
      if (!this.on) return;
      if (!this.calibration) this.audio?.chime('wake'); // esperou o download: o som avisa que já dá para falar
      this.startMouth();
    },
    onFailed: message => { this.events.onLoading(null); console.warn('voz: ouvido local falhou:', message); this.calibration?.onFailed(); this.audio?.closeMicrophone(); this.listenWithBrowser(); },
    onOtherVoice: () => this.ignoreOtherVoice(),
    onEnrolling: () => this.calibration?.onReady(),
    onSample: sample => this.calibration?.onSample(sample),
    onFilterFailed: () => this.onFilterFailed(),
    onSpeechStart: () => {
      if (!this.on) return;
      this.talkedOver = this.phase !== 'listen';
      if (this.phase === 'speak') this.silence();
      if (this.phase !== 'think') this.enter('listen');
    },
    onText: text => this.onText(text, this.talkedOver),
    onLevel: level => { if (this.on && this.phase === 'listen') this.events.onLevel(level); },
    onProgress: file => { this.downloads.set(`${file.who}:${file.file}`, file); this.showLoading(); },
  });

  constructor(private readonly events: VoiceEvents, private readonly phonemes: (text: string) => Promise<SpokenSentence[]>) {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible' || !this.on) return;
      void this.keepAwake();
      void this.audio?.resume();
    });
  }

  get active(): boolean { return this.on; }
  static get supported(): boolean { return hasBrowserRecognition || 'AudioWorkletNode' in window; }

  /** Chame dentro do toque: é o que libera o som no iPhone. */
  start(): void {
    this.on = true;
    if (isMobileDevice() && voiceCrashed()) saveVoiceSettings(this.settings = lighter(this.settings, canUseBrowserRecognition()));
    this.audio ??= new VoiceAudio(BASE_PATH);
    void this.audio.resume();
    this.browserVoice.unlock();
    this.enter('listen');
    void this.keepAwake();
    if (this.settings.engine === 'browser') return this.listenWithBrowser();
    voiceStarted();
    if (this.ear.state === 'off') { this.filterFailed = false; this.ear.start({ stt: this.settings.stt, device: voiceDevice(this.settings.device), lang: LANGUAGE, filter: voiceFilter(this.settings) }); }
    if (this.ear.state === 'loading') this.showLoading();
    if (!isMobileDevice() || this.ear.state === 'ready') this.startMouth(); // no celular, um modelo de cada vez: a voz só abre depois do ouvido
    if (this.ear.state === 'error') this.listenWithBrowser(); else void this.openMicrophone();
  }
  stop(reason = ''): void {
    if (!this.on) return;
    this.on = false;
    this.calibration = null;
    voiceStopped();
    clearTimeout(this.idle);
    clearTimeout(this.otherVoice);
    this.dropDictation();
    this.silence();
    this.ear.listen(false);
    this.audio?.closeMicrophone();
    if (isLightDevice()) { this.ear.stop(); this.mouth.stop(); } // devolve a memória: senão o Safari fecha a página em segundo plano
    void this.wakeLock?.release().catch(() => undefined);
    this.events.onLoading(null);
    this.events.onStop(reason);
  }

  /** O ouvido abrindo ou, com ele já aberto, o modelo da calibragem. */
  private showLoading(): void {
    if (!this.on) return;
    const opening = this.ear.state === 'loading', parts: DownloadProgress['who'][] = !opening ? ['spk'] : this.onlyMe ? ['vad', 'stt', 'spk'] : ['vad', 'stt'];
    const loading = loadingOf(this.downloads.values(), parts, expectedMb(parts, this.settings.stt, LANGUAGE));
    this.calibration?.onLoading(loading);
    if (!opening) return;
    this.events.onLoading(loading);
    this.percent = loading.percent;
    if (this.phase === 'listen') this.events.onPhase('listen', this.listening);
  }

  /* ---------- só a minha voz ---------- */

  /** Precisa do reconhecimento no aparelho: o do navegador não separa quem fala. */
  get canFilter(): boolean { return this.settings.engine === 'local' && this.ear.state !== 'error'; }
  get onlyMe(): boolean { return !!voiceFilter(this.settings); }
  /** Liga ou desliga. Devolve false se ainda falta calibrar. */
  setOnlyMe(on: boolean): boolean {
    if (on && !loadVoiceprint()) return false;
    saveVoiceSettings(this.settings = { ...this.settings, onlyMe: on });
    this.filterFailed = false;
    this.ear.only(voiceFilter(this.settings));
    if (!this.on || this.phase !== 'listen') return true;
    if (this.ear.state === 'loading') this.showLoading();
    else this.events.onPhase('listen', on ? TEXT.onlyMeOn : TEXT.onlyMeOff);
    return true;
  }
  /** O que se fala vai para a calibragem, não para a conversa. `null` termina. */
  calibrate(calibration: Calibration | null): void {
    this.calibration = calibration;
    if (!calibration) { this.ear.enroll(false); return this.listen(); }
    this.silence();
    this.dropDictation();
    this.enter('listen');
    if (this.ear.state === 'ready') this.ear.enroll(true); // senão, começa quando o ouvido abrir (useEar)
  }
  /** Uma frase foi aceita: o som sobe um degrau a cada uma. */
  phraseAccepted(step: number): void { this.audio?.climb(step); }
  private onFilterFailed(): void {
    if (this.calibration) return this.calibration.onFailed();
    this.filterFailed = true;
    if (this.on && this.phase === 'listen') this.events.onPhase('listen', this.listening);
  }
  /** Só diz "ouvindo" com o ouvido aberto. "Só a minha voz" ligado, mas sem poder separar as vozes: diz que ouve qualquer uma. */
  private get listening(): string {
    if (this.ear.state === 'loading') return TEXT.preparing(this.percent);
    const cannotFilter = this.settings.engine === 'browser' || this.ear.state === 'error' || this.filterFailed;
    return this.onlyMe && cannotFilter ? TEXT.onlyMeOff : TEXT.listening;
  }
  private ignoreOtherVoice(): void {
    if (!this.on || this.phase !== 'listen') return;
    this.events.onPhase('listen', TEXT.otherVoice);
    clearTimeout(this.otherVoice);
    this.otherVoice = setTimeout(() => { if (this.on && this.phase === 'listen') this.events.onPhase('listen', TEXT.listening); }, OTHER_VOICE_MS);
  }

  private onText(text: string, talkedOver = false): void {
    if (!this.on || !text || this.calibration) return;
    if (asksForSilence(text, talkedOver)) return this.hush();
    if (this.phase === 'listen') this.events.onText(text);
  }
  /** "Pare de falar", ou um toque no círculo: cala e continua ouvindo. */
  hush(): void {
    if (!this.on) return;
    this.silence();
    if (this.phase === 'think') this.hushed = true; else this.listen();
  }

  think(label = TEXT.thinking): void { if (this.on) this.enter('think', label); }
  /** Volta a ouvir depois de um erro ou de uma resposta sem fala. */
  listen(): void { this.hushed = false; if (!this.on) return; this.enter('listen'); if (!this.audio?.listening) this.listenWithBrowser(); }
  async answer({ content, speech }: MessageDto): Promise<void> {
    if (!this.on) return;
    if (this.hushed) return this.listen();
    this.enter('speak');
    await this.speak(content, speech);
    if (this.on && this.phase === 'speak') this.listen();
  }

  private enter(phase: Phase, label = { listen: this.listening, think: TEXT.thinking, speak: TEXT.speaking }[phase]): void {
    this.phase = phase;
    this.ear.strict(phase === 'speak');
    clearTimeout(this.idle);
    if (phase === 'listen' && this.ear.state !== 'loading') this.idle = setTimeout(() => this.stop(), IDLE_MS);
    this.events.onPhase(phase, label);
  }

  private startMouth(): void {
    if (this.settings.voice !== SYSTEM_VOICE && this.mouth.state === 'off') this.mouth.start(VOICE);
  }
  private async speak(text: string, speech?: SpokenSentence[]): Promise<void> {
    if (this.mouth.state === 'ready' && this.audio) {
      const sentences = speech?.length && speech.every(isReady) ? speech : (await this.phonemes(text)).filter(isReady);
      await this.audio.resume();
      if (this.phase !== 'speak') return;
      if (sentences.length && this.audio.running && await this.mouth.say(this.audio, sentences.filter(isReady), VOICE, this.settings.speed) !== 'failed') return;
    }
    if (this.on && this.phase === 'speak') await this.browserVoice.say(text, this.settings.speed);
  }
  private silence(): void { this.mouth.silence(); this.browserVoice.cancel(); }

  /** Abre junto com o toque: a permissão aparece na hora, não depois do download. */
  private async openMicrophone(): Promise<void> {
    if (!this.audio) return;
    try {
      await this.audio.openMicrophone();
      if (this.on && this.ear.state !== 'error') this.useEar(); else this.audio.closeMicrophone();
    } catch (error) {
      this.audio.closeMicrophone();
      if (error instanceof DOMException && error.name === 'NotAllowedError') this.stop(TEXT.allowMicrophone); else this.listenWithBrowser();
    }
  }
  /** Microfone e modelos abertos: agora sim, está ouvindo. */
  private useEar(): void {
    if (!this.on || !this.audio?.listening || this.ear.state !== 'ready') return;
    this.dropDictation();
    this.ear.connect(this.audio.microphonePort());
    this.ear.listen(true);
    if (this.calibration) this.ear.enroll(true);
    if (this.phase === 'listen') this.enter('listen');
  }

  private listenWithBrowser(): void {
    if (!this.on || this.audio?.listening || this.phase !== 'listen' || this.dictation) return;
    if (this.ear.state === 'loading') return this.showLoading();
    if (this.calibration) return; // o ouvido não abriu: as frases lidas não podem virar conversa
    if (!hasBrowserRecognition) return this.events.onPhase('listen', TEXT.noRecognition);
    this.enter('listen');
    const started = Date.now(), dictation = this.dictation = recognizeOnce(LOCALE, partial => { if (partial) this.events.onPhase('listen', partial); });
    if (!dictation) { setTimeout(() => this.listenWithBrowser(), 300); return; }
    void dictation.result.then(({ text, error }) => {
      if (this.dictation !== dictation || !this.on) return;
      this.dictation = null;
      if (isMicrophoneDenied(error)) this.stop(TEXT.allowMicrophone);
      else if (text) this.onText(text);
      else if (error === 'network') this.stop(TEXT.offline); // o reconhecimento do navegador depende da internet
      else { // silêncio: continua ouvindo. Se o navegador encerra na hora, espera cada vez mais, para não ficar piscando
        this.quickEnds = Date.now() - started < QUICK_END_MS ? this.quickEnds + 1 : 0;
        setTimeout(() => this.listenWithBrowser(), Math.min(150 * 2 ** this.quickEnds, MAX_WAIT_MS));
      }
    });
  }
  private dropDictation(): void { const { dictation } = this; this.dictation = null; dictation?.abort(); }

  private async keepAwake(): Promise<void> {
    if (!this.on || (this.wakeLock && !this.wakeLock.released)) return;
    this.wakeLock = await navigator.wakeLock?.request('screen').catch(() => null) ?? null;
  }
}
const isReady = (sentence: SpokenSentence): sentence is Required<SpokenSentence> => !!sentence.ps;
