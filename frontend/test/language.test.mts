// A língua fica na conta: quem decide entre a da conta e a deste navegador é o languageStep.
import assert from 'node:assert/strict';
import { test } from 'node:test';

let copies = 0, reloads = 0;
/** Abre o módulo como uma página nova: o que está guardado, e a língua do navegador. */
async function open(stored: Record<string, string>, browser = 'en-US', { broken = false } = {}) {
  const saved = new Map(Object.entries(stored));
  Object.assign(globalThis, {
    localStorage: { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => { if (broken) throw new Error('cheio'); saved.set(key, value); }, removeItem: (key: string) => saved.delete(key) },
    location: { reload: () => reloads++ },
  });
  Object.defineProperty(globalThis, 'navigator', { value: { language: browser }, configurable: true });
  return { saved, ...(await import(`../src/app/core/i18n/language.ts?${++copies}`)) as typeof import('../src/app/core/i18n/language.ts') };
}

test('janela anônima em inglês, conta em português: passa para português, uma vez só', async () => {
  const first = await open({});
  assert.equal(first.LANGUAGE, 'en');
  assert.equal(first.languageStep('pt'), 'switch');
  assert.equal(first.followAccount('pt'), true);
  const second = await open(Object.fromEntries(first.saved));
  assert.equal(second.LANGUAGE, 'pt');
  assert.equal(second.languageStep('pt'), null);
});
test('conta sem língua: guarda a que já estava escolhida neste navegador, e não a que foi só deduzida', async () => {
  assert.equal((await open({ 'forja.lang': 'pt' })).languageStep(null), 'save');
  assert.equal((await open({})).languageStep(null), null);
});
test('a escolha feita aqui vence a da conta, até ser salva', async () => {
  const page = await open({ 'forja.lang': 'pt' });
  page.setLanguage('en');
  const next = await open(Object.fromEntries(page.saved));
  assert.equal(next.languageStep('pt'), 'save');
  next.languageSaved();
  assert.equal(next.languageStep('en'), null);
  assert.equal(next.languageStep('pt'), 'switch'); // depois, mudou em outro aparelho
});
test('navegador que não guarda nada não fica recarregando', async () => {
  const page = await open({}, 'en-US', { broken: true }), before = reloads;
  assert.equal(page.followAccount('pt'), false);
  assert.equal(reloads, before);
});
