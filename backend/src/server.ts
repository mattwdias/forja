// Sigo no computador: npm start. npm run start:rede abre para o celular no mesmo Wi-Fi.
import './env.ts'; // primeiro: o config.ts lê as variáveis ao carregar
import os from 'node:os';
import { aiStatus } from './ai/llm.ts';
import { config } from './config.ts';
import { app } from './http/app.ts';
import { CATALOG } from './http/router.ts';

const { host, port, databaseFile } = config;
app.listen(port, host, () => {
  const { connected, model, provider } = aiStatus();
  const addresses = host === '0.0.0.0' ? Object.values(os.networkInterfaces()).flat().filter(network => network?.family === 'IPv4' && !network.internal) : [];
  console.log([
    '', 'Sigo rodando',
    `App:  http://localhost:${port}`,
    ...addresses.map(network => `Celular (mesmo Wi-Fi): http://${network!.address}:${port}`),
    `API:  http://localhost:${port}/api  (${CATALOG.length} rotas)`,
    `Banco: ${config.store === 'dynamo' ? `DynamoDB ${config.table}` : databaseFile}`,
    `IA:   ${connected ? `${model} (${provider})` : 'desligada (cérebro local). Para ligar: FORJA_AI=on e FORJA_LLM_KEY (README)'}`, '',
  ].map(line => line && `  ${line}`).join('\n'));
});
