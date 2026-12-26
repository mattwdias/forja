// O que o Sigo diz sem a IA: cumprimento é cumprimento, e IA fora do ar é avisada (antes, "e aí tudo bem" virava busca nas notas).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Turn } from '../src/ai/brain.ts';
import type { Outage } from '../src/ai/local/intent.ts';
import { runInLang, type Lang } from '../src/lib/lang.ts';

process.env.FORJA_DB = ':memory:'; // importar o cérebro abre o banco: aqui, nunca o de verdade
const { answerLocally } = await import('../src/ai/local/local-brain.ts');

/** Sem pessoa nem banco: se o cérebro local tentar consultar os dados, o teste quebra. */
const say = (text: string, outage?: Outage, lang: Lang = 'pt') =>
  runInLang(lang, () => answerLocally({ context: { source: 'voice' }, text, attachments: [] } as unknown as Turn, outage));

test('cumprimento não vira busca nos dados', () => {
  for (const text of ['E aí tudo bem', 'E aí, tudo bem?', 'Oi', 'oi sigo, td bem', 'Olá! Como você está?', 'eae blz', 'Opa, beleza', 'oi tudo bem com você?']) assert.equal(say(text).intent, 'greeting', text);
  for (const text of ['Hi', 'Hey there, how are you?', "what's up"]) assert.equal(say(text, undefined, 'en').intent, 'greeting', text);
});
test('pedido que começa com cumprimento não é só cumprimento', () => {
  for (const text of ['oi, qual a capital da França', 'fala sobre a casa própria', 'beleza interior']) assert.notEqual(say(text, 'failure').intent, 'greeting', text);
  assert.equal(say('hi, what is the capital of France', 'failure', 'en').intent, 'fallback');
});
test('com a IA fora do ar, avisa em vez de procurar a frase nos dados', () => {
  for (const text of ['E aí tudo bem', 'qual a capital da França']) {
    assert.match(say(text, 'credit').text, /acabou o crédito/);
    assert.match(say(text, 'failure').text, /não respondeu agora/);
  }
  assert.match(say('tell me a joke', 'credit', 'en').text, /credit ran out/);
  assert.match(say('tell me a joke', 'failure', 'en').text, /didn't answer/);
});
