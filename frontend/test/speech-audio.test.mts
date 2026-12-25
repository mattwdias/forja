import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Spectrum, splitAtPauses, withFloor } from '../src/workers/speech-audio.ts';

const RATE = 16000, tone = (seconds: number, hz = 440) => Float32Array.from({ length: seconds * RATE }, (_, i) => Math.sin(2 * Math.PI * hz * i / RATE) * 0.3);

test('fala comprida é cortada na pausa, sem perder nada', () => {
  const audio = tone(24).fill(0, 11 * RATE, 11.5 * RATE), parts = splitAtPauses(audio, RATE);
  assert.equal(parts.length, 2);
  assert.ok(parts[0].length >= 11 * RATE && parts[0].length <= 11.5 * RATE, `cortou em ${parts[0].length / RATE} s`);
  assert.equal(parts[0].length + parts[1].length, audio.length);
  assert.equal(splitAtPauses(tone(16), RATE).length, 1);
});
test('silêncio nas pontas sai, e o silêncio total no meio vira um chiado mínimo', () => {
  const audio = new Float32Array(3 * RATE);
  audio.set(tone(1), RATE);
  const sound = withFloor(audio);
  assert.ok(Math.abs(sound.length - 1.2 * RATE) < 10);
  assert.ok(!sound.includes(0));
  assert.deepEqual(withFloor(new Float32Array(100)), new Float32Array(100));
});
test('o espectro acha a frequência certa, com média 0 e desvio 1', () => {
  const { data, frames, bands } = new Spectrum().of(tone(1, 1000)), middle = [...data.subarray(50 * bands, 51 * bands)];
  assert.deepEqual([frames, bands, data.length], [101, 80, 8080]);
  assert.equal(middle.indexOf(Math.max(...middle)), 26); // 1000 Hz na escala mel de Slaney: 15 / 45,2 das 81 divisões
  const mean = data.reduce((a, b) => a + b, 0) / data.length;
  assert.ok(Math.abs(mean) < 1e-3 && Math.abs(data.reduce((a, b) => a + b * b, 0) / data.length - 1) < 1e-2);
});
