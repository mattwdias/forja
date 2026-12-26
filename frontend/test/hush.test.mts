// Testes de "pare de falar": as frases à direita são o que os reconhecedores escreveram de verdade. Rodar: npm run test:unit
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import type { EarEvent } from '../src/voice/protocol.ts';

registerHooks({ resolve: (name, context, next) => next(name.startsWith('.') && !name.endsWith('.ts') ? `${name}.ts` : name, context) });
const { asksForSilence } = await import('../src/voice/hush.ts');
const { Listener } = await import('../src/workers/listener.ts');

test('pedido claro vale sempre, nas duas línguas', () => {
  for (const text of ['Pare de falar', 'Para de falar.', 'Sigo, pare de falar!', 'Tigo pare de falar', 'Para de falar, por favor', 'Pode parar de falar', 'Tá bom, para de falar', 'Fica quieto', 'Cala a boca',
    'Stop talking.', 'Seago, stop talking.', 'Please stop talking', 'Can you stop talking, please?', 'Be quiet', 'Shut up!']) assert.equal(asksForSilence(text), true, text);
});
test('"stop talking" com o app em português chega escrito como soa', () => {
  for (const text of ['Istoptokin', 'Istoptol kim', 'Istoptolkin', 'Stopton kim', 'Istoptol kinne', 'Stoptoloquim', 'Stock tolkien', 'Stop tokin', 'Stopitalkina', 'Istopitokin', 'Estoptoken', 'Staptoking', 'Stalk token', 'Estope tokin', 'Estope tokien', 'Stopital kina', 'Stopi tolkina', 'Estopitokin']) assert.equal(asksForSilence(text), true, text);
});
test('por cima da voz dele, também vale o curto, o torto e o que vem colado num resto da voz dele', () => {
  for (const text of ['Para', 'Pare!', 'Chega', 'Chegando', 'Stop.', 'Silêncio', 'Pare de palar', 'Cara de falar', 'Ari de falar', 'Para devalar', 'Siga o pare de falar', 'amanhã às dez pare de falar', 'You go stop talking.', 'Seagull stopped talking.',
    'Bite it you follow', 'Biden defala', 'Why did you follow?', 'Party gifala', 'Why did you fall out?', 'Pari gifilar', 'By the defaler.', 'Paddy, do you fall? Ah?']) {
    assert.equal(asksForSilence(text, true), true, text);
    assert.equal(asksForSilence(text), false, text);
  }
});
test('o resto continua indo para a IA', () => {
  for (const text of ['Pode falar', 'Para de fumar', 'Para difumar', 'Quero parar de fumar', 'Quero parar de falar palavrão', 'Me lembra de parar de falar mal dos outros', 'Pare de falar e me diz as horas', 'Para amanhã', 'Parei de fumar',
    'Está ok', 'Estou tocando', 'Tá', 'Não', 'Obrigado', 'Keep talking', 'Start talking', 'Stop tracking', 'I want to stop smoking', 'Stop the timer', 'Why did you say that?', 'Pai, me fala as horas', '']) assert.equal(asksForSilence(text, true), false, text);
});

/** Cada número é a chance de voz de um quadro; devolve o tamanho do áudio que foi para a transcrição. */
async function framesHeard(chances: number[], strict: boolean): Promise<number> {
  let heard = 0;
  const events: EarEvent[] = [], listener = new Listener({ reset: () => undefined, probability: async frame => frame[0]! }, { transcribe: async audio => { heard = audio.length / 512; return 'texto'; } }, event => events.push(event));
  listener.strict = strict;
  listener.listen(true);
  for (const chance of [...chances, ...Array<number>(24).fill(0)]) listener.push(new Float32Array(512).fill(chance));
  for (let i = 0; i < 200 && !events.some(({ type }) => type === 'text' || type === 'misfire'); i++) await new Promise(resolve => setTimeout(resolve, 1));
  return heard;
}
test('com a voz dele tocando, a fala chega inteira, mesmo que só o fim seja claro', async () => {
  const quiet = Array<number>(40).fill(0), start = Array<number>(12).fill(0.6), clear = Array<number>(12).fill(0.95);
  assert.equal(await framesHeard([...quiet, ...start, ...clear], true), 7 + 12 + 12 + 6); // um pedacinho antes, a fala e o fim
  assert.equal(await framesHeard([...quiet, ...start], true), 0); // só o que não é claro: pode ser eco
  assert.equal(await framesHeard([...quiet, ...clear], false), 7 + 12 + 6);
});
test('com a voz dele tocando, o que foi dito bem antes não entra na fala', async () => {
  const other = Array<number>(12).fill(0.6), pause = Array<number>(10).fill(0), clear = Array<number>(12).fill(0.95);
  assert.equal(await framesHeard([...other, ...pause, ...clear], true), 7 + 12 + 6);
});
