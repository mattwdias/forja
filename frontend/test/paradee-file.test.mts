// Testes da correção do arquivo da voz (src/workers/paradee-file.ts): sem ela o Paradee não abre no navegador. Rodar: npm run test:unit
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toSinglePrecision } from '../src/workers/paradee-file.ts';

const bytes = (hex: string) => Uint8Array.from(Buffer.from(hex, 'hex')), hex = (file: Uint8Array) => Buffer.from(file).toString('hex');
/** o que o arquivo de verdade tem, com outros bytes em volta (e uma conversão para precisão simples, que já serve) */
const CAST = '0a02746f180ba00102', RATE = '100b4a080000000000c07240', SAMPLES = '100b4a08000000000070d740', START = '0801100b4a080000000000000000';
const FILE = `0801${CAST}0a02746f1801a00102${RATE}ffff${SAMPLES}10${START}4a08`;

test('os 4 trechos passam para precisão simples, e o resto fica no lugar', () => {
  const file = bytes(FILE);
  toSinglePrecision(file);
  assert.equal(hex(file), '08010a02746f1801a001020a02746f1801a0010210014a040000964362006200ffff10014a040080bb46620062001008011001' + '4a0400000000620062004a08');
  const float = (at: string) => new DataView(file.buffer).getFloat32(hex(file).indexOf(at) / 2 + 4, true);
  assert.deepEqual([float('10014a0400009643'), float('10014a040080bb46')], [300, 24000]);
});
test('arquivo diferente do testado: avisa em vez de tocar qualquer coisa', () => {
  assert.throws(() => toSinglePrecision(bytes(FILE.replace(RATE, ''))), /não é o esperado \(0 vezes/);
  assert.throws(() => toSinglePrecision(bytes(FILE + CAST)), /não é o esperado \(2 vezes/);
});
