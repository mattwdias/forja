// Ouvido do Sigo (Web Worker): detector de fala (Silero VAD, 2 MB) + transcrição (Bem-te-vi em português, Moonshine em inglês, ou Whisper), no aparelho.
// O microfone chega aqui direto da AudioWorklet (voz-microfone.ts), em quadros de 512 amostras a 16 kHz (32 ms).
// O detector separa cada fala (listener.ts, com um pedacinho antes, para não cortar o começo) e o texto sai de uma vez.
// Com "Só a minha voz" ligado, um terceiro modelo (speaker.ts) deixa passar só quem calibrou.
import { type EarCommand, type EarEvent, FRAME_SAMPLES, SAMPLE_RATE, type SpeechModel, type UsedDevice, usesWhisper, type VoiceLanguage, type WhisperSize } from '../voice/protocol';
import { forgetVoiceFiles } from '../voice/voice-files';
import type { VoiceFilter } from '../voice/voiceprint';
import { BEM_TE_VI, BemTeVi } from './bem-te-vi';
import { type Detector, Listener, type Transcribes } from './listener';
import { SpeakerModel } from './speaker';
import { type FileProgress, loadTransformers, messageOf, type Model, pickDevice, type Tensor, toProgress, type TranscribeOptions, type Transcriber, type Transformers } from './transformers';

const post = (event: EarEvent) => self.postMessage(event);

/* ---------- downloads ---------- */

/** arquivos que começaram a baixar e não terminaram: vão junto na mensagem de erro */
const pending = new Set<string>();
const pendingText = () => [...pending].sort((a, b) => Number(b.endsWith('.onnx')) - Number(a.endsWith('.onnx'))).slice(0, 2).join(', ');

function track(who: 'vad' | 'stt' | 'spk'): (progress: FileProgress) => void {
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
interface DetectorOutput { output: Tensor; stateN: Tensor }

/** Silero v5: diz a chance de haver voz em cada quadro. */
class SpeechDetector implements Detector {
  private state!: Tensor;
  private context = new Float32Array(CONTEXT_SAMPLES);
  /** o modelo espera 64 amostras do quadro anterior + 512 novas; se não aceitar, usa só as 512 */
  private withContext = true;
  private readonly rate: Tensor;

  private constructor(private readonly library: Transformers, private readonly model: Model<DetectorOutput>) {
    this.rate = new library.Tensor('int64', BigInt64Array.from([BigInt(SAMPLE_RATE)]), []);
    this.reset();
  }
  static async load(library: Transformers): Promise<SpeechDetector> {
    const options = { config: { model_type: 'custom' }, dtype: 'fp32', device: 'wasm', progress_callback: track('vad') } as const;
    return new SpeechDetector(library, await library.AutoModel.from_pretrained<DetectorOutput>('onnx-community/silero-vad', options));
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

interface Engine { repository: string; device: UsedDevice; precision: string | Record<string, string>; options(seconds: number): TranscribeOptions }

const whisper = (size: WhisperSize, device: UsedDevice, lang: VoiceLanguage): Engine => ({
  repository: `onnx-community/whisper-${size}`, device,
  precision: device === 'webgpu'
    ? { encoder_model: size === 'small' ? 'fp16' : 'fp32', decoder_model_merged: 'q4' }
    : { encoder_model: 'q8', decoder_model_merged: 'q8' },
  options: () => ({ language: lang === 'en' ? 'english' : 'portuguese', task: 'transcribe' }),
});
/**
 * Só inglês. No processador é de 4 a 10 vezes mais rápido que o Whisper base e erra menos. O tiny (28 MB) não serve: devolve
 * vazio em comandos curtos. Sem o limite do texto, o Transformers.js usa 6 por segundo de áudio e corta uma frase curta no meio.
 */
const MOONSHINE: Engine = {
  repository: 'onnx-community/moonshine-base-ONNX', device: 'wasm', precision: 'q8',
  options: seconds => ({ max_new_tokens: Math.ceil(seconds * 6.5) + 12 }),
};

/** frases que o Whisper inventa em silêncio ou barulho (vício de legendas de vídeo) */
const INVENTED = /amara\.org|legendas? (pela|por|feitas)|inscreva-se|se inscreva|obrigad[oa] por assistir|ative o sininho|^\W*$|^\s*[[(♪*].*[\])♪*]\s*$/i;

class SpeechToText implements Transcribes {
  private constructor(private readonly model: Transcriber, readonly engine: Engine) {}

  static async load(library: Transformers, engine: Engine): Promise<SpeechToText> {
    const { repository, device, precision } = engine;
    const model = await library.pipeline('automatic-speech-recognition', repository, { device, progress_callback: track('stt'), dtype: precision });
    const speechToText = new SpeechToText(model, engine);
    await speechToText.transcribe(new Float32Array(SAMPLE_RATE)); // aquece (compila os shaders na primeira vez)
    return speechToText;
  }
  async transcribe(audio: Float32Array): Promise<string> {
    const text = String((await this.model(audio, this.engine.options(audio.length / SAMPLE_RATE))).text || '').trim();
    return INVENTED.test(text) || !/[a-zà-ú0-9]/i.test(text) ? '' : text;
  }
}

interface Ready { speechToText: Transcribes; device: UsedDevice; model: string }
const ready = (speechToText: SpeechToText): Ready => ({ speechToText, device: speechToText.engine.device, model: speechToText.engine.repository });

async function loadBemTeVi(library: Transformers): Promise<Ready> {
  const speechToText = await retry(() => BemTeVi.load(library, track('stt')));
  await speechToText.transcribe(new Float32Array(SAMPLE_RATE)); // aquece
  void forgetVoiceFiles(/\/whisper-/).catch(() => undefined); // quem ouvia até dezembro de 2026
  return { speechToText, device: 'wasm', model: BEM_TE_VI };
}
async function loadSpeechToText(library: Transformers, wanted: SpeechModel, device: UsedDevice, lang: VoiceLanguage): Promise<Ready> {
  if (!usesWhisper(lang, wanted)) return lang === 'pt' ? loadBemTeVi(library) : ready(await retry(() => SpeechToText.load(library, MOONSHINE)));
  if (device === 'webgpu') {
    try { return ready(await retry(() => SpeechToText.load(library, whisper(wanted, 'webgpu', lang)))); }
    catch (error) { post({ type: 'warn', message: 'WebGPU falhou no reconhecimento, usando o processador: ' + messageOf(error) }); }
  }
  return ready(await retry(() => SpeechToText.load(library, whisper(wanted, 'wasm', lang))));
}

/* ---------- comandos da página ---------- */

let listener: Listener | null = null;

let library: Transformers | null = null;
let speaker: Promise<SpeakerModel> | null = null;

/** Abre o modelo que reconhece a voz só quando ele é preciso: ligaram "Só a minha voz" ou vão calibrar. */
async function useSpeaker(): Promise<void> {
  if (!listener || !library) return;
  const opened = library;
  try { listener.recognizer = await (speaker ??= retry(() => SpeakerModel.load(opened, track('spk')))); }
  catch (error) { speaker = null; post({ type: 'error', where: 'speaker', message: messageOf(error) }); }
}
/** o último pedido da página: pode chegar enquanto os modelos ainda abrem, ou mudar enquanto o da voz baixa */
let wantedFilter: VoiceFilter | null = null;
async function setFilter(filter: VoiceFilter | null): Promise<void> {
  wantedFilter = filter;
  if (filter) await useSpeaker();
  if (listener) listener.filter = wantedFilter;
}
let enrolling = false;
async function enroll(on: boolean): Promise<void> {
  enrolling = on;
  if (on) await useSpeaker();
  if (!listener || enrolling !== on || (on && !listener.recognizer)) return; // desistiram enquanto o modelo abria, ou ele não abriu
  listener.enroll(on);
  if (on) post({ type: 'enrolling' });
}

async function start({ stt, device, lang, filter }: Extract<EarCommand, { type: 'init' }>): Promise<void> {
  wantedFilter = filter;
  try {
    const used = usesWhisper(lang, stt) ? await pickDevice(device) : 'wasm', opened = library = await retry(() => loadTransformers(used)), detector = await retry(() => SpeechDetector.load(opened));
    const { speechToText, ...engine } = await loadSpeechToText(opened, stt, used, lang);
    listener = new Listener(detector, speechToText, post);
    await setFilter(wantedFilter); // antes de avisar que está pronto: senão a primeira fala passaria sem conferir
    post({ type: 'ready', ...engine });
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
    case 'filter': return setFilter(command.filter);
    case 'enroll': return enroll(command.on);
  }
};
