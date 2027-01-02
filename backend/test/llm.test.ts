// O que o Sigo manda ao modelo: toda chamada leva o reasoning_effort (sem ele, o servidor próprio usa o nível mais lento).
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, test } from 'node:test';

let sent: Record<string, unknown> = {};
const server = http.createServer(async (request, response) => {
  let body = '';
  for await (const chunk of request) body += chunk;
  sent = JSON.parse(body);
  response.end(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }));
});
await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
after(() => server.close());

// vazio = o padrão, mesmo que o .env diga outra coisa
Object.assign(process.env, { FORJA_DB: ':memory:', FORJA_AI: 'on', FORJA_LLM_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, FORJA_LLM_KEY: '', FORJA_LLM_REASONING: '' });
const { chat, complete } = await import('../src/ai/llm.ts');

test('conversa e pedido avulso levam reasoning_effort low, com folga para o raciocínio', async () => {
  for (const ask of [chat, complete]) {
    sent = {};
    await ask([{ role: 'user', content: 'oi' }], { max_tokens: 100 });
    assert.equal(sent.reasoning_effort, 'low');
    assert.equal(sent.max_tokens, 100 + 1024);
  }
});
