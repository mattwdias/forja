// Fala do Sigo (Web Worker): Paradee 8M, uma versão do Kokoro 82M dez vezes menor e com as mesmas vozes, no processador do aparelho.
// Recebe frases já em fonemas (o servidor converte com o eSpeak NG) e devolve o áudio a 24 kHz, uma frase de cada vez:
// a página começa a tocar a primeira enquanto as próximas são geradas.
import type { MouthCommand, MouthEvent, SayCommand } from '../voice/protocol';
import { toSinglePrecision } from './paradee-file';
import { loadTransformers, messageOf, type Model, ROOT, type Tensor, type Transformers } from './transformers';

const BRAZILIAN = 'eraldohug/Paradee-8M-PtBr', AMERICAN = 'sahilmahendrakar/Paradee-8M-v1.3';
interface VoiceFile { repository: string; file: string; /** o arquivo em inglês tem várias vozes, cada uma com o seu número */ speaker?: number }
const VOICE_FILES: Record<string, VoiceFile> = {
  pf_dora: { repository: BRAZILIAN, file: 'paradee_dora_int8' },
  pm_alex: { repository: BRAZILIAN, file: 'paradee_alex_int8' },
  af_heart: { repository: AMERICAN, file: 'paradee_int8', speaker: 0 },
  am_puck: { repository: AMERICAN, file: 'paradee_int8', speaker: 2 },
};
const OUTPUT_RATE = 24000;
/** o modelo lê até 512 códigos, contando o 0 do começo e o do fim */
const MAX_PHONEMES = 510;
const CACHE = 'forja-voz';

const post = (event: MouthEvent, transfer: Transferable[] = []) => self.postMessage(event, { transfer });

/* ---------- download ---------- */

const download = self.fetch;
/** O Transformers.js guarda no cache o que sai daqui, então o arquivo da voz já vai corrigido. */
self.fetch = async (input, init) => {
  const response = await download(input, init), file = /onnx\/paradee_\w+\.onnx$/.exec(input instanceof Request ? input.url : String(input))?.[0];
  const isProbe = new Headers(init?.headers).has('range'); // só pergunta o tamanho
  return file && response.ok && response.body && !isProbe ? correct(file, response, response.body) : response;
};
async function correct(file: string, { headers }: Response, body: ReadableStream<Uint8Array>): Promise<Response> {
  const total = Number(headers.get('content-length')) || 0, chunks: Uint8Array<ArrayBuffer>[] = [];
  let loaded = 0;
  for (const reader = body.getReader(); ;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(new Uint8Array(value));
    post({ type: 'progress', who: 'tts', file, loaded: loaded += value.length, total: Math.max(total, loaded) });
  }
  const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer());
  toSinglePrecision(bytes);
  return new Response(bytes, { headers: { 'content-type': 'application/octet-stream', 'content-length': String(bytes.length) } });
}

/** O número de cada fonema para o modelo. */
async function loadVocabulary(repository: string): Promise<Record<string, number>> {
  const url = `${ROOT}/ai/hf/${repository}/resolve/main/config.json`, cache = await caches.open(CACHE).catch(() => null);
  let response = await cache?.match(url).catch(() => undefined);
  if (!response) {
    response = await fetch(url);
    if (!response.ok) throw new Error(`voz indisponível (${response.status})`);
    await cache?.put(url, response.clone()).catch(() => undefined);
  }
  return (await response.json() as { vocab: Record<string, number> }).vocab;
}
/** O Kokoro, a voz até dezembro de 2026, ocupava de 92 a 326 MB em cada aparelho. */
async function forgetKokoro(): Promise<void> {
  for (const name of ['transformers-cache', CACHE]) {
    const cache = await caches.open(name);
    for (const request of await cache.keys()) if (request.url.includes('/Kokoro-82M')) await cache.delete(request);
  }
}

/* ---------- voz ---------- */

class Paradee {
  private constructor(private readonly library: Transformers, private readonly vocabulary: Record<string, number>, private readonly model: Model<{ waveform: Tensor }>) {}

  static async load({ repository, file }: VoiceFile): Promise<Paradee> {
    const library = await loadTransformers('wasm'), vocabulary = await loadVocabulary(repository);
    return new Paradee(library, vocabulary, await library.AutoModel.from_pretrained(repository, { config: { model_type: 'custom' }, model_file_name: file, dtype: 'fp32', device: 'wasm' }));
  }
  async speak(phonemes: string, speed: number, speaker?: number): Promise<Float32Array<ArrayBuffer>> {
    const { Tensor } = this.library, codes = [...phonemes].map(phoneme => this.vocabulary[phoneme]).filter(code => code !== undefined).slice(0, MAX_PHONEMES);
    const { waveform } = await this.model({
      input_ids: new Tensor('int64', BigInt64Array.from([0, ...codes, 0], BigInt), [1, codes.length + 2]), speed: new Tensor('float32', new Float32Array([speed]), [1]),
      ...(speaker === undefined ? {} : { voice: new Tensor('int64', BigInt64Array.from([BigInt(speaker)]), [1]) }),
    });
    return new Float32Array(waveform.data);
  }
}

const opened = new Map<string, Promise<Paradee>>();
function open(voice: string): Promise<Paradee> {
  const { file } = VOICE_FILES[voice];
  let paradee = opened.get(file);
  if (!paradee) {
    opened.set(file, paradee = Paradee.load(VOICE_FILES[voice]));
    paradee.catch(() => opened.delete(file)); // a próxima vez tenta de novo
  }
  return paradee;
}
const speak = async ({ ps, voice, speed }: Pick<SayCommand, 'ps' | 'voice' | 'speed'>) => (await open(voice)).speak(ps, speed, VOICE_FILES[voice].speaker);

/* ---------- comandos da página ---------- */

let cancelledBelow = 0;
let speaking = false;
const queue: SayCommand[] = [];

async function speakQueue(): Promise<void> {
  if (speaking) return;
  speaking = true;
  for (let job = queue.shift(); job; job = queue.shift()) {
    const { id, i } = job, start = performance.now();
    if (id < cancelledBelow) continue;
    try {
      const audio = await speak(job);
      if (id >= cancelledBelow) post({ type: 'audio', id, i, audio, sr: OUTPUT_RATE, ms: Math.round(performance.now() - start) }, [audio.buffer]);
    } catch (error) { post({ type: 'sayError', id, i, message: messageOf(error) }); }
  }
  speaking = false;
}

self.onmessage = async ({ data: command }: MessageEvent<MouthCommand>) => {
  switch (command.type) {
    case 'init':
      try {
        await speak({ ps: 'olˈa.', voice: command.voice, speed: 1 }); // aquece
        post({ type: 'ready' });
        void forgetKokoro().catch(() => undefined);
      } catch (error) { post({ type: 'error', message: messageOf(error) }); }
      return;
    case 'voice': open(command.voice).catch(() => undefined); return;
    case 'say': queue.push(command); return speakQueue();
    case 'cancel': cancelledBelow = command.id + 1; queue.length = 0;
  }
};
