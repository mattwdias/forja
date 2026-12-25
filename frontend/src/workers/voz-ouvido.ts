// Ouvido do Sigo (Web Worker): detector de fala (Silero VAD, 2 MB) + transcrição (Whisper), no aparelho.
// O microfone chega aqui direto da AudioWorklet (voz-microfone.ts), em quadros de 512 amostras a 16 kHz (32 ms).
// O detector separa cada fala (com um pedacinho antes, para não cortar o começo) e o Whisper transcreve.
import { type EarCommand, type EarEvent, FRAME_SAMPLES, SAMPLE_RATE, type SpeechModel, type UsedDevice } from '../voice/protocol';
import { type FileProgress, loadTransformers, messageOf, type Model, pickDevice, type Tensor, toProgress, type Transcriber, type Transformers } from './transformers';

const post = (event: EarEvent) => self.postMessage(event);

/* ---------- downloads ---------- */

/** arquivos que começaram a baixar e não terminaram: vão junto na mensagem de erro */
const pending = new Set<string>();
const pendingText = () => [...pending].sort((a, b) => Number(b.endsWith('.onnx')) - Number(a.endsWith('.onnx'))).slice(0, 2).join(', ');

function track(who: 'vad' | 'stt'): (progress: FileProgress) => void {
  return progress => {
    if (progress.file) progress.status === 'done' ? pending.delete(progress.file) : pending.add(progress.file);
    const event = toProgress(who, progress);
    if (event) post(event);
  };
}
/** "Load failed" no Safari, "Failed to fetch" no Chrome */
const isNetworkError = (error: unknown) => /load failed|failed to fetch|networkerror|network connection|network error|aborted/i.test(messageOf(error));

/** Download que cai no meio tenta de novo; o que já tinha baixado fica no cache do Transformers.js. */
async function retry<T>(load: () => Promise<T>, tries = 3): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try { return await load(); }
    catch (error) {
      if (attempt >= tries || !isNetworkError(error)) throw error;
      post({ type: 'warn', message: `download caiu (${pendingText() || 'runtime'}), tentando de novo (${attempt + 1}/${tries})` });
      pending.clear();
      await new Promise(resolve => setTimeout(resolve, 1500 * attempt));
    }
  }
}

/* ---------- detector de fala ---------- */

const CONTEXT_SAMPLES = 64;

/** Silero v5: diz a chance de haver voz em cada quadro. */
class SpeechDetector {
  private state!: Tensor;
  private context = new Float32Array(CONTEXT_SAMPLES);
  /** o modelo espera 64 amostras do quadro anterior + 512 novas; se não aceitar, usa só as 512 */
  private withContext = true;
  private readonly rate: Tensor;

  private constructor(private readonly library: Transformers, private readonly model: Model<{ output: Tensor; stateN: Tensor }>) {
    this.rate = new library.Tensor('int64', BigInt64Array.from([BigInt(SAMPLE_RATE)]), []);
    this.reset();
  }
  static async load(library: Transformers): Promise<SpeechDetector> {
    const options = { config: { model_type: 'custom' }, dtype: 'fp32', device: 'wasm', progress_callback: track('vad') } as const;
    return new SpeechDetector(library, await library.AutoModel.from_pretrained('onnx-community/silero-vad', options));
  }

  reset(): void {
    this.state = new this.library.Tensor('float32', new Float32Array(2 * 128), [2, 1, 128]);
    this.context.fill(0);
  }
  async probability(frame: Float32Array): Promise<number> {
    let input = frame;
    if (this.withContext) { input = new Float32Array(CONTEXT_SAMPLES + FRAME_SAMPLES); input.set(this.context); input.set(frame, CONTEXT_SAMPLES); }
    try {
      const { output, stateN } = await this.model({ input: new this.library.Tensor('float32', input, [1, input.length]), sr: this.rate, state: this.state });
      this.state = stateN;
      this.context = frame.slice(-CONTEXT_SAMPLES);
      return output.data[0];
    } catch (error) {
      if (!this.withContext) throw error;
      this.withContext = false;
      this.reset();
      return this.probability(frame);
    }
  }
}

/* ---------- transcrição ---------- */

const WHISPER: Record<SpeechModel, string> = { tiny: 'onnx-community/whisper-tiny', base: 'onnx-community/whisper-base', small: 'onnx-community/whisper-small' };
/**
 * No processador os modelos vão compactados (q8), menos o encoder do tiny: compactado, ele erra mais palavras do que acerta em
 * português (160% de erro, contra 25% inteiro) e só economiza 23 MB.
 */
const precision = (size: SpeechModel, device: UsedDevice) => device === 'webgpu'
  ? { encoder_model: size === 'small' ? 'fp16' : 'fp32', decoder_model_merged: 'q4' }
  : { encoder_model: size === 'tiny' ? 'fp32' : 'q8', decoder_model_merged: 'q8' };
/** frases que o Whisper inventa em silêncio ou barulho (vício de legendas de vídeo) */
const INVENTED = /amara\.org|legendas? (pela|por|feitas)|inscreva-se|se inscreva|obrigad[oa] por assistir|ative o sininho|^\W*$|^\s*[[(♪*].*[\])♪*]\s*$/i;

class Whisper {
  private constructor(private readonly model: Transcriber, readonly device: UsedDevice, readonly repository: string, private readonly language: string) {}

  static async load(library: Transformers, size: SpeechModel, wanted: UsedDevice, language: string): Promise<Whisper> {
    const repository = WHISPER[size] ?? WHISPER.base;
    const load = (device: UsedDevice) => library.pipeline('automatic-speech-recognition', repository, {
      device, progress_callback: track('stt'), dtype: precision(size, device),
    });
    let device = wanted, model: Transcriber;
    try { model = await load(device); }
    catch (error) {
      if (device === 'wasm') throw error;
      post({ type: 'warn', message: 'WebGPU falhou no reconhecimento, usando o processador: ' + messageOf(error) });
      model = await load(device = 'wasm');
    }
    const whisper = new Whisper(model, device, repository, language);
    await whisper.transcribe(new Float32Array(SAMPLE_RATE)); // aquece (compila os shaders na primeira vez)
    return whisper;
  }

  async transcribe(audio: Float32Array): Promise<string> {
    const text = String((await this.model(audio, { language: this.language, task: 'transcribe' })).text || '').trim();
    return INVENTED.test(text) || !/[a-zà-ú0-9]/i.test(text) ? '' : text;
  }
}

/* ---------- separar as falas ---------- */

const FRAMES_BEFORE = 10;     // 320 ms antes do início
const SILENCE_TO_END = 20;    // 640 ms de silêncio encerram a fala
const SILENCE_KEPT = 6;       // ~190 ms de silêncio ficam no fim
const MIN_SPEECH_FRAMES = 8;  // menos de 256 ms de fala = barulho
const MAX_FRAMES = 860;       // ~27 s (o Whisper lê até 30 s)
const MAX_QUEUED_FRAMES = 400;
const LEVEL_EVERY = 3;

const loudness = (frame: Float32Array) => { let total = 0; for (const sample of frame) total += sample * sample; return Math.sqrt(total / frame.length); };

/** Recebe os quadros do microfone, um de cada vez e na ordem, e avisa quando alguém fala. */
class Listener {
  strict = false;
  private on = false;
  private readonly queue: Float32Array[] = [];
  private pumping = false;
  private speaking = false;
  private frames: Float32Array[] = [];
  private speechFrames = 0;
  private silentFrames = 0;
  private level = 0;
  private levelCount = 0;

  constructor(private readonly detector: SpeechDetector, private readonly whisper: Whisper) {}

  listen(on: boolean): void {
    this.on = on;
    this.queue.length = 0;
    this.restart();
    this.detector.reset();
  }
  push(frame: Float32Array): void {
    if (!this.on) return;
    this.queue.push(frame);
    if (this.queue.length > MAX_QUEUED_FRAMES) this.queue.splice(0, this.queue.length - MAX_QUEUED_FRAMES);
    void this.pump();
  }

  private restart(): void { this.speaking = false; this.frames = []; this.speechFrames = 0; this.silentFrames = 0; }

  private async pump(): Promise<void> {
    if (this.pumping) return;
    this.pumping = true;
    try { for (let frame = this.queue.shift(); frame; frame = this.queue.shift()) await this.read(frame); }
    catch (error) { post({ type: 'error', where: 'vad', message: messageOf(error) }); }
    finally { this.pumping = false; }
  }

  private async read(frame: Float32Array): Promise<void> {
    const probability = await this.detector.probability(frame);
    if (!this.on) return;
    this.reportLevel(frame, probability);
    // enquanto a voz do Sigo toca, só conta como fala uma voz clara e contínua: evita interromper com o eco
    const speechAt = this.strict ? 0.85 : 0.5, framesToStart = this.strict ? 8 : 3;
    this.frames.push(frame);
    if (!this.speaking) {
      if (this.frames.length > FRAMES_BEFORE) this.frames.shift();
      this.speechFrames = probability >= speechAt ? this.speechFrames + 1 : 0;
      if (this.speechFrames >= framesToStart) { this.speaking = true; this.silentFrames = 0; post({ type: 'start' }); }
      return;
    }
    if (probability >= 0.35) { this.silentFrames = 0; if (probability >= speechAt) this.speechFrames++; } else this.silentFrames++;
    if (this.silentFrames >= SILENCE_TO_END || this.frames.length >= MAX_FRAMES) await this.finish();
  }

  private reportLevel(frame: Float32Array, p: number): void {
    this.level = Math.max(this.level, loudness(frame));
    if (++this.levelCount < LEVEL_EVERY) return;
    post({ type: 'level', v: Math.min(1, this.level * 6), p });
    this.levelCount = this.level = 0;
  }

  private async finish(): Promise<void> {
    const frames = this.frames.slice(0, this.frames.length - Math.max(0, this.silentFrames - SILENCE_KEPT)), wasSpeech = this.speechFrames >= MIN_SPEECH_FRAMES;
    this.restart();
    post({ type: 'end' });
    if (!wasSpeech) return post({ type: 'misfire' });
    const audio = new Float32Array(frames.length * FRAME_SAMPLES), start = performance.now();
    frames.forEach((frame, i) => audio.set(frame, i * FRAME_SAMPLES));
    try {
      const text = await this.whisper.transcribe(audio);
      post({ type: 'text', text, ms: Math.round(performance.now() - start), dur: +(audio.length / SAMPLE_RATE).toFixed(2) });
    } catch (error) { post({ type: 'error', where: 'stt', message: messageOf(error) }); }
  }
}

let listener: Listener | null = null;

async function start({ stt, device, lang }: Extract<EarCommand, { type: 'init' }>): Promise<void> {
  try {
    const used = await pickDevice(device), library = await retry(() => loadTransformers(used)), detector = await retry(() => SpeechDetector.load(library));
    const whisper = await retry(() => Whisper.load(library, stt, used, lang === 'en' ? 'english' : 'portuguese'));
    listener = new Listener(detector, whisper);
    post({ type: 'ready', device: whisper.device, model: whisper.repository });
  } catch (error) {
    const message = messageOf(error);
    post({ type: 'error', where: 'load', message: isNetworkError(error) && pending.size ? `${message} (baixando ${pendingText()})` : message });
  }
}

self.onmessage = ({ data: command }: MessageEvent<EarCommand>) => {
  switch (command.type) {
    case 'init': return start(command);
    case 'mic': command.port.onmessage = ({ data }: MessageEvent<Float32Array>) => listener?.push(data); return;
    case 'listen': return listener?.listen(command.on);
    case 'strict': if (listener) listener.strict = command.on; return;
  }
};
