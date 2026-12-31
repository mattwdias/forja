// A fala que para quando a pessoa começa a falar: `silence` joga fora o que ia tocar; `hold` guarda, até se saber quem falou.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import type { MouthCommand, MouthEvent } from '../src/voice/protocol.ts';
import type { VoiceAudio } from '../src/voice/voice-audio.ts';

registerHooks({ resolve: (name, context, next) => next(name.startsWith('.') && !name.endsWith('.ts') ? `${name}.ts` : name, context) });

/** Um alto-falante com relógio de mentira: `heard` é o que saiu, em segundos de cada frase. */
class Speaker {
  currentTime = 0;
  readonly heard: string[] = [];
  private readonly sources: { name: number; start: number; from: number; end: number; onended: (() => void) | null }[] = [];
  readonly gain = { cancelScheduledValues() {}, setTargetAtTime() {}, setValueAtTime() {} };
  readonly audio = { context: this, voice: { gain: this.gain } } as unknown as VoiceAudio;
  createBuffer(_channels: number, length: number, rate: number) { return { duration: length / rate, name: 0, copyToChannel(samples: Float32Array) { this.name = samples[0]!; } }; }
  createBufferSource() {
    const { sources } = this, played = { name: 0, start: Infinity, from: 0, end: Infinity, onended: null as (() => void) | null };
    return {
      buffer: null as { duration: number; name: number } | null, connect() {},
      set onended(listener: (() => void) | null) { played.onended = listener; },
      start(at: number, from: number) { Object.assign(played, { name: this.buffer!.name, start: at, from, end: at + this.buffer!.duration - from }); sources.push(played); },
      stop(at: number) { played.end = Math.min(played.end, Math.max(at, played.start)); },
    };
  }
  /** O tempo passa, e as frases tocam até o fim ou até o corte. */
  advance(seconds: number): void {
    this.currentTime += seconds;
    for (const source of this.sources.filter(({ end }) => end <= this.currentTime)) {
      this.sources.splice(this.sources.indexOf(source), 1);
      if (source.end > source.start) this.heard.push(`${source.name}: ${source.from.toFixed(1)}-${(source.from + source.end - source.start).toFixed(1)}`);
      source.onended?.();
    }
  }
}
let worker: { onmessage?: (event: { data: MouthEvent }) => void };
const sent: MouthCommand[] = [];
Object.assign(globalThis, { Worker: class { constructor() { worker = this as typeof worker; } postMessage(command: MouthCommand) { sent.push(command); } terminate() {} } });
const { Mouth } = await import('../src/voice/mouth.ts');

/** Uma resposta de `total` frases de 2 s. `arrive` entrega uma frase pronta. */
function speak(total: number) {
  const speaker = new Speaker(), mouth = new Mouth('');
  mouth.start('voz');
  const outcome = { value: '' }, id = 1;
  void mouth.say(speaker.audio, Array.from({ length: total }, () => ({ text: '', ps: 'a' })), 'voz', 1).then(value => { outcome.value = value; });
  const arrive = (i: number) => worker.onmessage!({ data: { type: 'audio', id, i, audio: new Float32Array(2000).fill(i + 1), sr: 1000, ms: 0 } });
  return { speaker, mouth, outcome, arrive, tick: () => new Promise(resolve => setImmediate(resolve)) };
}

test('fala as frases emendadas e avisa quando a última acaba', async () => {
  const { speaker, outcome, arrive, tick } = speak(2);
  arrive(0); arrive(1);
  speaker.advance(3); await tick();
  assert.equal(outcome.value, '');
  speaker.advance(2); await tick();
  assert.deepEqual([speaker.heard, outcome.value], [['1: 0.0-2.0', '2: 0.0-2.0'], 'done']);
});
test('silence: para na hora, e nem a fila nem a frase que chega depois tocam', async () => {
  const { speaker, mouth, outcome, arrive, tick } = speak(3);
  arrive(0); arrive(1);
  speaker.advance(1);
  mouth.silence();
  arrive(2);
  speaker.advance(20); await tick();
  assert.deepEqual([speaker.heard, outcome.value], [['1: 0.0-1.0'], 'stopped']);
  assert.ok(sent.some(({ type }) => type === 'cancel'));
});
test('hold: para na hora; release continua de onde parou, com o que chegou no meio', async () => {
  const { speaker, mouth, outcome, arrive, tick } = speak(3);
  arrive(0); arrive(1);
  speaker.advance(1.03);
  mouth.hold();
  arrive(2);
  speaker.advance(20); await tick();
  assert.deepEqual([speaker.heard.length, outcome.value], [1, '']);
  mouth.release();
  speaker.advance(20); await tick();
  assert.deepEqual([speaker.heard, outcome.value], [['1: 0.0-1.1', '1: 1.0-2.0', '2: 0.0-2.0', '3: 0.0-2.0'], 'done']);
});
test('hold e depois silence: era a pessoa, e nada mais toca', async () => {
  const { speaker, mouth, outcome, arrive, tick } = speak(2);
  arrive(0);
  speaker.advance(1);
  mouth.hold();
  arrive(1);
  mouth.silence();
  mouth.release();
  speaker.advance(20); await tick();
  assert.deepEqual([speaker.heard.length, outcome.value], [1, 'stopped']);
});
test('a última frase falhou durante a pausa: termina depois de tocar o resto', async () => {
  const { speaker, mouth, outcome, arrive, tick } = speak(2);
  arrive(0);
  speaker.advance(1);
  mouth.hold();
  worker.onmessage!({ data: { type: 'sayError', id: 1, i: 1, message: 'teste' } });
  speaker.advance(5); await tick();
  assert.equal(outcome.value, '');
  mouth.release();
  speaker.advance(5); await tick();
  assert.deepEqual([speaker.heard.length, outcome.value], [2, 'done']);
});
