// Duas Lambdas atendendo a mesma pessoa ao mesmo tempo, com um DynamoDB de mentira: o que a IA fez depois de pensar não pode se
// perder porque outra tela, ou outra pergunta, gravou durante a espera.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import type { Request } from 'express';
import { fakeDynamo } from './fake-dynamo.ts';

const dynamo = await fakeDynamo();
after(dynamo.close);
Object.assign(process.env, dynamo.env);
const { all, insert, requestDb } = await import('../src/db/db.ts');
const { INNER_CALL_HEADER, saveLate, withStore } = await import('../src/http/store.ts');
const lambda = await import('../src/db/dynamo.ts');
const OTHER: string = '../src/db/dynamo.ts?outra'; // outro módulo: memória e travas próprias, como em outra Lambda
const otherLambda = await import(OTHER) as typeof lambda;

/* ---------- a pessoa e as notas dela ---------- */
const ANA = 'ana';
const addNote = (title: string) => insert('notes', { id: title, user_id: ANA, title, created_at: 1, updated_at: 1 });
const newPerson = await lambda.openUser(null);
requestDb.run(newPerson, () => insert('users', { id: ANA, email: 'ana@example.com', name: 'Ana', password_hash: 'x', settings: '{}', created_at: 1 }));
await lambda.commit(newPerson);

async function noteFromOtherScreen(title: string): Promise<void> {
  const userDb = await otherLambda.openUser(ANA);
  requestDb.run(userDb, () => addNote(title));
  await otherLambda.commit(userDb);
  otherLambda.close(userDb);
}
/** A pessoa espera a resposta da IA enquanto outra tela grava `title`; depois da espera, `work`. */
async function whileWaiting(title: string, work: (key: string) => Promise<void>): Promise<void> {
  const waiting = await lambda.openUser(ANA);
  try {
    await noteFromOtherScreen(title);
    await requestDb.run(waiting, () => work(waiting.key));
  } finally { lambda.close(waiting); }
}
async function savedNotes(): Promise<string[]> {
  const userDb = await otherLambda.openUser(ANA);
  const titles = requestDb.run(userDb, () => all<{ title: string }>('SELECT title FROM notes ORDER BY title').map(({ title }) => title));
  otherLambda.close(userDb);
  return titles;
}

test('gravou outra coisa durante a espera: recarrega, refaz só o fim e guarda os dois', async () => {
  let tries = 0;
  await whileWaiting('1 da outra tela', () => saveLate(() => { tries++; addNote('2 da resposta'); }));
  assert.equal(tries, 2);
  assert.deepEqual(await savedNotes(), ['1 da outra tela', '2 da resposta']);
});

test('a IA usa o app depois do conflito: a chamada dela por dentro também grava, uma vez', async () => {
  await whileWaiting('3 da outra tela', async key => {
    const innerCall = { body: {}, get: (name: string) => name === INNER_CALL_HEADER ? key : undefined } as unknown as Request;
    await withStore(innerCall, async () => { addNote('4 da IA'); }, 4);
    await saveLate(() => { addNote('5 da resposta'); });
  });
  assert.deepEqual((await savedNotes()).filter(title => title > '3'), ['3 da outra tela', '4 da IA', '5 da resposta']);
});
