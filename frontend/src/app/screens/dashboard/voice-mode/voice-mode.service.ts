import { Injectable, computed, inject, signal } from '@angular/core';
import { BrowserVoice, canUseBrowserRecognition, type Dictation, hasBrowserRecognition, isMicrophoneDenied, recognizeOnce } from '../../../../voice/browser-speech';
import { voiceCrashed, voiceStarted, voiceStopped } from '../../../../voice/crash-guard';
import { isLightDevice, isMobileDevice } from '../../../../voice/device';
import { Ear, type EngineState } from '../../../../voice/ear';
import { Mouth } from '../../../../voice/mouth';
import type { SpokenSentence } from '../../../model/api.types';
import type { VoiceSample } from '../../../../voice/enrollment';
import { asksForSilence } from '../../../../voice/hush';
import { expectedMb, type Loading, loadingOf } from '../../../../voice/loading';
import type { DownloadProgress } from '../../../../voice/protocol';
import { canRunVoiceModels, lighter, loadVoiceSettings, saveVoiceSettings, SYSTEM_VOICE, voiceDevice, voiceFilter, voiceFor, type VoiceSettings } from '../../../../voice/settings';
import { VoiceAudio } from '../../../../voice/voice-audio';
import { forgetVoiceFiles } from '../../../../voice/voice-files';
import { afterWakeWord } from '../../../../voice/wake-word';
import { BASE_PATH } from '../../../core/base-path';
import { LANGUAGE, LOCALE } from '../../../core/i18n/language';
import { t } from '../../../core/i18n/translator';
import { AssistantService } from '../../../service/assistant.service';
import { ReminderService } from '../../../service/reminder.service';
import { ToastService } from '../../../service/toast.service';
import { HomeChatService } from '../home-chat/home-chat.service';

/** `sleeping`: só espera ouvir "Sigo"; `hearing`: alguém está falando; `idle`: parado, espera um toque. */
export type VoiceState = 'loading' | 'sleeping' | 'listening' | 'hearing' | 'thinking' | 'speaking' | 'idle';

const AWAKE_MS = 12_000; // depois de responder, dá para continuar sem repetir "Sigo"
const OTHER_VOICE_MS = 2500;
const DOUBT_MS = 5000;   // saber de quem é a voz leva de 1 a 2 s; passou disso, algo falhou, e ele continua
const MAX_SILENCES = 3;  // no reconhecimento do navegador, que ouve uma fala por vez
const GOODBYE = /^(encerrar|encerra|parar|para tudo|tchau|sair|at[eé] mais|desligar|stop|exit|(good)?bye)[.!]?$/i;
const REST = /^((pode )?(dormir|descansar)|obrigad[oa]|valeu|beleza|s[oó] isso|(go to )?sleep|thanks?( you)?|that'?s (it|all))[.!]?$/i;
const isReady = (sentence: SpokenSentence): sentence is Required<SpokenSentence> => !!sentence.ps;
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Modo voz: escuta o tempo todo, larga o que estava pensando ou falando quando a pessoa fala e, com a palavra de ativação
 * ligada, só presta atenção depois de ouvir "Sigo". Ouvir e falar rodam no aparelho (src/voice); só o texto vai para o
 * servidor. Se o aparelho não roda os modelos, usa o reconhecimento e a voz do navegador.
 */
@Injectable({ providedIn: 'root' })
export class VoiceModeService {
  private readonly assistant = inject(AssistantService);
  private readonly chat = inject(HomeChatService);
  private readonly toast = inject(ToastService);

  readonly on = signal(false);
  readonly state = signal<VoiceState>('idle');
  readonly engine = signal<'local' | 'browser'>('local');
  readonly heard = signal('');
  readonly reply = signal('');
  readonly muted = signal(false);
  /** volume do microfone, de 0 a 1 */
  readonly level = signal(0);
  /** dormindo, mas ouviu alguém falar */
  readonly stirring = signal(false);
  /** "Só a minha voz": acabou de ignorar alguém */
  readonly otherVoice = signal(false);
  /** "Só a minha voz" está ligado, mas o modelo não abriu: por enquanto, qualquer voz passa */
  readonly filterFailed = signal(false);
  /** a calibragem está aberta: o que se fala vai para ela, não para a conversa */
  readonly calibrating = signal(false);
  /** o modelo da calibragem abriu: já dá para ler */
  readonly calibrationReady = signal(false);
  /** a última frase lida na calibragem */
  readonly sample = signal<VoiceSample | null>(null);
  readonly settings = signal<VoiceSettings>(this.loadSettings());
  readonly engines = signal<{ ear: string; mouth: EngineState; direct: boolean }>({ ear: '', mouth: 'off', direct: true });
  private readonly downloads = signal<Record<string, DownloadProgress>>({});
  /** o que falta para ouvir; com o ouvido já aberto, para calibrar */
  readonly loading = computed<Loading>(() => {
    const { stt, onlyMe } = this.settings(), parts: DownloadProgress['who'][] = this.state() !== 'loading' ? ['spk'] : onlyMe ? ['vad', 'stt', 'spk'] : ['vad', 'stt'];
    return loadingOf(Object.values(this.downloads()), parts, expectedMb(parts, stt, LANGUAGE));
  });

  private audio: VoiceAudio | null = null;
  private dictation: Dictation | null = null;
  private silences = 0;
  /** cada fala nova ganha um número: a resposta de uma fala antiga é descartada */
  private turn = 0;
  /** idem para cada vez que ele fala: a voz que ainda ia começar não começa depois do "pare de falar" */
  private utterance = 0;
  /** a fala que está chegando começou por cima da voz dele, ou enquanto ele pensava */
  private talkedOver = false;
  /** "Só a minha voz": alguém falou por cima, e ainda não se sabe quem. Até saber, a voz dele fica em pausa e a resposta espera */
  private doubt: { over: Promise<void>; end(): void } | null = null;
  /** nesta resposta já foi outra voz: com uma TV ligada, ele não fica parando a cada frase dela */
  private otherVoiceHeard = false;
  private otherVoiceTimer: ReturnType<typeof setTimeout> | undefined;
  private sleepTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly phonemes = new Map<string, SpokenSentence[]>();
  private readonly browserVoice = new BrowserVoice(LOCALE);
  private readonly mouth = new Mouth(BASE_PATH, { onChange: () => this.syncEngines(), onProgress: file => this.track(file) });
  private readonly ear = new Ear(BASE_PATH, {
    onReady: () => { this.syncEngines(); if (this.on() && this.state() === 'loading' && this.audio?.listening) this.enter(); },
    onFailed: message => this.onEarFailed(message),
    onSpeechStart: () => this.onSpeechStart(),
    onMisfire: () => { this.carryOn(); this.onNothingSaid(); },
    onMaybe: () => this.onMaybe(),
    onOtherVoice: () => this.onOtherVoice(),
    onEnrolling: () => this.calibrationReady.set(this.calibrating()),
    onSample: sample => this.sample.set(sample),
    onFilterFailed: () => this.onFilterFailed(),
    onText: text => this.onText(text.trim()),
    onLevel: level => { if (this.on()) this.level.set(level); },
    onProgress: file => this.track(file),
  });

  constructor() { inject(ReminderService).announce = text => { if (this.on() && !this.calibrating()) void this.say(text); }; }

  /* ---------- ligar e desligar ---------- */

  /** Chame dentro do toque: é o que libera o som no iPhone. */
  async start(): Promise<void> {
    if (!isSecureContext || !navigator.mediaDevices?.getUserMedia) return this.toast.error('O modo voz precisa de https (ou localhost) para usar o microfone.');
    this.on.set(true);
    this.heard.set('');
    this.reply.set('');
    this.silences = 0;
    if (isMobileDevice() && voiceCrashed()) this.goLighter();
    if (this.settings().engine === 'browser' || !canRunVoiceModels()) return this.startWithBrowser();
    this.engine.set('local');
    voiceStarted();
    this.audio ??= new VoiceAudio(BASE_PATH, () => this.syncEngines());
    void this.audio.resume();
    this.browserVoice.unlock();
    this.state.set('loading');
    try {
      this.startEar();
      if (!isMobileDevice()) this.startMouth(); // no celular, um modelo de cada vez: a voz só abre depois do ouvido
      await this.audio.ready;
      await this.audio.openMicrophone();
    } catch (error) {
      this.toast.error(error instanceof DOMException && error.name === 'NotAllowedError' ? 'Permita o microfone para usar o modo voz.' : `Microfone: ${error instanceof Error ? error.message : error}`);
      return this.stop();
    }
    if (!this.on()) return this.audio.closeMicrophone();
    this.ear.connect(this.audio.microphonePort());
    if (this.ear.state === 'ready') this.enter();
  }

  stop(): void {
    if (!this.on()) return;
    this.on.set(false);
    this.calibrating.set(false);
    voiceStopped();
    this.state.set('idle');
    this.turn++;
    clearTimeout(this.sleepTimer);
    this.silence();
    this.dropDictation();
    this.closeMicrophone();
    if (isLightDevice()) this.unload();
    if (this.chat.messages().length) this.chat.open.set(true); // a conversa falada fica no painel do Início
  }

  /** Toque no círculo: acorda, interrompe a fala ou volta a dormir. */
  tap(): void {
    if (this.calibrating()) return;
    if (this.engine() === 'browser') return this.tapWithBrowser();
    switch (this.state()) {
      case 'sleeping': return this.wakeUp();
      case 'speaking': this.turn++; this.silence(); return this.listen();
      case 'listening': if (this.settings().wake) this.sleep();
    }
  }
  toggleMuted(): void { this.muted.update(muted => !muted); if (this.muted()) this.silence(); }

  /* ---------- ajustes ---------- */

  change(changes: Partial<VoiceSettings>): void {
    this.settings.update(settings => ({ ...settings, ...changes }));
    saveVoiceSettings(this.settings());
    if (changes.engine) { this.stop(); setTimeout(() => this.start(), 100); return; }
    if (this.engine() === 'browser') return; // nenhum modelo aberto: vale quando voltar para o do aparelho
    if (changes.voice) this.changeVoice(changes.voice);
    if (changes.stt || changes.device) this.restartEar();
    if ('onlyMe' in changes || changes.rigor) { this.filterFailed.set(false); this.ear.only(voiceFilter(this.settings())); }
    if (changes.wake === false && this.state() === 'sleeping') this.wakeUp();
    if (changes.wake && this.state() === 'listening') this.sleepLater();
  }
  /** Para a conversa e manda o que se fala para a calibragem (tela em voice-calibration/). */
  calibrate(): void {
    this.turn++;
    clearTimeout(this.sleepTimer);
    this.silence();
    this.heard.set('');
    this.reply.set('');
    this.sample.set(null);
    this.calibrationReady.set(false);
    this.calibrating.set(true);
    if (this.state() !== 'loading') this.startCalibration(); // senão, começa quando o ouvido abrir (enter)
  }
  private startCalibration(): void { this.state.set('listening'); this.ear.enroll(true); }
  /** Uma frase da calibragem foi aceita: o som sobe um degrau a cada uma. */
  phraseAccepted(step: number): void { if (!this.muted()) this.audio?.climb(step); }
  endCalibration(): void {
    if (!this.calibrating()) return;
    this.calibrating.set(false);
    this.ear.enroll(false);
    if (this.on() && this.state() !== 'loading') this.wakeUp();
  }
  private changeVoice(voice: string): void {
    if (voice === SYSTEM_VOICE) this.closeMouth();
    else if (this.mouth.state !== 'ready') return this.startMouth(); // ainda vai baixar: sem amostra, para não falar com outra voz
    else this.mouth.preload(voice);
    void this.test();
  }
  /** Da última vez a página morreu com a voz ligada: abre com menos. A escolha fica nos ajustes, e a pessoa pode voltar. */
  private goLighter(): void {
    this.settings.update(settings => lighter(settings, canUseBrowserRecognition()));
    saveVoiceSettings(this.settings());
    this.toast.show(this.settings().engine === 'browser'
      ? 'A voz pesou demais para este celular. Agora quem reconhece a fala é o navegador, que manda o áudio para o Google ou a Apple.'
      : 'A voz pesou demais para este celular da última vez. Abri uma versão mais leve.');
  }
  async test(): Promise<void> {
    if (this.state() !== 'listening' && this.state() !== 'sleeping') return;
    this.ear.strict(true);
    await this.say(t('Oi! Eu sou a voz do Sigo. É assim que eu falo.'));
    this.ear.strict(false);
  }
  /** Começa a voz do zero: joga fora os arquivos guardados e a saída de som, e baixa tudo de novo. Os ajustes e a calibragem ficam. */
  async repair(): Promise<void> {
    this.stop();
    this.unload();
    this.audio?.close();
    this.audio = null;
    await forgetVoiceFiles().catch(() => undefined);
    await this.start();
  }
  private loadSettings(): VoiceSettings { const settings = loadVoiceSettings(); return { ...settings, voice: voiceFor(LANGUAGE, settings.voice) }; }

  /* ---------- motores ---------- */

  private startEar(): void {
    if (this.ear.state !== 'ready') this.filterFailed.set(false);
    this.ear.start({ stt: this.settings().stt, device: voiceDevice(this.settings().device), lang: LANGUAGE, filter: voiceFilter(this.settings()) });
    this.syncEngines();
  }
  private startMouth(): void {
    const { voice } = this.settings();
    if (voice !== SYSTEM_VOICE) this.mouth.start(voice);
    this.syncEngines();
  }
  private closeMouth(): void { this.mouth.stop(); this.forgetDownloads('tts'); this.syncEngines(); }
  /** Celular fraco: devolve a memória ao fechar a voz. Senão o Safari fecha a página quando a pessoa troca de app. */
  private unload(): void { this.ear.stop(); this.forgetDownloads('stt'); this.closeMouth(); }
  private restartEar(): void {
    this.ear.stop();
    this.forgetDownloads('stt');
    this.state.set('loading');
    this.startEar();
    this.ear.connect(this.audio?.microphonePort() ?? null);
  }
  private onEarFailed(message: string): void {
    console.warn('voz: ouvido local falhou:', message);
    if (!this.on()) return;
    this.calibrating.set(false); // as frases lidas não podem virar conversa
    this.closeMicrophone();
    const fallback = canUseBrowserRecognition();
    this.toast.error(`Reconhecimento no aparelho falhou${message ? ': ' + message : ''}. ${fallback ? 'Usando o do navegador.' : ''}`);
    if (fallback) void this.startWithBrowser(); else this.stop();
  }
  private closeMicrophone(): void { this.ear.listen(false); this.audio?.closeMicrophone(); }
  private syncEngines(): void { this.engines.set({ ear: this.ear.device, mouth: this.mouth.state, direct: this.audio?.direct ?? true }); }
  private track(file: DownloadProgress): void { this.downloads.update(files => ({ ...files, [`${file.who}:${file.file}`]: file })); }
  private forgetDownloads(who: 'stt' | 'tts'): void { this.downloads.update(files => Object.fromEntries(Object.entries(files).filter(([key]) => !key.startsWith(who)))); }

  /* ---------- conversa ---------- */

  private enter(): void {
    this.ear.listen(true);
    this.startMouth();
    if (this.calibrating()) return this.startCalibration();
    if (this.settings().wake) this.state.set('sleeping'); else { this.chime('wake'); this.listen(); }
    void this.openDay();
  }
  /** Se foi esta abertura do modo voz que criou o roteiro de hoje, fala o roteiro (mesmo dormindo). */
  private async openDay(): Promise<void> {
    const started = Date.now(), alreadyWritten = this.chat.messages().length > 0, message = await this.chat.openDay();
    if (!message || alreadyWritten || Date.now() - started > 60_000 || !this.on() || !['listening', 'sleeping'].includes(this.state())) return;
    this.heard.set('');
    await this.speakReply(++this.turn, message.content);
  }

  private listen(): void { this.state.set('listening'); this.sleepLater(); }
  private sleepLater(): void {
    clearTimeout(this.sleepTimer);
    if (this.settings().wake) this.sleepTimer = setTimeout(() => { if (this.on() && this.state() === 'listening') this.sleep(); }, AWAKE_MS);
  }
  private sleep(): void { clearTimeout(this.sleepTimer); this.state.set('sleeping'); this.heard.set(''); this.chime('sleep'); }
  private wakeUp(): void { this.heard.set(''); this.reply.set(''); this.chime('wake'); this.listen(); }
  private chime(kind: 'wake' | 'sleep'): void { if (!this.muted()) this.audio?.chime(kind); }

  private onSpeechStart(): void {
    if (!this.on() || this.calibrating()) return;
    if (this.state() === 'sleeping') return this.stirring.set(true); // ainda não é com o Sigo: só um sinal discreto
    clearTimeout(this.sleepTimer);
    this.talkedOver = this.state() === 'speaking' || this.state() === 'thinking';
    if (this.talkedOver) this.interrupt();
    this.state.set('hearing');
  }

  /** Falou por cima: ele cala e larga a resposta que vinha. */
  private interrupt(): void { this.turn++; this.chat.interrupt(); this.silence(); }
  private onMaybe(): void {
    if (!this.on() || this.calibrating()) return;
    if (this.state() === 'listening') return this.sleepLater(); // pode ser a pessoa: não dorme no meio da fala dela
    if (!['speaking', 'thinking'].includes(this.state()) || this.doubt || this.otherVoiceHeard) return;
    this.mouth.hold();
    const timeout = setTimeout(() => this.carryOn(), DOUBT_MS);
    let end = () => {};
    const over = new Promise<void>(resolve => { end = () => { clearTimeout(timeout); resolve(); }; });
    this.doubt = { over, end };
  }
  /** Não era a pessoa: continua de onde parou. */
  private carryOn(): void { if (!this.doubt) return; this.endDoubt(); this.mouth.release(); }
  private endDoubt(): void { this.doubt?.end(); this.doubt = null; }

  private onNothingSaid(): void {
    this.stirring.set(false);
    if (this.on() && this.state() === 'hearing') this.listen();
  }
  /** Era a TV ou outra pessoa: avisa, para não parecer travado, e continua como estava. */
  private onOtherVoice(): void {
    if (!this.on()) return;
    this.otherVoiceHeard ||= !!this.doubt;
    this.carryOn();
    this.otherVoice.set(true);
    clearTimeout(this.otherVoiceTimer);
    this.otherVoiceTimer = setTimeout(() => this.otherVoice.set(false), OTHER_VOICE_MS);
  }
  private onFilterFailed(): void {
    if (!this.on()) return;
    if (this.calibrating()) { this.endCalibration(); return this.toast.error('Não deu para abrir a calibragem. Confira a internet e tente de novo.'); }
    this.filterFailed.set(true);
    this.toast.error('“Só a minha voz” não abriu. Por enquanto, ouço qualquer voz.');
  }
  private onText(text: string): void {
    if (!this.on() || this.calibrating()) return;
    this.stirring.set(false);
    if (this.state() === 'thinking') this.interrupt(); // desligaram "Só a minha voz" no meio da frase: ela chega sem ter interrompido no começo
    if (asksForSilence(text, this.talkedOver)) return this.hush(text);
    const command = text ? afterWakeWord(text) : null;
    if (this.state() === 'sleeping') { if (command === '') this.wakeUp(); else if (command) void this.take(command); return; }
    if (!['hearing', 'listening', 'thinking'].includes(this.state())) return;
    if (!text) return this.onNothingSaid();
    if (command === '') this.wakeUp(); else void this.take(command ?? text);
  }

  /** "Pare de falar": cala e continua ouvindo. A resposta que ele já falava fica escrita. */
  private hush(text: string): void {
    this.turn++;
    this.silence();
    if (this.state() === 'sleeping') return; // era um aviso de lembrete: continua esperando o nome
    this.heard.set(text);
    this.listen();
  }

  private async take(text: string): Promise<void> {
    const turn = ++this.turn;
    clearTimeout(this.sleepTimer);
    this.heard.set(text);
    this.reply.set('');
    if (GOODBYE.test(text)) { this.state.set('speaking'); await this.say(t('Até mais!')); return this.stop(); }
    if (this.settings().wake && REST.test(text)) { this.state.set('speaking'); await this.say(t('Tá bom.')); if (this.isCurrent(turn)) this.sleep(); return; }
    this.state.set('thinking');
    this.otherVoiceHeard = false;
    this.ear.strict(true); // um barulho não larga a resposta, e o ouvido guarda 1 s para não perder o começo da frase
    while (this.chat.busy()) await wait(80); // uma mensagem escrita, ainda sem resposta
    if (!this.isCurrent(turn)) return;
    const reply = await this.chat.send(text, { voice: true });
    await this.doubt?.over;
    if (!this.isCurrent(turn)) return; // falou de novo enquanto eu pensava: vale a fala mais nova
    const content = reply?.content ?? t('Não consegui responder agora.');
    await this.speakReply(turn, content, reply?.speech);
  }
  private isCurrent(turn: number): boolean { return turn === this.turn && this.on(); }

  private async speakReply(turn: number, content: string, speech?: SpokenSentence[]): Promise<void> {
    clearTimeout(this.sleepTimer);
    this.reply.set(content);
    this.state.set('speaking');
    this.ear.strict(true);
    await this.say(content, speech);
    if (!this.isCurrent(turn) || this.state() !== 'speaking') return;
    this.ear.strict(false);
    this.listen();
  }

  /* ---------- falar ---------- */

  /** Termina quando acaba de falar ou é interrompido. */
  private async say(text: string, speech?: SpokenSentence[]): Promise<void> {
    if (this.muted()) return;
    const utterance = ++this.utterance, stillWanted = async () => { await this.doubt?.over; return utterance === this.utterance; };
    if (this.engine() === 'local' && this.mouth.state === 'ready' && this.audio) {
      const sentences = speech?.length && speech.every(isReady) ? speech : (await this.phonemesOf(text)).filter(isReady);
      await this.audio.resume();
      if (!await stillWanted()) return;
      if (sentences.length && this.audio.running) {
        const { voice, speed } = this.settings();
        if (await this.mouth.say(this.audio, sentences.filter(isReady), voice, speed) !== 'failed') return;
      }
    }
    if (await stillWanted() && !this.muted()) await this.browserVoice.say(text, this.settings().speed);
  }
  private async phonemesOf(text: string): Promise<SpokenSentence[]> {
    const key = text.slice(0, 2000), known = this.phonemes.get(key);
    if (known) return known;
    const sentences = await this.assistant.phonemes(key).catch(() => []);
    if (this.phonemes.size > 200) this.phonemes.clear();
    if (sentences.length) this.phonemes.set(key, sentences);
    return sentences;
  }
  private silence(): void { this.utterance++; this.mouth.silence(); this.browserVoice.cancel(); this.ear.strict(false); this.endDoubt(); }

  /* ---------- reserva: o reconhecimento do navegador, uma fala por vez ---------- */

  private async startWithBrowser(): Promise<void> {
    if (!canUseBrowserRecognition()) {
      this.toast.error(hasBrowserRecognition ? 'O modo voz precisa de https (ou localhost) para usar o microfone.' : 'Este navegador não reconhece voz. Use Chrome no Android ou Safari no iPhone.');
      return this.stop();
    }
    this.engine.set('browser');
    this.state.set('speaking');
    await this.say(t('Pode falar.')); // o primeiro som precisa do toque (iPhone)
    void this.listenWithBrowser();
  }
  private async listenWithBrowser(): Promise<void> {
    if (!this.on() || this.engine() !== 'browser') return;
    this.state.set('listening');
    this.heard.set('');
    const dictation = this.dictation = recognizeOnce(LOCALE, partial => this.heard.set(partial));
    if (!dictation) return this.state.set('idle');
    const { text, error } = await dictation.result;
    if (this.dictation !== dictation || !this.on()) return;
    this.dictation = null;
    if (isMicrophoneDenied(error)) { this.toast.error('Permita o microfone para usar o modo voz.'); return this.state.set('idle'); }
    if (error === 'network') { this.toast.error('Sem internet, o navegador não reconhece a fala.'); return this.state.set('idle'); }
    if (!text) return ++this.silences >= MAX_SILENCES ? this.state.set('idle') : this.listenWithBrowser();
    this.silences = 0;
    this.heard.set(text);
    if (asksForSilence(text)) return this.listenWithBrowser();
    if (GOODBYE.test(text)) { await this.say(t('Até mais!')); return this.stop(); }
    this.state.set('thinking');
    const reply = await this.chat.send(text, { voice: true }), content = reply?.content ?? t('Não consegui responder agora.');
    if (!this.on()) return;
    this.reply.set(content);
    this.state.set('speaking');
    await this.say(content);
    await wait(250);
    return this.listenWithBrowser();
  }
  private tapWithBrowser(): void {
    if (this.dictation) return this.dictation.stop();
    if (this.state() === 'speaking') return this.browserVoice.cancel(); // a conversa volta a ouvir sozinha
    this.silences = 0;
    if (this.state() === 'idle') void this.listenWithBrowser();
  }
  private dropDictation(): void { const { dictation } = this; this.dictation = null; dictation?.abort(); }
}
