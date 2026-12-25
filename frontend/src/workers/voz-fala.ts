// Fala do Sigo (Web Worker): Kokoro 82M com vozes em pt-BR (Dora, Alex, Santa) ou em inglês (Michael, Heart, Bella), no aparelho.
// Recebe frases já em fonemas (o servidor converte com o eSpeak NG) e devolve o áudio a 24 kHz, uma frase de cada vez:
// a página começa a tocar a primeira enquanto as próximas são geradas.
import type { Device, MouthCommand, MouthEvent, SayCommand, UsedDevice } from '../voice/protocol';
import { type FileProgress, loadTransformers, messageOf, type Model, pickDevice, ROOT, type Tensor, toProgress, type Transformers } from './transformers';

const REPOSITORY = 'onnx-community/Kokoro-82M-v1.0-ONNX';
const OUTPUT_RATE = 24000;
const STYLE_SIZE = 256, STYLES = 510;

const post = (event: MouthEvent, transfer: Transferable[] = []) => self.postMessage(event, { transfer });
const progress_callback = (file: FileProgress) => { const event = toProgress('tts', file); if (event) post(event); };

class Kokoro {
  device: UsedDevice = 'wasm';
  private readonly voices = new Map<string, Float32Array>();
  private model: Model<{ waveform: Tensor }> | null = null;

  private constructor(private readonly library: Transformers, private readonly tokenize: (text: string, options: { truncation: boolean }) => { input_ids: Tensor }) {}

  /** Carrega, aquece e confere se sai som de verdade; na dúvida, troca a placa de vídeo pelo processador. */
  static async load(wanted: Device, voice: string): Promise<Kokoro> {
    const device = await pickDevice(wanted), library = await loadTransformers(device);
    const kokoro = new Kokoro(library, await library.AutoTokenizer.from_pretrained(REPOSITORY, { progress_callback }));
    if (device === 'webgpu') try { await kokoro.loadModel('webgpu'); } catch (error) { await kokoro.useProcessor(`não carregou (${messageOf(error)})`); }
    else await kokoro.loadModel('wasm');
    await kokoro.voice(voice);
    await kokoro.speak('olˈa, tˈudʊ bˈAŋ.', voice, 1);
    return kokoro;
  }

  /** Vetor de estilo da voz (510 × 256 números, meio MB), guardado no cache do navegador. */
  async voice(name: string): Promise<Float32Array> {
    const loaded = this.voices.get(name);
    if (loaded) return loaded;
    const url = `${ROOT}/ai/hf/${REPOSITORY}/resolve/main/voices/${name}.bin`, cache = await caches.open('forja-voz').catch(() => null);
    let response = await cache?.match(url).catch(() => undefined);
    if (!response) {
      response = await fetch(url);
      if (!response.ok) throw new Error(`voz ${name} indisponível (${response.status})`);
      await cache?.put(url, response.clone()).catch(() => undefined);
    }
    const style = new Float32Array(await response.arrayBuffer());
    this.voices.set(name, style);
    return style;
  }

  /** Alguns drivers de placa de vídeo devolvem silêncio: aí troca para o processador e tenta de novo. */
  async speak(phonemes: string, voice: string, speed: number): Promise<Float32Array<ArrayBuffer>> {
    if (this.device === 'webgpu') {
      try { const audio = await this.synthesize(phonemes, voice, speed); if (isAudible(audio)) return audio; await this.useProcessor('gerou áudio mudo'); }
      catch (error) { await this.useProcessor(`falhou (${messageOf(error)})`); }
    }
    const audio = await this.synthesize(phonemes, voice, speed);
    if (!isAudible(audio)) throw new Error('o Kokoro gerou áudio mudo');
    return audio;
  }

  private async synthesize(phonemes: string, voice: string, speed: number): Promise<Float32Array<ArrayBuffer>> {
    const { Tensor } = this.library, { input_ids } = this.tokenize(phonemes, { truncation: true });
    const styles = await this.voice(voice), length = input_ids.dims.at(-1)!, offset = STYLE_SIZE * Math.min(Math.max(length - 2, 0), STYLES - 1);
    const { waveform } = await this.model!({
      input_ids, style: new Tensor('float32', styles.slice(offset, offset + STYLE_SIZE), [1, STYLE_SIZE]), speed: new Tensor('float32', new Float32Array([speed]), [1]),
    });
    return new Float32Array(waveform.data);
  }
  /** Na placa de vídeo o fp32 é o que soa certo; no processador o q8 (92 MB) é leve e rápido. */
  private async loadModel(device: UsedDevice): Promise<void> {
    this.model = await this.library.StyleTextToSpeech2Model.from_pretrained(REPOSITORY, { device, dtype: device === 'webgpu' ? 'fp32' : 'q8', progress_callback });
    this.device = device;
  }
  private async useProcessor(reason: string): Promise<void> {
    post({ type: 'warn', message: `A voz na placa de vídeo ${reason}. Usando o processador.` });
    await this.model?.dispose?.().catch(() => undefined);
    await this.loadModel('wasm');
    post({ type: 'device', device: this.device });
  }
}

/** Som de verdade: sem NaN e acima do silêncio. */
function isAudible(audio: Float32Array): boolean {
  let peak = 0;
  for (const sample of audio) { if (!Number.isFinite(sample)) return false; peak = Math.max(peak, Math.abs(sample)); }
  return peak > 0.005;
}

let kokoro: Kokoro | null = null;
let cancelledBelow = 0;
let speaking = false;
const queue: SayCommand[] = [];

async function speakQueue(voice: Kokoro): Promise<void> {
  if (speaking) return;
  speaking = true;
  for (let job = queue.shift(); job; job = queue.shift()) {
    const { id, i } = job, start = performance.now();
    if (id < cancelledBelow) continue;
    try {
      const audio = await voice.speak(job.ps, job.voice, job.speed);
      if (id >= cancelledBelow) post({ type: 'audio', id, i, audio, sr: OUTPUT_RATE, ms: Math.round(performance.now() - start) }, [audio.buffer]);
    } catch (error) { post({ type: 'sayError', id, i, message: messageOf(error) }); }
  }
  speaking = false;
}

self.onmessage = async ({ data: command }: MessageEvent<MouthCommand>) => {
  switch (command.type) {
    case 'init':
      try { kokoro = await Kokoro.load(command.device, command.voice); post({ type: 'ready', device: kokoro.device }); }
      catch (error) { post({ type: 'error', message: messageOf(error) }); }
      return;
    case 'voice': kokoro?.voice(command.voice).catch(() => undefined); return;
    case 'say':
      if (!kokoro) return post({ type: 'sayError', id: command.id, i: command.i, message: 'voz ainda carregando' });
      queue.push(command);
      return speakQueue(kokoro);
    case 'cancel': cancelledBelow = command.id + 1; queue.length = 0;
  }
};
