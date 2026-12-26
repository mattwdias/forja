// Duas Lambdas atendendo a mesma pessoa ao mesmo tempo, com um DynamoDB de mentira: o que a IA fez depois de pensar não pode se
// perder porque outra tela, ou outra pergunta, gravou durante a espera.
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, test } from 'node:test';
import type { Request } from 'express';

/* ---------- DynamoDB em memória: só as operações e as condições que o dynamo.ts usa aqui ---------- */
type Item = Record<string, { S?: string; N?: string }>;
interface Write { Item?: Item; Key?: Item; ConditionExpression?: string; ExpressionAttributeValues?: Item }
const items = new Map<string, Item>(), idOf = ({ pk, sk }: Item) => `${pk!.S} ${sk!.S}`;
const passes = ({ ConditionExpression: condition, ExpressionAttributeValues: values }: Write, now?: Item) =>
  !condition || (condition === 'ver = :v' ? now?.ver?.N === values![':v']!.N : !now || (condition.includes('uid = :u') && now.uid?.S === values![':u']!.S));
const OPERATIONS: Record<string, (input: any) => object> = {
  GetItem: ({ Key }) => ({ Item: items.get(idOf(Key)) }),
  Query: ({ ExpressionAttributeValues: values }) => ({ Items: [...items.values()].filter(({ pk }) => pk!.S === values[':p'].S) }),
  TransactWriteItems: ({ TransactItems }: { TransactItems: Record<string, Write>[] }) => {
    const writes = TransactItems.map(entry => Object.entries(entry)[0]!), results = writes.map(([, write]) => passes(write, items.get(idOf((write.Item ?? write.Key)!))));
    if (results.includes(false)) return { __type: 'TransactionCanceledException', CancellationReasons: results.map(ok => ({ Code: ok ? 'None' : 'ConditionalCheckFailed' })) };
    for (const [kind, { Item, Key, ExpressionAttributeValues: values }] of writes) {
      const id = idOf((Item ?? Key)!);
      if (kind === 'Delete') items.delete(id); else items.set(id, Item ?? { ...items.get(id) ?? Key, ver: values![':n']! });
    }
    return {};
  },
};
const server = http.createServer(async (req, res) => {
  let body = '';
  for await (const chunk of req) body += chunk;
  const answer = OPERATIONS[String(req.headers['x-amz-target']).split('.')[1]!]!(JSON.parse(body));
  res.writeHead('__type' in answer ? 400 : 200, { 'content-type': 'application/x-amz-json-1.0' }).end(JSON.stringify(answer));
}).listen(0, '127.0.0.1');
await new Promise(resolve => server.once('listening', resolve));
after(() => { server.closeAllConnections(); server.close(); });

Object.assign(process.env, {
  FORJA_STORE: 'dynamo', FORJA_TABLE: 'teste', AWS_ENDPOINT_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
  AWS_REGION: 'sa-east-1', AWS_ACCESS_KEY_ID: 'teste', AWS_SECRET_ACCESS_KEY: 'teste',
});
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
