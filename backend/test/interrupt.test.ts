// A pessoa fala por cima enquanto a IA pensa: a mensagem nova para a resposta antiga, que não fica na conversa nem segura o modelo.
// Com o servidor de verdade, num processo só (no computador) e em dois que dividem o banco (na AWS, a mensagem nova cai em outra Lambda).
import assert from 'node:assert/strict';
import { type ChildProcess, spawn } from 'node:child_process';
import http from 'node:http';
import net, { type AddressInfo } from 'node:net';
import path from 'node:path';
import { after, test } from 'node:test';
import type { AnswerEvent, ConversationDto, MessageDto } from '../../shared/api.types.ts';
import { fakeDynamo } from './fake-dynamo.ts';

/* ---------- o modelo: pensa sem parar quando a mensagem tem "demora", e anota o que recebeu e quem desistiu dele ---------- */
interface Asked { messages: { role: string; content: string }[] }
const received: string[] = [], dropped: string[] = [], modelSaid = (message: object) => JSON.stringify({ choices: [{ message }] });
const model = http.createServer(async (request, response) => {
  let body = '';
  try { for await (const chunk of request) body += chunk; } catch { return; } // desistiram antes de o pedido chegar inteiro
  const { messages } = JSON.parse(body) as Asked, last = messages.at(-1)!, question = messages.findLast(({ role }) => role === 'user')!.content;
  received.push(question);
  if (question.includes('lembrete') && last.role !== 'tool') {
    const args = JSON.stringify({ tipo: 'lembrete', dados: { text: 'Regar as plantas', when: 'amanhã às 10h' } });
    return void response.end(modelSaid({ content: '', tool_calls: [{ id: '1', type: 'function', function: { name: 'criar', arguments: args } }] }));
  }
  if (!question.includes('demora')) return void response.end(modelSaid({ content: 'resposta nova' }));
  const late = setTimeout(() => response.end(modelSaid({ content: 'resposta antiga' })), 2500);
  response.on('close', () => { clearTimeout(late); if (!response.writableEnded) dropped.push(question); });
});
await new Promise<void>(done => model.listen(0, '127.0.0.1', done));

async function until(what: string, happened: () => boolean): Promise<void> {
  for (let tries = 0; tries < 200; tries++) { if (happened()) return; await new Promise(resolve => setTimeout(resolve, 20)); }
  assert.fail(`não aconteceu: ${what}`);
}

/* ---------- os servidores ---------- */
const running: ChildProcess[] = [], dynamo = await fakeDynamo();
after(() => { running.forEach(server => server.kill()); model.closeAllConnections(); model.close(); dynamo.close(); });

async function freePort(): Promise<number> {
  const probe = net.createServer().listen(0, '127.0.0.1');
  await new Promise(resolve => probe.once('listening', resolve));
  const { port } = probe.address() as AddressInfo;
  await new Promise(resolve => probe.close(resolve));
  return port;
}
async function startSigo(env: Record<string, string>): Promise<string> {
  const port = await freePort(), base = `http://127.0.0.1:${port}`, llm = `http://127.0.0.1:${(model.address() as AddressInfo).port}`;
  const server = spawn(process.execPath, [path.join(import.meta.dirname, '../src/server.ts')], {
    stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, PORT: String(port), FORJA_DB: ':memory:', FORJA_AI: 'on', FORJA_LLM_URL: llm, FORJA_LLM_KEY: '', FORJA_ORIGIN_SECRET: '', ...env },
  });
  running.push(server);
  for (let tries = 0; tries < 100; tries++) {
    if (await fetch(`${base}/api/health`).then(({ ok }) => ok, () => false)) return base;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error('o servidor não abriu');
}

const headers = (token: string) => ({ 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) });
async function signUp(base: string): Promise<string> {
  const response = await fetch(`${base}/api/auth/register`, { method: 'POST', headers: headers(''), body: JSON.stringify({ email: 'ana@example.com', password: 'segredo1', name: 'Ana' }) });
  return (await response.json() as { token: string }).token;
}
/** Manda por voz e lê os eventos até `until` (ou até o fim). */
async function say(base: string, token: string, message: object, { until, signal }: { until?: AnswerEvent['type']; signal?: AbortSignal } = {}) {
  const response = await fetch(`${base}/api/assistant/messages`, { method: 'POST', signal, headers: headers(token), body: JSON.stringify({ voice: true, stream: true, ...message }) });
  const events: AnswerEvent[] = [], lines = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  let rest = '';
  const readOn = async (type?: AnswerEvent['type']): Promise<AnswerEvent[]> => {
    while (!type || !events.some(event => event.type === type)) {
      const { value, done } = await lines.read();
      if (done) break;
      const parts = (rest + value).split('\n');
      rest = parts.pop()!;
      events.push(...parts.map(line => JSON.parse(line) as AnswerEvent));
    }
    return events;
  };
  await readOn(until);
  return { events, readOn };
}
const conversationIn = (events: AnswerEvent[]) => events.flatMap(event => event.type === 'asked' ? [event.conversation_id] : [])[0]!;
async function saved(base: string, token: string, id: string): Promise<string[]> {
  const { messages } = await (await fetch(`${base}/api/assistant/conversations/${id}`, { headers: headers(token) })).json() as ConversationDto & { messages: MessageDto[] };
  return messages.map(({ content }) => content);
}

const setups: [name: string, start: () => Promise<[first: string, second: string]>][] = [
  ['no computador', async () => { const base = await startSigo({}); return [base, base]; }],
  ['em duas Lambdas', async () => Promise.all([startSigo(dynamo.env), startSigo(dynamo.env)])],
];
for (const [where, start] of setups) test(`falar por cima, ${where}`, async t => {
  const [first, second] = await start(), token = await signUp(first);

  await t.test('para a resposta antiga: ela larga o modelo e não fica na conversa', async () => {
    const old = await say(first, token, { content: 'demora um' }, { until: 'asked' }), conversation_id = conversationIn(old.events);
    await until('o modelo receber a primeira', () => received.some(question => question.includes('demora um'))); // interrompida antes disso, ela nem chega a ele
    const { events } = await say(second, token, { content: 'pergunta nova', conversation_id, interrupt: true });
    assert.equal(events.at(-1)!.type, 'done');
    const end = (await old.readOn()).at(-1)!;
    assert.ok(end.type === 'error' && end.error.code === 'interrupted', JSON.stringify(end));
    await until('o modelo ser largado', () => dropped.some(question => question.includes('demora um')));
    assert.deepEqual(await saved(second, token, conversation_id), ['demora um', 'pergunta nova', 'resposta nova']);
  });
  await t.test('o que a IA já tinha criado continua dito na conversa', async () => {
    const old = await say(first, token, { content: 'cria um lembrete, e demora' }, { until: 'tool' }), conversation_id = conversationIn(old.events);
    await say(second, token, { content: 'pergunta nova', conversation_id, interrupt: true });
    await old.readOn();
    const messages = await saved(second, token, conversation_id);
    assert.ok(messages.some(content => content.startsWith('Feito (') && content.includes('falou de novo')), messages.join(' | '));
    assert.ok(!messages.includes('resposta antiga'));
  });
  await t.test('sair no meio não é interromper: a resposta termina e fica guardada', async () => {
    const leaving = new AbortController(), old = await say(first, token, { content: 'demora dois' }, { until: 'asked', signal: leaving.signal }), id = conversationIn(old.events);
    leaving.abort();
    await say(second, token, { content: 'outra conversa' });
    for (let tries = 0; tries < 40 && (await saved(first, token, id)).length < 2; tries++) await new Promise(resolve => setTimeout(resolve, 100));
    assert.deepEqual(await saved(first, token, id), ['demora dois', 'resposta antiga']);
  });
});
