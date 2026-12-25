// Transformers.js, carregado do servidor do Sigo só quando a voz é usada. Os tipos cobrem só o que os workers usam:
// o pacote do npm traria centenas de MB (o runtime do Node) para dentro do projeto.
import type { Device, DownloadProgress, UsedDevice } from '../voice/protocol';
import { modelFetch } from './model-fetch';

export interface Tensor { readonly data: Float32Array; readonly dims: number[] }
type ModelInputs = Record<string, Tensor>;
export interface Model<Output> { (inputs: ModelInputs): Promise<Output>; dispose?(): Promise<unknown> }
/** o Whisper pede a língua; o Moonshine, o limite do texto */
export type TranscribeOptions = { language: string; task: 'transcribe' } | { max_new_tokens: number };
export interface Transcriber {
  (audio: Float32Array, options: TranscribeOptions): Promise<{ text: string }>;
  dispose(): Promise<unknown>;
}
export interface FileProgress { status: 'initiate' | 'download' | 'progress' | 'done' | 'ready'; file?: string; loaded?: number; total?: number }
export interface LoadOptions {
  device?: UsedDevice; dtype?: string | Record<string, string>; config?: { model_type: string }; model_file_name?: string;
  progress_callback?(progress: FileProgress): void;
}
interface Loader<T> { from_pretrained(repository: string, options: LoadOptions): Promise<T> }
export interface Transformers {
  env: { allowLocalModels: boolean; remoteHost: string; backends?: { onnx?: { wasm?: { wasmPaths?: unknown } } } };
  Tensor: new (type: 'float32' | 'int64', data: Float32Array | BigInt64Array, dims: number[]) => Tensor;
  AutoModel: { from_pretrained<Output>(repository: string, options: LoadOptions): Promise<Model<Output>> };
  AutoProcessor: Loader<(audio: Float32Array) => Promise<ModelInputs>>;
  pipeline(task: 'automatic-speech-recognition', repository: string, options: LoadOptions): Promise<Transcriber>;
}

/** Endereço do app, com o prefixo /prod quando o site vem direto do API Gateway. */
export const ROOT = location.origin + location.pathname.replace(/\/[^/]*$/, '');
const LIBRARY = ROOT + '/ai/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';
const CDN = 'https://cdn.jsdelivr.net/npm/';

// antes de carregar a biblioteca, para valer também para o runtime: sem isso o Safari bloqueia (o porquê está em model-fetch.ts)
self.fetch = modelFetch(self.fetch.bind(self), ROOT);

let library: Transformers | null = null;
/** Para o processador basta o runtime sem a parte da placa de vídeo: metade do tamanho e metade da memória (o Safari compila tudo). */
export async function loadTransformers(device: UsedDevice): Promise<Transformers> {
  if (library) return library;
  const loaded = await import(LIBRARY) as Transformers, { env } = loaded;
  env.allowLocalModels = false;
  env.remoteHost = ROOT + '/ai/hf/';
  // o runtime WebAssembly também vem do servidor do Sigo (o padrão seria a CDN)
  const paths = env.backends?.onnx?.wasm?.wasmPaths;
  if (paths && typeof paths === 'object') {
    const byName = paths as Record<string, string>;
    for (const name of Object.keys(byName)) byName[name] = String(byName[name]).replace(CDN, ROOT + '/ai/npm/').replace('.asyncify.', device === 'wasm' ? '.' : '.asyncify.');
  }
  return library = loaded;
}

const CACHE = 'forja-voz';
/** Um arquivo pequeno do modelo (lista de fonemas ou de pedaços de palavra), guardado no aparelho. */
export async function cachedFile(repository: string, file: string): Promise<Response> {
  const url = `${ROOT}/ai/hf/${repository}/resolve/main/${file}`, cache = await caches.open(CACHE).catch(() => null), saved = await cache?.match(url).catch(() => undefined);
  if (saved) return saved;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`voz indisponível (${response.status})`);
  await cache?.put(url, response.clone()).catch(() => undefined);
  return response;
}
/** Apaga do aparelho os modelos que ele não usa mais: ocupam de dezenas a centenas de MB. */
export async function forgetModels(address: RegExp): Promise<void> {
  for (const name of ['transformers-cache', CACHE]) {
    const cache = await caches.open(name);
    for (const request of await cache.keys()) if (address.test(request.url)) await cache.delete(request);
  }
}

/** Onde rodar de verdade: na placa de vídeo só se deixaram e se houver uma. */
export const pickDevice = async (wanted: Device): Promise<UsedDevice> => (wanted !== 'wasm' && await hasWebGpu() ? 'webgpu' : 'wasm');

async function hasWebGpu(): Promise<boolean> {
  try {
    const { gpu } = navigator as WorkerNavigator & { gpu?: { requestAdapter(): Promise<unknown> } };
    return !!(await gpu?.requestAdapter());
  } catch { return false; }
}

export const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function toProgress(who: DownloadProgress['who'], { status, file, loaded, total }: FileProgress): DownloadProgress | null {
  if (status !== 'progress' || !file) return null; // o 'done' vem sem tamanho, e zeraria o arquivo na conta
  return { type: 'progress', who, file, loaded: loaded ?? total ?? 0, total: total ?? 0 };
}
