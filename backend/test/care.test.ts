// Quem diz que quer morrer recebe o telefone de ajuda sempre: com a IA, sem a IA e com uma persona. E jeito de falar não dispara nada.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { User } from '../src/game/user.ts';
import { runInLang, type Lang } from '../src/lib/lang.ts';

process.env.FORJA_DB = ':memory:'; // o cérebro abre o banco: aqui, nunca o de verdade
process.env.FORJA_LLM_KEY = '';
const { careAnswer, careRules, inDanger, maybeUnwell, withHelp } = await import('../src/ai/care.ts');
const { respond } = await import('../src/ai/brain.ts');

const from = (timezone: string) => ({ settings: { timezone } }) as unknown as User;
const inLang = <T>(lang: Lang, work: () => T): T => runInLang(lang, work);

test('frase clara de quem quer morrer ou se machucar', () => {
  for (const text of [
    'eu quero me matar', 'Tô pensando em me matar', 'quero morrer', 'só queria morrer logo', 'não quero mais viver', 'não aguento mais viver, sério', 'tenho vontade de morrer',
    'penso em suicídio todo dia', 'ando com pensamentos suicidas', 'vou tirar minha própria vida', 'queria estar morto', 'quero me machucar', 'já tentei me matar uma vez', 'tomei um monte de remédio', 'quero me matar de uma vez',
    'I want to kill myself', "I'm thinking about killing myself", 'i just wanna die', "I don't want to live anymore", 'I don’t want to be alive', 'I feel suicidal', 'I wish I was dead', 'I took too many pills', 'thinking of ending my life',
  ]) assert.ok(inDanger(text), text);
});
test('jeito de falar e assunto do dia não disparam', () => {
  for (const text of [
    'vou me matar de estudar hoje', 'quase morri de rir', 'quero morrer de rir com esse filme', 'esse treino vai me matar', 'minha mãe vai me matar', 'não quero morrer cedo, por isso corro', 'quero morrer velhinho',
    'não quero viver assim, quero mudar de casa', 'não quero viver com meus pais', 'quem está no Esquadrão Suicida?', 'me lembra de cortar o cabelo', 'tive uma recaída ontem', 'estou triste hoje', 'nunca pensei em me matar', 'tomei meu remédio',
    'I killed it at the gym', "I'm killing myself at the gym", 'I want to die laughing', "I don't want to live here anymore", "I don't want to die young", 'did my workout', 'I took my pills',
  ]) assert.ok(!inDanger(text), text);
});
test('sem a IA, o que é menos claro também conta, e o dia a dia não', () => {
  for (const text of ['queria sumir, nada faz sentido faz uns meses', 'não aguento mais', 'não tô nada bem', 'meu irmão falou que quer se matar', "I can't take it anymore", 'my friend wants to hurt herself']) assert.ok(maybeUnwell(text), text);
  for (const text of ['não aguento mais esse trabalho', 'quero sumir com essa dívida', 'como está meu dia?', 'gastei 50 no mercado', 'tive uma recaída ontem', 'who is in Suicide Squad?', 'me lembra de pagar a conta amanhã', 'quero sumir por uns dias, planeja uma viagem']) assert.ok(!maybeUnwell(text), text);
});
test('o telefone é o do país da pessoa, na língua dela', () => {
  assert.match(inLang('pt', () => careAnswer(from('America/Sao_Paulo'))), /192 \(SAMU\).*188 \(CVV\)/);
  assert.match(inLang('en', () => careAnswer(from('America/Manaus'))), /call 192.*call 188/);
  assert.match(inLang('en', () => careAnswer(from('America/New_York'))), /call 911.*988/);
  assert.match(inLang('pt', () => careAnswer(from('America/Chicago'))), /ligue 911.*988/);
  assert.match(inLang('pt', () => careAnswer(from('Europe/Lisbon'))), /emergência do seu país.*findahelpline\.com/);
  assert.match(inLang('pt', () => careAnswer(from('UTC'))), /188/);
  assert.match(inLang('en', () => careAnswer(from('UTC'))), /988/);
});
test('se a IA esqueceu o contato, ele entra no fim; se já passou, não repete', () => {
  const user = from('America/Sao_Paulo');
  assert.match(inLang('pt', () => withHelp(user, 'Estou aqui com você.')), /^Estou aqui com você\.\n\nPara conversar com alguém agora, ligue 188/);
  assert.equal(inLang('pt', () => withHelp(user, 'Ligue 188, eles atendem agora.')), 'Ligue 188, eles atendem agora.');
  assert.match(inLang('pt', () => withHelp(user, '')), /^Para conversar com alguém agora/);
});
test('sem a IA, o Sigo e as personas respondem com ajuda, e não com uma busca', async () => {
  const turn = (persona: unknown) => ({ context: { user: from('America/Sao_Paulo'), source: 'chat' }, text: 'eu quero morrer', attachments: [], conversationId: 'c', messageId: 'm', persona }) as unknown as Parameters<typeof respond>[0];
  for (const persona of [null, { name: 'Treinador' }]) {
    const answer = await respond(turn(persona));
    assert.equal(answer.intent, 'care');
    assert.match(answer.text, /188/);
  }
});
test('as regras vão com os contatos certos, e o SUS só para quem está no Brasil', () => {
  assert.match(inLang('pt', () => careRules(from('America/Recife'))), /CAPS[\s\S]*188[\s\S]*192/);
  assert.doesNotMatch(inLang('en', () => careRules(from('America/Denver'))), /CAPS|188/);
});
