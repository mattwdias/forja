// Uma vez só, na AWS: tira os bytes das imagens que ainda estão dentro da partição de cada pessoa (formato antigo) e
// grava à parte (B#…), como o db/dynamo.ts faz com as novas. Rodar de novo não muda nada.
// Roda do computador, com credenciais da AWS no ambiente:  AWS_REGION=sa-east-1 node backend/scripts/dynamo-imagens.ts
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, paginateScan } from '@aws-sdk/lib-dynamodb';
import { sum } from '../src/lib/util.ts';

process.env.FORJA_STORE = 'dynamo'; // antes de carregar o banco
const { config } = await import('../src/config.ts');
const { close, commit, openUser } = await import('../src/db/dynamo.ts');

const client = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const people = { TableName: config.table, FilterExpression: 'sk = :meta', ExpressionAttributeValues: { ':meta': '#meta' }, ProjectionExpression: 'pk' };
for await (const { Items = [] } of paginateScan({ client }, people)) {
  for (const { pk } of Items) await moveImages(String(pk).slice('U#'.length));
}

async function moveImages(userId: string): Promise<void> {
  const userDb = await openUser(userId), { db, blobs } = userDb;
  try {
    const inside = (db.prepare('SELECT rowid, length(data) size FROM media').all() as { rowid: number; size: number }[]).filter(({ rowid, size }) => size && !blobs.has(`media#${rowid}`));
    for (const { rowid } of inside) { // uma por gravação: a linha e os bytes numa transação só
      db.prepare("INSERT INTO _ch VALUES ('media', ?)").run(rowid);
      await commit(userDb);
    }
    console.log(userId, inside.length ? `${inside.length} imagens movidas (${Math.round(sum(inside.map(({ size }) => size)) / 1024)} KB)` : 'nada a mover');
  } finally { close(userDb); }
}
