// Um DynamoDB em memória, para testar a AWS sem a AWS: só as operações e as condições que o dynamo.ts usa.
import http from 'node:http';
import type { AddressInfo } from 'node:net';

type Item = Record<string, { S?: string; N?: string }>;
interface Write { Item?: Item; Key?: Item; ConditionExpression?: string; ExpressionAttributeValues?: Item }
const idOf = ({ pk, sk }: Item) => `${pk!.S} ${sk!.S}`;
const passes = ({ ConditionExpression: condition, ExpressionAttributeValues: values }: Write, now?: Item) =>
  !condition || (condition === 'ver = :v' ? now?.ver?.N === values![':v']!.N : !now || (condition.includes('uid = :u') && now.uid?.S === values![':u']!.S));
const operationsOn = (items: Map<string, Item>): Record<string, (input: any) => object> => ({
  GetItem: ({ Key }) => ({ Item: items.get(idOf(Key)) }),
  PutItem: ({ Item }) => { items.set(idOf(Item), Item); return {}; },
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
});

/** `env`: o que o servidor precisa para usar este banco. */
export async function fakeDynamo() {
  const operations = operationsOn(new Map());
  const server = http.createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    const answer = operations[String(req.headers['x-amz-target']).split('.')[1]!]!(JSON.parse(body));
    res.writeHead('__type' in answer ? 400 : 200, { 'content-type': 'application/x-amz-json-1.0' }).end(JSON.stringify(answer));
  }).listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  return {
    env: {
      FORJA_STORE: 'dynamo', FORJA_TABLE: 'teste', AWS_ENDPOINT_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
      AWS_REGION: 'sa-east-1', AWS_ACCESS_KEY_ID: 'teste', AWS_SECRET_ACCESS_KEY: 'teste',
    },
    close: () => { server.closeAllConnections(); server.close(); },
  };
}
