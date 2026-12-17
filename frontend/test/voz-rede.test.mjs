// Testes da rede dos workers de voz (frontend/public/voz-rede.js). Rodar: npm run test:unit
//
// Protegem um bug que só aparece no Safari: os modelos de voz (/ai/...) passam por redirecionamentos até a CDN do
// Hugging Face, que responde "Access-Control-Allow-Origin: *". Se o pedido sair com credenciais ou com um cabeçalho
// fora da lista simples do CORS (o Transformers.js manda "Range: bytes=0-0"), o Safari bloqueia e o modo voz mostra
// "Reconhecimento no aparelho falhou: Load failed". O Chrome não mostra o problema, e com CDN (sem redirecionamento)
// ele também some, então só um teste segura quem trocar a infraestrutura ou atualizar a biblioteca.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const pub = f => fileURLToPath(new URL(`../public/${f}`, import.meta.url));
// voz-rede.js é um módulo de navegador servido como .js: importa pelo conteúdo, como módulo
const { fetchModelos, soSimples } = await import('data:text/javascript,' + encodeURIComponent(readFileSync(pub('voz-rede.js'), 'utf8')));

// o Safari de verdade, para os pedidos de /ai: credenciais ou cabeçalho que exige pré-checagem = bloqueado
const SAFARI_BLOQUEIA = new Set(['range', 'authorization', 'user-agent', 'x-requested-with', 'cache-control']);
function safari(chamadas, root = 'https://x.com/prod') {
  return async (url, init = {}) => {
    chamadas.push({ url, init });
    const h = new Headers(init.headers);
    if (String(url).startsWith(root + '/ai/')) {
      if (init.credentials !== 'omit') throw new TypeError('Load failed (Credentials flag is true, but Access-Control-Allow-Origin is *)');
      for (const [k] of h) if (SAFARI_BLOQUEIA.has(k) || !['accept', 'accept-language', 'content-language'].includes(k)) throw new TypeError(`Load failed (pré-checagem bloqueada: ${k})`);
    }
    return { ok: true, status: 200, url };
  };
}

// os dois endereços em que o app roda: direto no API Gateway (/prod) e na raiz (computador ou CDN)
for (const ROOT of ['https://abc.execute-api.sa-east-1.amazonaws.com/prod', 'https://forja.exemplo.com']) {
  test(`sondagem do Transformers.js passa no Safari (${new URL(ROOT).pathname})`, async () => {
    const chamadas = [], f = fetchModelos(safari(chamadas, ROOT), ROOT);
    // exatamente o que a biblioteca faz antes de baixar cada modelo
    const r = await f(`${ROOT}/ai/hf/onnx-community/silero-vad/resolve/main/onnx/model.onnx`, { method: 'GET', headers: new Headers({ Range: 'bytes=0-0' }), cache: 'no-store' });
    assert.equal(r.status, 200);
    assert.equal(chamadas[0].init.credentials, 'omit');
    assert.equal(chamadas[0].init.cache, 'no-store');
    assert.equal(new Headers(chamadas[0].init.headers).has('range'), false);
  });

  test(`download do modelo e do runtime sem opções passa no Safari (${new URL(ROOT).pathname})`, async () => {
    const chamadas = [], f = fetchModelos(safari(chamadas, ROOT), ROOT);
    await f(`${ROOT}/ai/hf/onnx-community/whisper-base/resolve/main/onnx/decoder_model_merged_quantized.onnx`);
    await f(`${ROOT}/ai/npm/onnxruntime-web@1.31.0/dist/ort-wasm-simd-threaded.asyncify.wasm`, { credentials: 'same-origin' });
    await f(new Request(`${ROOT}/ai/hf/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/voices/pf_dora.bin`, { headers: { 'X-Qualquer': '1' } }));
    assert.equal(chamadas.length, 3);
    for (const c of chamadas) { assert.equal(c.init.credentials, 'omit'); assert.deepEqual([...new Headers(c.init.headers)], []); }
  });

  test(`pedidos fora de /ai ficam como estão (${new URL(ROOT).pathname})`, async () => {
    const chamadas = [], f = fetchModelos(safari(chamadas, ROOT), ROOT), init = { headers: { Authorization: 'Bearer x' }, credentials: 'include' };
    await f(`${ROOT}/api/voice/phonemes`, init);
    await f('https://outro-site.com/ai/x.onnx', init);
    assert.equal(chamadas[0].init, init);
    assert.equal(chamadas[1].init, init);
  });
}

test('sem o wrapper, o Safari simulado bloqueia (o teste pega a falha de verdade)', async () => {
  const f = safari([]);
  await assert.rejects(f('https://x.com/prod/ai/hf/a/resolve/main/onnx/model.onnx', { headers: new Headers({ Range: 'bytes=0-0' }) }), /Load failed/);
  await assert.rejects(f('https://x.com/prod/ai/hf/a/resolve/main/onnx/model.onnx'), /Credentials flag/);
});

test('soSimples guarda só os cabeçalhos que não pedem pré-checagem', () => {
  const h = soSimples({ Accept: '*/*', 'Accept-Language': 'pt-BR', Range: 'bytes=0-0', Authorization: 'x', 'Content-Type': 'application/json' });
  assert.deepEqual([...h].map(([k]) => k).sort(), ['accept', 'accept-language']);
});

test('os dois workers de voz instalam o wrapper antes de carregar a biblioteca', () => {
  for (const w of ['voz-ouvido.js', 'voz-fala.js']) {
    const src = readFileSync(pub(w), 'utf8');
    assert.match(src, /import \{ fetchModelos \} from '\.\/voz-rede\.js';/, `${w} não importa voz-rede.js`);
    const install = src.indexOf('self.fetch = fetchModelos(self.fetch.bind(self), ROOT);'), load = src.indexOf('await import(TF)');
    assert.ok(install > 0, `${w} não troca o self.fetch`);
    assert.ok(load > install, `${w} carrega a biblioteca antes de trocar o fetch`);
    assert.doesNotMatch(src, /env\.fetch\s*=/, `${w} troca o env.fetch por conta própria: use o voz-rede.js`);
  }
});
