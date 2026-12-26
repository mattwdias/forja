import type { VoiceSample } from '../voice/enrollment';
import { type EarEvent, FRAME_SAMPLES, SAMPLE_RATE } from '../voice/protocol';
import { isSameVoice, type Moment, similarity, type VoiceFilter, type Voiceprint } from '../voice/voiceprint';

export interface Detector { reset(): void; probability(frame: Float32Array): Promise<number> }
export interface Transcribes { transcribe(audio: Float32Array): Promise<string> }
export interface RecognizesVoice { signature(audio: Float32Array): Promise<Voiceprint> }

const FRAMES_BEFORE = 10;     // 320 ms antes do início
const FRAMES_TO_START = 3;
// com a voz do Sigo tocando, o início só é certo depois de 8 quadros bem claros: guarda ~1 s, para achar onde a fala começou
// de verdade. Sem isso, "pare de falar" chegava como "falar"
const STRICT_FRAMES_BEFORE = 32;
const STRICT_FRAMES_TO_START = 8;
const PAUSE_INSIDE = 6;       // ~190 ms: uma pausa menor que isso ainda é a mesma fala
const SILENCE_TO_END = 20;    // 640 ms de silêncio encerram a fala
const SILENCE_KEPT = 6;       // ~190 ms de silêncio ficam no fim
const MIN_SPEECH_FRAMES = 8;  // menos de 256 ms de fala = barulho
const MAX_FRAMES = 860;       // ~27 s (o Whisper lê até 30 s)
const MAX_QUEUED_FRAMES = 400;
const LEVEL_EVERY = 3;
const VOICE_AT = 0.35;        // menos que isso é silêncio

// só a minha voz: confere a voz durante a fala, em janelas. Com a TV ligada nunca há silêncio, e é assim que se sabe
// onde a pessoa começou e onde parou.
const FIRST_CHECK = 32;       // 1 s de fala
const CHECK_EVERY = 24;       // depois, a cada 768 ms
const CHECK_WINDOW = 47;      // sobre o último 1,5 s
const MISSES_TO_END = 2;      // duas janelas seguidas de outra voz: a pessoa parou de falar
const TAIL_KEPT = 12;         // ~380 ms depois da última janela dela
const OTHERS_KEPT = 94;       // de quem não é ela, só os últimos 3 s
const REPORT_OTHER_EVERY = 6; // com a TV ligada sem parar, avisa a cada ~5 s
const JUST_SPOKE_MS = 15_000;

const SAMPLE_SILENCE = 32;    // na calibragem, 1 s: quem lê faz pausas maiores
const MAX_SAMPLE_FRAMES = 280; // ~9 s: a frase que não acaba é barulho
const NOISE_FRAMES = 16;      // o barulho do lugar é medido na pausa depois da frase

const seconds = (frames: number) => frames * FRAME_SAMPLES / SAMPLE_RATE;
const loudness = (frame: Float32Array) => { let total = 0; for (const sample of frame) total += sample * sample; return Math.sqrt(total / frame.length); };
const quantile = (values: number[], part: number) => [...values].sort((a, b) => a - b)[Math.floor(values.length * part)] ?? 0;
const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

function join(frames: Float32Array[]): Float32Array {
  const audio = new Float32Array(frames.length * FRAME_SAMPLES);
  frames.forEach((frame, i) => audio.set(frame, i * FRAME_SAMPLES));
  return audio;
}

/** Recebe os quadros do microfone, um de cada vez e na ordem, separa as falas e entrega o texto de cada uma. */
export class Listener {
  strict = false;
  /** com filtro, só esta voz conta; as outras nem são transcritas */
  filter: VoiceFilter | null = null;
  recognizer: RecognizesVoice | null = null;

  private on = false;
  /** calibragem: cada fala volta como assinatura da voz, sem texto */
  private enrolling = false;
  private readonly queue: Float32Array[] = [];
  private pumping = false;
  private speaking = false;
  private frames: Float32Array[] = [];
  /** antes de a fala começar: em quais dos quadros guardados havia voz */
  private voiced: boolean[] = [];
  private speechFrames = 0;
  private silentFrames = 0;
  private level = 0;
  private levelCount = 0;

  /** a voz desta fala já foi reconhecida */
  private confirmed = false;
  private untilCheck = FIRST_CHECK;
  private misses = 0;
  private lastScore = -1;
  /** tamanho da fala na última janela em que era ela */
  private lastMatch = 0;
  private lastMatchAt = -Infinity;

  private readonly detector: Detector;
  private readonly speechToText: Transcribes;
  private readonly post: (event: EarEvent) => void;

  // sem "private" no construtor: os testes rodam este arquivo direto no Node, que só tira os tipos
  constructor(detector: Detector, speechToText: Transcribes, post: (event: EarEvent) => void) {
    this.detector = detector;
    this.speechToText = speechToText;
    this.post = post;
  }

  listen(on: boolean): void {
    this.on = on;
    this.queue.length = 0;
    this.restart();
    this.detector.reset();
  }
  enroll(on: boolean): void { this.enrolling = on; this.restart(); }
  push(frame: Float32Array): void {
    if (!this.on) return;
    this.queue.push(frame);
    if (this.queue.length > MAX_QUEUED_FRAMES) this.queue.splice(0, this.queue.length - MAX_QUEUED_FRAMES);
    void this.pump();
  }

  private get filtering(): boolean { return !!this.filter && !!this.recognizer && !this.enrolling; }
  private restart(): void {
    this.speaking = this.confirmed = false;
    this.frames = [];
    this.voiced = [];
    this.speechFrames = this.silentFrames = this.misses = this.lastMatch = 0;
    this.untilCheck = FIRST_CHECK;
    this.lastScore = -1;
  }

  private async pump(): Promise<void> {
    if (this.pumping) return;
    this.pumping = true;
    try { for (let frame = this.queue.shift(); frame; frame = this.queue.shift()) await this.read(frame); }
    catch (error) { this.post({ type: 'error', where: 'vad', message: messageOf(error) }); }
    finally { this.pumping = false; }
  }

  private async read(frame: Float32Array): Promise<void> {
    const probability = await this.detector.probability(frame);
    if (!this.on) return;
    this.reportLevel(frame, probability);
    // enquanto a voz do Sigo toca, só conta como fala uma voz clara e contínua: evita interromper com o eco
    const speechAt = this.strict ? 0.85 : 0.5, framesToStart = this.strict ? STRICT_FRAMES_TO_START : FRAMES_TO_START;
    this.frames.push(frame);
    if (!this.speaking) {
      this.voiced.push(probability >= VOICE_AT);
      const extra = this.frames.length - (this.strict ? STRICT_FRAMES_BEFORE : FRAMES_BEFORE);
      if (extra > 0) { this.frames.splice(0, extra); this.voiced.splice(0, extra); }
      this.speechFrames = probability >= speechAt ? this.speechFrames + 1 : 0;
      if (this.speechFrames >= framesToStart) {
        this.speaking = true;
        this.silentFrames = 0;
        this.frames.splice(0, this.framesBeforeVoice());
        this.post({ type: this.filtering ? 'maybe' : 'start' });
      }
      return;
    }
    if (probability >= VOICE_AT) { this.silentFrames = 0; if (probability >= speechAt) this.speechFrames++; } else this.silentFrames++;
    const [silence, longest] = this.enrolling ? [SAMPLE_SILENCE, MAX_SAMPLE_FRAMES] : [SILENCE_TO_END, MAX_FRAMES];
    if (this.silentFrames >= silence || this.frames.length >= longest) await this.finish();
    else if (this.filtering && --this.untilCheck <= 0 && !this.silentFrames) await this.checkVoice();
  }

  /** Quantos dos quadros guardados sobram: o que veio antes da fala, menos um pedacinho, para não cortar o começo. */
  private framesBeforeVoice(): number {
    let first = this.voiced.length;
    for (let i = first - 1; i >= 0 && first - i <= PAUSE_INSIDE; i--) if (this.voiced[i]) first = i;
    return Math.max(0, first - (FRAMES_BEFORE - FRAMES_TO_START));
  }

  private reportLevel(frame: Float32Array, p: number): void {
    this.level = Math.max(this.level, loudness(frame));
    if (++this.levelCount < LEVEL_EVERY) return;
    this.post({ type: 'level', v: Math.min(1, this.level * 6), p });
    this.levelCount = this.level = 0;
  }

  /* ---------- de quem é a voz ---------- */

  private async isMine(frames: Float32Array[], speechFrames: number, moment: Moment): Promise<boolean> {
    const { filter, recognizer } = this;
    if (!filter || !recognizer) return true;
    const score = similarity(await recognizer.signature(join(frames)), filter.voiceprint), now = performance.now();
    const mine = isSameVoice(score, { rigor: filter.rigor, moment, seconds: seconds(speechFrames), previous: this.lastScore, justSpoke: now - this.lastMatchAt < JUST_SPOKE_MS });
    this.lastScore = score;
    if (mine) this.lastMatchAt = now;
    return mine;
  }

  /** No meio da fala: é ela? Ainda é ela? */
  private async checkVoice(): Promise<void> {
    this.untilCheck = CHECK_EVERY;
    const window = this.frames.slice(-CHECK_WINDOW), mine = await this.isMine(window, this.speechFrames, this.confirmed ? 'going-on' : 'early');
    if (!this.on || !this.speaking) return;
    if (mine) {
      if (!this.confirmed) {
        if (this.misses >= MISSES_TO_END) this.frames = this.frames.slice(-CHECK_WINDOW - FRAMES_BEFORE); // o que veio antes era de outra pessoa
        this.confirmed = true;
        this.post({ type: 'start' });
      }
      this.misses = 0;
      this.lastMatch = this.frames.length;
      return;
    }
    this.misses++;
    if (this.confirmed) {
      if (this.misses < MISSES_TO_END) return;
      this.frames.length = Math.min(this.frames.length, this.lastMatch + TAIL_KEPT);
      return this.finish();
    }
    if (this.misses % REPORT_OTHER_EVERY === MISSES_TO_END) this.post({ type: 'other' });
    if (this.frames.length > OTHERS_KEPT) this.frames = this.frames.slice(-OTHERS_KEPT);
  }

  private async finish(): Promise<void> {
    const frames = this.frames.slice(0, this.frames.length - Math.max(0, this.silentFrames - SILENCE_KEPT));
    const { speechFrames, confirmed } = this, ending = this.frames.slice(-NOISE_FRAMES);
    this.restart();
    this.post({ type: 'end' });
    if (speechFrames < MIN_SPEECH_FRAMES) return this.post({ type: 'misfire' });
    try {
      if (this.enrolling) return this.post({ type: 'sample', ...await this.sample(frames, speechFrames, ending) });
      if (this.filtering && !confirmed) { // acabou antes de dar para conferir, ou a primeira conferida ficou em dúvida
        if (!await this.isMine(frames.slice(FRAMES_BEFORE - FRAMES_TO_START).slice(-OTHERS_KEPT), speechFrames, 'end')) return this.post({ type: 'other' });
        this.post({ type: 'start' });
      }
    } catch (error) { return this.post({ type: 'error', where: 'speaker', message: messageOf(error) }); }
    const audio = join(frames), start = performance.now();
    try {
      const text = await this.speechToText.transcribe(audio);
      this.post({ type: 'text', text, ms: Math.round(performance.now() - start), dur: +(audio.length / SAMPLE_RATE).toFixed(2) });
    } catch (error) { this.post({ type: 'error', where: 'stt', message: messageOf(error) }); }
  }

  private async sample(frames: Float32Array[], speechFrames: number, ending: Float32Array[]): Promise<VoiceSample> {
    if (!this.recognizer) throw new Error('o modelo que reconhece a voz não abriu');
    const speech = frames.slice(FRAMES_BEFORE - FRAMES_TO_START), voice = quantile(speech.map(loudness), 0.75), noise = quantile(ending.map(loudness), 0.5);
    return { voiceprint: await this.recognizer.signature(join(speech)), seconds: seconds(speechFrames), noise: noise / (voice || 1) };
  }
}
