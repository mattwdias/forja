import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withoutPersonalData } from '../src/ai/personal-data.ts';

const person = { name: 'Ana Souza' };
test('a pesquisa na web sai sem e-mail, telefone, documento e nome completo', () => {
  assert.equal(withoutPersonalData('vazamento de ana@exemplo.com', person), 'vazamento de');
  assert.equal(withoutPersonalData('de quem é (11) 91234-5678', person), 'de quem é');
  assert.equal(withoutPersonalData('cpf 123.456.789-09 situação', person), 'cpf situação');
  assert.equal(withoutPersonalData('cartão 4111 1111 1111 1111', person), 'cartão');
  assert.equal(withoutPersonalData('processos de ana souza em SP', person), 'processos de em SP');
  assert.equal(withoutPersonalData('ana@exemplo.com', person), '');
});
test('o assunto fica: ano, preço, placar e primeiro nome', () => {
  assert.equal(withoutPersonalData('  Novos Defensores   Marvel 1983 ', person), 'Novos Defensores Marvel 1983');
  assert.equal(withoutPersonalData('Ana Maria Braga idade em 2026', person), 'Ana Maria Braga idade em 2026');
  assert.equal(withoutPersonalData('Matheus Cunha gols 2025 2026', { name: 'Matheus' }), 'Matheus Cunha gols 2025 2026');
  for (const query of ['jogos de 25/12/2026', 'feriados 2026-12-25', 'inflação 2020-2026']) assert.equal(withoutPersonalData(query, person), query);
});
