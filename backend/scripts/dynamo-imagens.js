// Uma vez só, na AWS: tira os bytes das imagens que ainda estão dentro da partição de cada pessoa
// (formato antigo) e grava à parte (B#…), como o store-dynamo.js faz hoje com imagens novas.
// Roda do computador, com credenciais da AWS no ambiente:
//   AWS_REGION=sa-east-1 node backend/scripts/dynamo-imagens.js
// Pode rodar de novo sem problema: quem já está no formato novo fica como está.
process.env.FORJA_STORE = 'dynamo';
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, ScanCommand } = require('@aws-sdk/lib-dynamodb');
const store = require('../server/store-dynamo');

(async () => {
  const doc = DynamoDBDocumentClient.from(new DynamoDBClient({}));
  const uids = []; let start;
  do {
    const r = await doc.send(new ScanCommand({ TableName: store.TABLE, FilterExpression: 'sk = :m', ExpressionAttributeValues: { ':m': '#meta' }, ProjectionExpression: 'pk', ExclusiveStartKey: start }));
    uids.push(...r.Items.map(i => i.pk.slice(2))); start = r.LastEvaluatedKey;
  } while (start);
  for (const uid of uids) {
    const c = await store.openUser(uid);
    try {
      const rows = c.db.prepare('SELECT rowid, length(data) len FROM media').all().filter(r => r.len && !c.blobs.has(`media#${r.rowid}`));
      if (!rows.length) { console.log(uid, 'nada a mover'); continue; }
      // uma imagem por gravação: cada uma é uma transação só (bytes e linha juntos)
      for (const r of rows) {
        c.db.prepare("INSERT INTO _ch VALUES ('media', ?)").run(r.rowid);
        await store.commit(c);
      }
      console.log(uid, `${rows.length} imagens movidas (${Math.round(rows.reduce((n, r) => n + r.len, 0) / 1024)} KB)`);
    } finally { store.end(c); }
  }
})().catch(e => { console.error(e); process.exit(1); });
