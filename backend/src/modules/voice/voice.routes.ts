// Voz. Ouvir (detector de fala + Bem-te-vi, Moonshine ou Whisper) e falar (Paradee) rodam no aparelho, no navegador. O servidor entrega os arquivos
// dos modelos (/ai/..., voice/model-files.ts) e converte texto em fonemas (voice/phonemes.ts). Nenhuma chamada de IA é gasta com áudio.
import { TRANSFORMERS } from '../../../../shared/voice-models.ts';
import { moduleRoutes } from '../../http/router.ts';
import { list, read, text } from '../../http/validate.ts';
import { badRequest } from '../../lib/errors.ts';
import { isEn } from '../../lib/lang.ts';
import { cachedSize, cachedTotal } from '../../voice/model-files.ts';
import { loadPhonemes, phonemesStatus, speechOf, speechOfSentences } from '../../voice/phonemes.ts';

const route = moduleRoutes('voice');
const MAX_TEXT = 8000, MAX_SENTENCES = 50;

loadPhonemes().catch(() => {}); // já na subida: a primeira fala sai sem espera (o erro aparece em GET /api/voice)

const MODELS = [
  { id: 'vad', task: 'detectar fala', repo: 'onnx-community/silero-vad', params: '2M', size_mb: { wasm: 2.2 } },
  { id: 'stt-pt', task: 'ouvir (português)', repo: 'marcelolx/bemtevi', params: '81M', size_mb: { wasm: 48 } },
  { id: 'stt-base', task: 'ouvir (português com palavras em inglês)', repo: 'onnx-community/whisper-base', params: '74M', size_mb: { webgpu: 206, wasm: 77 } },
  { id: 'stt-small', task: 'ouvir (preciso)', repo: 'onnx-community/whisper-small', params: '244M', size_mb: { webgpu: 410, wasm: 249 } },
  { id: 'stt-en', task: 'ouvir (inglês)', repo: 'onnx-community/moonshine-base-ONNX', params: '61M', size_mb: { wasm: 63 } },
  { id: 'speaker', task: 'reconhecer a voz da pessoa (Só a minha voz)', repo: 'onnx-community/wespeaker-voxceleb-resnet34-LM', params: '6.6M', size_mb: { wasm: 6.7 } },
  { id: 'tts-pt', task: 'falar (português)', repo: 'eraldohug/Paradee-8M-PtBr', params: '8M', size_mb: { wasm: 8.5 }, voices: { pf_dora: 'Dora (feminina)', pm_alex: 'Alex (masculina)' } },
  { id: 'tts-en', task: 'falar (inglês)', repo: 'sahilmahendrakar/Paradee-8M-v1.3', params: '8M', size_mb: { wasm: 8.5 }, voices: { am_puck: 'Puck (en-US, male)', af_heart: 'Heart (en-US, female)' } },
];
const toMb = (bytes: number): number => Math.round(bytes / 1e5) / 10;

route('GET', '/api/voice', {
  tag: 'Voice', summary: 'Como a voz funciona: modelos que rodam no aparelho (com tamanho do download), quanto já está guardado no servidor e se o conversor de fonemas está pronto.',
}, () => ({
  runs_on: 'device', runtime: `Transformers.js ${TRANSFORMERS} (WebGPU, ou WebAssembly no processador)`,
  phonemizer: { engine: 'eSpeak NG (pt-br, en-us)', ...phonemesStatus() }, server_cache_mb: toMb(cachedTotal()),
  models: MODELS.map(model => ({ ...model, cached_on_server_mb: toMb(cachedSize(model.repo)) })),
  files: '/ai/hf/<repo>/resolve/main/<arquivo> e /ai/npm/<pacote>: baixados uma vez e servidos pelo servidor',
}));

route('POST', '/api/voice/phonemize', {
  async: true, tag: 'Voice', apps: ['companion'],
  summary: 'Texto (pode ser Markdown) → frases prontas para falar, com os fonemas de cada uma na língua do app. Ou "texts" para converter várias frases já separadas.',
  body: { text: 'Bom dia! Você tem 3 lembretes hoje, o primeiro às 9h.' },
}, async ({ body }) => {
  const { text: markdown, texts } = read(body, { text, texts: list }), lang = isEn() ? 'en' : 'pt';
  if (!markdown && !texts) throw badRequest('Send text or texts');
  await loadPhonemes();
  return { sentences: texts ? speechOfSentences(texts.slice(0, MAX_SENTENCES).map(String), lang) : speechOf(markdown!.slice(0, MAX_TEXT), lang) };
});
