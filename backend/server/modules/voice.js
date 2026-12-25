// Módulo voice. Voz: ouvir (detector de fala + Whisper) e falar (Kokoro) rodam no aparelho, no navegador.
// O servidor entrega os arquivos dos modelos (/ai/...) e converte texto em fonemas para a voz em pt-BR.
// A IA de texto (a sua LLM) só recebe e devolve texto: nenhuma chamada de IA é gasta com áudio.
const route = require('../app').moduleRoute('voice');
const { pick, bad } = require('../util');
const { langNow } = require('../lang');
const F = require('../voz/fonemas');
const A = require('../voz/arquivos');

F.load().catch(() => {}); // carrega o eSpeak NG já na subida: a primeira fala sai sem espera

const MB = n => Math.round(n / 1e5) / 10;
const MODELS = [
  { id: 'vad', task: 'detectar fala', repo: 'onnx-community/silero-vad', params: '2M', size_mb: { wasm: 2.2 } },
  { id: 'stt-tiny', task: 'ouvir (ultra leve)', repo: 'onnx-community/whisper-tiny', params: '39M', size_mb: { webgpu: 120, wasm: 41 } },
  { id: 'stt-base', task: 'ouvir (padrão)', repo: 'onnx-community/whisper-base', params: '74M', size_mb: { webgpu: 206, wasm: 77 } },
  { id: 'stt-small', task: 'ouvir (preciso)', repo: 'onnx-community/whisper-small', params: '244M', size_mb: { webgpu: 410, wasm: 249 } },
  { id: 'tts', task: 'falar', repo: 'onnx-community/Kokoro-82M-v1.0-ONNX', params: '82M', size_mb: { webgpu: 326, wasm: 92 }, voices: { pf_dora: 'Dora (feminina)', pm_alex: 'Alex (masculina)', pm_santa: 'Santa (masculina)', af_heart: 'Heart (en-US, female)', af_bella: 'Bella (en-US, female)', am_michael: 'Michael (en-US, male)' } },
];

route('GET', '/api/voice', { tag: 'Voice', summary: 'Como a voz funciona: modelos que rodam no aparelho (com tamanho do download), quanto já está guardado no servidor e se o conversor de fonemas está pronto.' }, () => {
  const c = A.cached();
  return {
    runs_on: 'device', runtime: `Transformers.js ${A.TRANSFORMERS} (WebGPU, ou WebAssembly no processador)`,
    phonemizer: { engine: 'eSpeak NG (pt-br, en-us)', ...F.status() },
    server_cache_mb: MB(Object.values(c).reduce((a, b) => a + b, 0)),
    models: MODELS.map(m => ({ ...m, cached_on_server_mb: MB(c[m.repo] || 0) })),
    files: '/ai/hf/<repo>/resolve/main/<arquivo> e /ai/npm/<pacote>: baixados uma vez e servidos pelo servidor',
  };
});

route('POST', '/api/voice/phonemize', { tag: 'Voice', async: true, summary: 'Texto (pode ser Markdown) → frases prontas para falar, com os fonemas de cada uma para a voz Kokoro em pt-BR. Ou "texts" para converter várias frases já separadas.', body: { text: 'Bom dia! Você tem 3 lembretes hoje, o primeiro às 9h.' } }, async ({ body }) => {
  const b = pick(body, { text: 'string', texts: 'array' });
  if (!b.text && !b.texts) throw bad('Send text or texts');
  await F.load();
  const lang = langNow(); // en: fonemas do inglês americano (vozes af_/am_ do Kokoro)
  if (b.texts) return { sentences: b.texts.slice(0, 50).map(t => { const text = F.speakable(String(t), lang).slice(0, 600); return { text, ps: F.phonemize(text, lang) }; }) };
  return { sentences: F.speech(b.text.slice(0, 8000), lang) };
});
