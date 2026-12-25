// Testes de "Só a minha voz": a calibragem e o ouvido que separa a pessoa da TV. Rodar: npm run test:unit
// Aqui cada quadro de som é um número que diz quem fala (EU, TV ou silêncio), e os modelos são trocados por contas simples.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import type { EarEvent } from '../src/voice/protocol.ts';

registerHooks({ resolve: (name, context, next) => next(name.startsWith('.') && !name.endsWith('.ts') ? `${name}.ts` : name, context) });
const { Enrollment } = await import('../src/voice/enrollment.ts');
const { isSameVoice, similarity, unit } = await import('../src/voice/voiceprint.ts');
const { Listener } = await import('../src/workers/listener.ts');

const ME = 1, TV = 2, NOBODY = 0, FRAMES_PER_SECOND = 31.25;
const me = unit([1, 0]), other = unit([0, 1]);
const sample = (voiceprint: number[], seconds = 3, noise = 0) => ({ voiceprint, seconds, noise });

/** Toca um roteiro ([quem, segundos], …) e devolve o que o ouvido avisou, menos o volume. */
async function hear(script: [who: number, seconds: number][], { filter = true, strict = false } = {}): Promise<string[]> {
  const events: string[] = [], said = (audio: Float32Array) => {
    const frames = Array.from({ length: audio.length / 512 }, (_, i) => audio[i * 512]), count = (who: number) => frames.filter(frame => frame === who).length / FRAMES_PER_SECOND;
    return { me: count(ME), tv: count(TV) };
  };
  const listener = new Listener(
    { reset: () => undefined, probability: async frame => (frame[0] === NOBODY ? 0 : 1) },
    { transcribe: async audio => { const { me, tv } = said(audio); return `eu ${me.toFixed(0)} tv ${tv.toFixed(0)}`; } },
    (event: EarEvent) => { if (event.type !== 'level' && event.type !== 'end') events.push(event.type === 'text' ? event.text : event.type); },
  );
  listener.recognizer = { signature: async audio => { const { me, tv } = said(audio); return unit([me, tv]); } };
  listener.filter = filter ? { voiceprint: me, rigor: 'normal' } : null;
  listener.strict = strict;
  listener.listen(true);
  for (const [who, seconds] of [...script, [NOBODY, 1] as [number, number]]) {
    for (let i = 0; i < seconds * FRAMES_PER_SECOND; i++) { listener.push(new Float32Array(512).fill(who)); await new Promise(resolve => setImmediate(resolve)); }
  }
  return events;
}

test('sem filtro, qualquer voz vira texto', async () => assert.deepEqual(await hear([[TV, 2]], { filter: false }), ['start', 'eu 0 tv 2']));
test('com filtro, a pessoa passa e a TV não', async () => {
  assert.deepEqual(await hear([[ME, 3]]), ['maybe', 'start', 'eu 3 tv 0']);
  assert.deepEqual(await hear([[ME, 0.6]]), ['maybe', 'start', 'eu 1 tv 0']);
  const tv = await hear([[TV, 3]]);
  assert.ok(tv.includes('other') && !tv.includes('start'), tv.join());
});
test('a TV fala sem parar: só a frase da pessoa é transcrita, e a resposta não espera a TV calar', async () => {
  const events = await hear([[TV, 8], [ME, 4], [TV, 8]]), texts = events.filter(event => event.startsWith('eu'));
  assert.equal(texts.length, 1, events.join());
  const [, mine, tv] = /^eu (\d+) tv (\d+)$/.exec(texts[0]!)!;
  assert.equal(Number(mine), 4);
  assert.ok(Number(tv) <= 2, texts[0]);
  assert.ok(events.lastIndexOf('other') > events.indexOf(texts[0]!), 'o texto saiu com a TV ainda ligada');
});
test('calibrando, a fala volta como assinatura, sem texto e sem filtro', async () => {
  const events: EarEvent[] = [], listener = new Listener({ reset: () => undefined, probability: async frame => frame[0]! }, { transcribe: async () => 'não' }, event => events.push(event));
  listener.recognizer = { signature: async () => other };
  listener.filter = { voiceprint: me, rigor: 'normal' };
  listener.listen(true);
  listener.enroll(true);
  for (let i = 0; i < 120; i++) { listener.push(new Float32Array(512).fill(i < 80 ? 1 : 0)); await new Promise(resolve => setImmediate(resolve)); }
  const [{ voiceprint, seconds }] = events.filter(event => event.type === 'sample');
  assert.deepEqual(voiceprint, other);
  assert.ok(seconds > 2 && !events.some(event => event.type === 'text' || event.type === 'other'));
});

test('a calibragem recusa frase curta, com barulho ou de outra voz', () => {
  const enrollment = new Enrollment(2);
  assert.equal(enrollment.add(sample(me, 1)), 'short');
  assert.equal(enrollment.add(sample(me, 3, 0.8)), 'noisy');
  assert.equal(enrollment.add(sample(me)), null);
  assert.equal(enrollment.add(sample(other)), 'different');
  assert.equal(enrollment.count, 1);
  assert.equal(enrollment.add(sample(me)), null);
  assert.ok(enrollment.done && similarity(enrollment.voiceprint, me) > 0.99);
});
test('se a primeira frase era de outra pessoa, a calibragem recomeça', () => {
  const enrollment = new Enrollment(4);
  enrollment.add(sample(other));
  assert.equal(enrollment.add(sample(me)), 'different');
  assert.equal(enrollment.add(sample(me)), 'restarted');
  assert.equal(enrollment.count, 0);
});
test('o corte: mais certeza no meio da fala, menos em fala curta, e o rigor muda tudo', () => {
  const at = (score: number, options: Partial<Parameters<typeof isSameVoice>[1]> = {}) => isSameVoice(score, { rigor: 'normal', moment: 'end', seconds: 3, ...options });
  assert.ok(at(0.4) && !at(0.4, { moment: 'early' }) && at(0.43, { moment: 'early' }) && !at(0.4, { rigor: 'strict' }));
  assert.ok(at(0.33, { moment: 'early', previous: 0.33 }) && !at(0.33, { moment: 'early', previous: 0.1 }));
  assert.ok(!at(0.32) && at(0.32, { rigor: 'loose' }) && at(0.32, { seconds: 1.1 }) && at(0.32, { moment: 'going-on' }));
  assert.ok(!at(0.22, { seconds: 0.6 }) && at(0.22, { seconds: 0.6, justSpoke: true }) && !at(0.22, { seconds: 3, justSpoke: true }));
});
