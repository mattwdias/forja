// Testes da rede dos workers de voz (src/workers/model-fetch.ts). Rodar: npm run test:unit
//
// Protegem um bug que só aparece no Safari: os modelos de voz (/ai/...) passam por redirecionamentos até a CDN do
// Hugging Face, que responde "Access-Control-Allow-Origin: *". Se o pedido sair com credenciais ou com um cabeçalho
// fora da lista simples do CORS (o Transformers.js manda "Range: bytes=0-0"), o Safari bloqueia e o modo voz mostra
// "Reconhecimento no aparelho falhou: Load failed". O Chrome não mostra o problema, e com CDN (sem redirecionamento)
// ele também some, então só um teste segura quem trocar a infraestrutura ou atualizar a biblioteca.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { modelFetch, simpleHeadersOnly } from '../src/workers/model-fetch.ts';

interface Call { url: unknown; init: RequestInit }
const SIMPLE = ['accept', 'accept-language', 'content-language'];

/** O Safari de verdade, para os pedidos de /ai: credenciais ou cabeçalho que exige pré-checagem = bloqueado. */
function safari(calls: Call[], root = 'https://x.com/prod'): typeof fetch {
  return async (url, init = {}) => {
    calls.push({ url, init });
    if (String(url).startsWith(root + '/ai/')) {
      if (init.credentials !== 'omit') throw new TypeError('Load failed (Credentials flag is true, but Access-Control-Allow-Origin is *)');
      for (const [name] of new Headers(init.headers)) if (!SIMPLE.includes(name)) throw new TypeError(`Load failed (pré-checagem bloqueada: ${name})`);
    }
    return new Response();
  };
}

// os dois endereços em que o app roda: direto no API Gateway (/prod) e na raiz (computador ou CDN)
for (const root of ['https://abc.execute-api.sa-east-1.amazonaws.com/prod', 'https://forja.exemplo.com']) {
  const where = new URL(root).pathname;

  test(`sondagem do Transformers.js passa no Safari (${where})`, async () => {
    const calls: Call[] = [], load = modelFetch(safari(calls, root), root);
    // exatamente o que a biblioteca faz antes de baixar cada modelo
    const response = await load(`${root}/ai/hf/onnx-community/silero-vad/resolve/main/onnx/model.onnx`, { method: 'GET', headers: new Headers({ Range: 'bytes=0-0' }), cache: 'no-store' });
    assert.equal(response.status, 200);
    assert.equal(calls[0].init.credentials, 'omit');
    assert.equal(calls[0].init.cache, 'no-store');
    assert.equal(new Headers(calls[0].init.headers).has('range'), false);
  });

  test(`download do modelo e do runtime sem opções passa no Safari (${where})`, async () => {
    const calls: Call[] = [], load = modelFetch(safari(calls, root), root);
    await load(`${root}/ai/hf/onnx-community/whisper-base/resolve/main/onnx/decoder_model_merged_quantized.onnx`);
    await load(`${root}/ai/npm/onnxruntime-web@1.31.0/dist/ort-wasm-simd-threaded.asyncify.wasm`, { credentials: 'same-origin' });
    await load(new Request(`${root}/ai/hf/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/voices/pf_dora.bin`, { headers: { 'X-Qualquer': '1' } }));
    assert.equal(calls.length, 3);
    for (const { init } of calls) { assert.equal(init.credentials, 'omit'); assert.deepEqual([...new Headers(init.headers)], []); }
  });

  test(`pedidos fora de /ai ficam como estão (${where})`, async () => {
    const calls: Call[] = [], load = modelFetch(safari(calls, root), root), init: RequestInit = { headers: { Authorization: 'Bearer x' }, credentials: 'include' };
    await load(`${root}/api/voice/phonemes`, init);
    await load('https://outro-site.com/ai/x.onnx', init);
    assert.equal(calls[0].init, init);
    assert.equal(calls[1].init, init);
  });
}

test('sem o wrapper, o Safari simulado bloqueia (o teste pega a falha de verdade)', async () => {
  const load = safari([]);
  await assert.rejects(load('https://x.com/prod/ai/hf/a/resolve/main/onnx/model.onnx', { headers: new Headers({ Range: 'bytes=0-0' }) }), /Load failed/);
  await assert.rejects(load('https://x.com/prod/ai/hf/a/resolve/main/onnx/model.onnx'), /Credentials flag/);
});

test('simpleHeadersOnly guarda só os cabeçalhos que não pedem pré-checagem', () => {
  const headers = simpleHeadersOnly({ Accept: '*/*', 'Accept-Language': 'pt-BR', Range: 'bytes=0-0', Authorization: 'x', 'Content-Type': 'application/json' });
  assert.deepEqual([...headers].map(([name]) => name).sort(), ['accept', 'accept-language']);
});

test('os workers de voz trocam o fetch antes de carregar a biblioteca, e só por aqui', () => {
  const source = (name: string) => readFileSync(new URL(`../src/workers/${name}.ts`, import.meta.url), 'utf8');
  const shared = source('transformers'), replaced = shared.indexOf('self.fetch = modelFetch(self.fetch.bind(self), ROOT);'), loaded = shared.indexOf('await import(LIBRARY)');
  assert.ok(replaced > 0, 'transformers.ts não troca o self.fetch');
  assert.ok(loaded > replaced, 'transformers.ts carrega a biblioteca antes de trocar o fetch');
  for (const worker of ['voz-ouvido', 'voz-fala']) {
    assert.match(source(worker), /from '\.\/transformers'/, `${worker} não usa transformers.ts`);
    assert.doesNotMatch(source(worker), /transformers\.min\.js|env\.fetch\s*=/, `${worker} carrega a biblioteca por conta própria: use o transformers.ts`);
  }
});
