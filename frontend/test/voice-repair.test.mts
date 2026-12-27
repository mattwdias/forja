// A voz que emperra: o arquivo guardado estraga, e o navegador abre sempre a mesma cópia.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { beforeEach, test } from 'node:test';

registerHooks({ resolve: (name, context, next) => next(/^\.\/voice-(files|repair)$/.test(name) ? name + '.ts' : name, context) }); // no app, quem completa é o empacotador

const saved = new Map<string, string>(), files = new Map<string, Set<string>>();
let online = true;
Object.assign(globalThis, {
  localStorage: { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => saved.set(key, value) },
  caches: { open: async (name: string) => ({ keys: async () => [...files.get(name) ?? []].map(url => ({ url })), delete: async ({ url }: { url: string }) => files.get(name)!.delete(url) }) },
  fetch: async () => { if (!online) throw new TypeError('Load failed'); return { ok: true }; },
});
const { repairVoiceFiles } = await import('../src/voice/voice-repair.ts'), { isAudible } = await import('../src/voice/voice-files.ts');
/** Um worker de mentira: a cópia guardada está estragada enquanto o arquivo existir. */
let opened = 0;
Object.assign(globalThis, { Worker: class {
  onmessage?: (event: { data: object }) => void;
  postMessage({ type }: { type: string }): void {
    if (type !== 'init') return;
    opened++;
    const broken = left().some(url => url.includes('Paradee'));
    setTimeout(() => this.onmessage?.({ data: broken ? { type: 'error', message: 'estragada' } : { type: 'ready' } }));
  }
  terminate(): void { this.onmessage = undefined; }
} });
const { Mouth } = await import('../src/voice/mouth.ts'), pause = () => new Promise(resolve => setTimeout(resolve, 30));
const left = () => [...files.values()].flatMap(urls => [...urls]);

beforeEach(() => {
  saved.clear(); online = true;
  files.set('transformers-cache', new Set(['/ai/hf/a/Paradee-8M/voz.onnx', '/ai/hf/b/bemtevi/ouvido.onnx'])).set('forja-voz', new Set(['/ai/hf/a/Paradee-8M/config.json']));
});

test('apaga só os arquivos pedidos', async () => {
  assert.equal(await repairVoiceFiles(/Paradee/, '/x'), true);
  assert.deepEqual(left(), ['/ai/hf/b/bemtevi/ouvido.onnx']);
});
test('uma vez por dia: um aparelho que não roda o modelo não fica baixando à toa', async () => {
  await repairVoiceFiles(/Paradee/, '/x');
  assert.equal(await repairVoiceFiles(/./, '/x'), false);
  assert.equal(left().length, 1);
});
test('sem internet, a cópia guardada fica', async () => {
  online = false;
  assert.equal(await repairVoiceFiles(/./, '/x'), false);
  assert.equal(left().length, 3);
  online = true;
  assert.equal(await repairVoiceFiles(/./, '/x'), true); // e não gastou a vez do dia
});
test('silêncio e conta que deu errado não são voz', () => {
  assert.equal(isAudible(new Float32Array(100)), false);
  assert.equal(isAudible(Float32Array.of(0.5, NaN)), false);
  assert.equal(isAudible(Float32Array.of(0, 0.2, -0.3)), true);
});
test('a voz estragada se conserta sozinha, mesmo se pedirem para abrir no meio do conserto', async () => {
  opened = 0;
  const mouth = new Mouth('', { onChange: () => { if (mouth.state === 'error') mouth.start('pm_alex'); } }); // o ouvido abriu e chamou a fala bem na hora do erro
  mouth.start('pm_alex');
  await pause();
  assert.deepEqual([mouth.state, opened], ['ready', 2]);
});
test('fechou a voz durante o conserto: ela não reabre', async () => {
  const mouth = new Mouth('', { onChange: () => { if (mouth.state === 'error') setTimeout(() => mouth.stop(), 0); } }), { fetch } = globalThis;
  globalThis.fetch = async (...args) => { await new Promise(resolve => setTimeout(resolve, 10)); return fetch(...args); };
  mouth.start('pm_alex');
  await pause();
  globalThis.fetch = fetch;
  assert.equal(mouth.state, 'off');
});
