// De onde vêm os arquivos de IA da voz, que roda no aparelho: o runtime (Transformers.js + ONNX Runtime Web) e os modelos, cada um na
// revisão testada. O Sigo e o Companion usam esta mesma lista (o Companion a copia daqui). Só passa o que está nela.
export const TRANSFORMERS = '4.3.2';
export const MODEL_REVISIONS: Record<string, string> = {
  'onnx-community/silero-vad': 'e71cae966052b992a7eca6b17738916ce0eca4ec',
  'marcelolx/bemtevi': 'f8f05f54a1b63b8edb8c8886d2b33e3908ea459e',
  'onnx-community/whisper-base': '27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c',
  'onnx-community/whisper-small': '36050c46d777d46dc4b5f43f6d90574fc38f8732',
  'onnx-community/moonshine-base-ONNX': 'b1e9b6aae3c3c7298f10c3798393fdf38e8fbbad',
  'onnx-community/wespeaker-voxceleb-resnet34-LM': '6a61a1833ff2583aabeba044f5c8221f00b67ceb',
  'eraldohug/Paradee-8M-PtBr': '413c93ca4bb77182e5c1962b7a8aded331da8a6a',
  'sahilmahendrakar/Paradee-8M-v1.3': 'b569f5efb789af5ba643a44af348427242ceb784',
};
const RUNTIME_FILES = [
  new RegExp(`^@huggingface/transformers@${TRANSFORMERS.replace(/\./g, '\\.')}/dist/transformers\\.min\\.js$`),
  /^onnxruntime-web@[\w.-]+\/dist\/ort-wasm-simd-threaded(\.asyncify|\.jsep|\.jspi)?\.(mjs|wasm)$/,
];

/** O que a página pede (/ai/hf/<repositório>/resolve/<ramo>/<arquivo> ou /ai/npm/<arquivo>): o endereço de origem e o caminho em que um servidor pode guardar. null: fora da lista. */
export function modelSource(address: string): { url: string; saved: string } | null {
  if (address.split('/').includes('..')) return null;
  const [, repo = '', file = ''] = /^\/ai\/hf\/([\w.-]+\/[\w.-]+)\/resolve\/[\w.-]+\/([\w.-]+(?:\/[\w.-]+)*)$/.exec(address) ?? [], revision = MODEL_REVISIONS[repo];
  if (revision) return { url: `https://huggingface.co/${repo}/resolve/${revision}/${file}`, saved: `hf/${repo}/${revision}/${file}` };
  const [, runtime = ''] = /^\/ai\/npm\/(.+)$/.exec(address) ?? [];
  return RUNTIME_FILES.some(allowed => allowed.test(runtime)) ? { url: `https://cdn.jsdelivr.net/npm/${runtime}`, saved: `npm/${runtime}` } : null;
}
