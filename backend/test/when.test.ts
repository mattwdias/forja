import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseWhen } from '../src/lib/when.ts';

const ZONE = 'America/Sao_Paulo', NOON = Date.parse('2026-12-25T12:00:00-03:00');
const when = (said: string) => { const { day, time, text } = parseWhen(said, ZONE, NOON); return `${day} ${time} ${text}`; };

test('horas faladas', () => {
  assert.equal(when('ligar daqui a uma hora e meia'), '2026-12-25 13:30 ligar');
  assert.equal(when('ligar daqui a 2 horas e 15 minutos'), '2026-12-25 14:15 ligar');
  assert.equal(when('beber água daqui a 10 minutos'), '2026-12-25 12:10 beber água');
  assert.equal(when('jantar às 7:30 da noite'), '2026-12-25 19:30 jantar');
  assert.equal(when('reunião amanhã às 3:30 da tarde'), '2026-12-26 15:30 reunião');
  assert.equal(when('remédio às 7 da noite'), '2026-12-25 19:00 remédio');
  assert.equal(when('almoço amanhã ao meio-dia e meia'), '2026-12-26 12:30 almoço');
  assert.equal(when('consulta amanhã à 1h da tarde'), '2026-12-26 13:00 consulta');
  assert.equal(when('faz o deploy na sexta feira às 10'), '2027-01-01 10:00 faz o deploy');
  assert.equal(when('dentista dia 27 às 9'), '2026-12-27 09:00 dentista');
});
