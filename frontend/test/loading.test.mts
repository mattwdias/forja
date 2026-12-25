import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

registerHooks({ resolve: (specifier, context, next) => next(/^\.{1,2}\/.*[^s]$/.test(specifier) && !/\.\w+$/.test(specifier) ? `${specifier}.ts` : specifier, context) });
const { expectedMb, loadingOf } = await import('../src/voice/loading.ts');

const file = (who: 'vad' | 'stt' | 'tts', name: string, loaded: number, total: number) => ({ type: 'progress' as const, who, file: name, loaded: loaded * 1e6, total: total * 1e6 });
const parts: ('vad' | 'stt')[] = ['vad', 'stt'], minimum = expectedMb(parts, 'fast', 'pt');

test('o primeiro arquivo pequeno não dá 100%', () => {
  assert.deepEqual(loadingOf([file('vad', 'v', 2.2, 2.2)], parts, minimum), { percent: 4, loadedMb: 2, totalMb: 50, opening: false });
});
test('sem nenhum arquivo ainda, começa em 0', () => assert.equal(loadingOf([], parts, minimum).percent, 0));
test('a porcentagem só cresce enquanto os arquivos do Bem-te-vi chegam', () => {
  const steps = [[file('vad', 'v', 2.2, 2.2)], [file('vad', 'v', 2.2, 2.2), file('stt', 'e', 20, 45.7)], [file('vad', 'v', 2.2, 2.2), file('stt', 'e', 45.7, 45.7), file('stt', 'd', 1, 2.3)]];
  const percents = steps.map(files => loadingOf(files, parts, minimum).percent);
  assert.deepEqual(percents, [...percents].sort((a, b) => a - b));
  assert.ok(percents[2] < 100);
});
test('tudo baixado: falta abrir', () => {
  const files = [file('vad', 'v', 2.243, 2.243), file('stt', 'e', 45.726, 45.726), file('stt', 'd', 2.335, 2.335), file('stt', 'j', .288, .288)];
  assert.deepEqual(loadingOf(files, parts, minimum), { percent: 100, loadedMb: 51, totalMb: 51, opening: true });
});
test('a voz que baixa junto não conta para o ouvido', () => assert.equal(loadingOf([file('tts', 't', 8, 8)], parts, minimum).percent, 0));
