// O modo sem internet do Companion: o que ele leva no aparelho e a fila que volta depois. Com o servidor de verdade, no computador e
// como na AWS, e um modelo de mentira para os jeitos de dizer cada hábito.
import assert from 'node:assert/strict';
import { type ChildProcess, spawn } from 'node:child_process';
import http from 'node:http';
import net, { type AddressInfo } from 'node:net';
import path from 'node:path';
import { after, test } from 'node:test';
import type { HabitDto, OfflineDto, OfflineSync, ReminderDto, StateDto } from '../../shared/api.types.ts';
import { addDays, dayKey, HOUR } from '../src/lib/dates.ts';
import { fakeDynamo } from './fake-dynamo.ts';

let modelAnswer = '', modelCalls = 0;
const model = http.createServer((request, response) => {
  request.resume();
  modelCalls++;
  response.end(JSON.stringify({ choices: [{ message: { content: modelAnswer } }] }));
});
await new Promise<void>(done => model.listen(0, '127.0.0.1', done));
const running: ChildProcess[] = [], dynamo = await fakeDynamo();
after(() => { running.forEach(server => server.kill()); model.closeAllConnections(); model.close(); dynamo.close(); });

async function startSigo(env: Record<string, string>): Promise<string> {
  const probe = net.createServer().listen(0, '127.0.0.1');
  await new Promise(resolve => probe.once('listening', resolve));
  const { port } = probe.address() as AddressInfo, base = `http://127.0.0.1:${port}`, llm = `http://127.0.0.1:${(model.address() as AddressInfo).port}`;
  await new Promise(resolve => probe.close(resolve));
  running.push(spawn(process.execPath, [path.join(import.meta.dirname, '../src/server.ts')], {
    stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, PORT: String(port), FORJA_DB: ':memory:', FORJA_AI: 'on', FORJA_LLM_URL: llm, FORJA_LLM_KEY: '', FORJA_ORIGIN_SECRET: '', ...env },
  }));
  for (let tries = 0; tries < 100; tries++) {
    if (await fetch(`${base}/api/health`).then(({ ok }) => ok, () => false)) return base;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error('o servidor não abriu');
}
const person = (base: string, email: string) => {
  let token = '';
  const call = async <T>(method: string, route: string, body?: unknown): Promise<T> => {
    const response = await fetch(base + route, { method, signal: AbortSignal.timeout(10000), headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const answer = await response.json() as T & { data?: T; effects?: unknown };
    assert.ok(response.ok, `${method} ${route} ${response.status} ${JSON.stringify(answer)}`);
    return answer.effects && answer.data !== undefined ? answer.data : answer;
  };
  const start = async () => { ({ token } = await call<{ token: string }>('POST', '/api/auth/register', { email, password: 'segredo1', name: 'Ana' })); };
  return { call, start };
};

for (const [where, env] of [['no computador', {}], ['como na AWS', dynamo.env]] as const) test(`sem internet, ${where}`, async t => {
  const base = await startSigo(env), { call, start } = person(base, 'ana@example.com');
  await start();
  const dog = await call<HabitDto>('POST', '/api/habits', { label: 'Passear com o cachorro' }), read = await call<HabitDto>('POST', '/api/habits', { label: 'Ler 20 páginas', type: 'number', goal: 20 });
  const copy = () => call<OfflineDto>('GET', '/api/assistant/offline'), send = (changes: unknown[]) => call<OfflineSync>('POST', '/api/assistant/offline', { changes });
  const first = await copy(), today = first.days[0]!.day, statuses = ({ results }: OfflineSync) => results.map(({ status }) => status);

  await t.test('leva hoje e os próximos dias', () => {
    assert.equal(today, dayKey(first.timezone));
    assert.deepEqual(first.days.map(({ day }) => day), Array.from({ length: 7 }, (_, index) => addDays(today, index)));
    assert.deepEqual(first.days[6]!.due, [dog.id, read.id]);
    assert.deepEqual([first.untaught, first.habits.map(({ said }) => said)], [2, [[], []]]);
  });
  await t.test('a IA prepara os jeitos de dizer uma vez só, e de novo se o nome mudar', async () => {
    modelAnswer = 'Aqui está: [["walk the dog", "take the dog out"], ["read", 7, " "]]';
    assert.deepEqual(await call('POST', '/api/assistant/offline/phrases', {}), { taught: 2 });
    const { habits, untaught } = await copy();
    assert.deepEqual([untaught, habits.map(({ said }) => said)], [0, [['walk the dog', 'take the dog out'], ['read']]]);
    const calls = modelCalls;
    assert.deepEqual(await call('POST', '/api/assistant/offline/phrases', {}), { taught: 0 });
    assert.equal(modelCalls, calls);
    await call('PATCH', `/api/habits/${read.id}`, { label: 'Ler antes de dormir' });
    assert.equal((await copy()).untaught, 1);
    assert.ok(!JSON.stringify(await call<StateDto>('GET', '/api/state')).includes('take the dog out'), 'isso é só do Companion');
  });
  await t.test('depois de mudar o nome, a IA prepara o novo, com o português junto', async () => {
    modelAnswer = '[["read", "li um pouco"]]';
    assert.deepEqual(await call('POST', '/api/assistant/offline/phrases', {}), { taught: 1 });
    const { habits, untaught } = await copy();
    assert.deepEqual([untaught, habits[1]!.said], [0, ['read', 'li um pouco']]);
    await call('PATCH', `/api/habits/${read.id}`, { label: 'Ler' });
    assert.equal((await copy()).untaught, 1);
  });
  await t.test('a fila entra uma vez, mesmo mandada de novo', async () => {
    const saidAt = Date.now() - 2 * HOUR, queue = [
      { id: 'aparelho-1', type: 'habit', habit_id: dog.id, day: today }, { id: 'aparelho-2', type: 'reminder', text: 'call my mom in 5 hours', said_at: saidAt },
    ];
    const sent = await send(queue);
    assert.deepEqual(statuses(sent), ['applied', 'applied']);
    assert.deepEqual(sent.offline.days[0]!.done, [dog.id]);
    assert.deepEqual(statuses(await send(queue)), ['already', 'already']);
    const reminders = await call<ReminderDto[]>('GET', '/api/reminders');
    assert.deepEqual(reminders.map(({ text, due_ts }) => [text, due_ts]), [['Call my mom', saidAt + 5 * HOUR]]); // conta de quando ela disse
  });
  await t.test('hábito com número entra com a meta cheia', async () => {
    assert.deepEqual(statuses(await send([{ id: 'aparelho-3', type: 'habit', habit_id: read.id, day: today }])), ['applied']);
    const { items } = await call<{ items: { id: string; value: number; done: boolean }[] }>('GET', '/api/checklist');
    assert.deepEqual(items.map(({ value, done }) => [value, done]), [[1, true], [20, true]]);
  });
  await t.test('o que não dá é recusado sem segurar o resto', async () => {
    const other = person(base, 'bia@example.com');
    await other.start();
    const hers = await other.call<HabitDto>('POST', '/api/habits', { label: 'Yoga' });
    const sent = await send([
      { id: 'aparelho-4', type: 'habit', habit_id: hers.id, day: today }, { id: 'aparelho-5', type: 'habit', habit_id: dog.id, day: addDays(today, -1) }, { id: 'aparelho-6', type: 'apagar' }, null, 'x', { id: 'curto', type: 'reminder', text: 'x', said_at: 1 },
      { id: 'aparelho-7', type: 'reminder', text: 'buy milk', said_at: Date.now() },
    ]);
    assert.deepEqual(statuses(sent), ['refused', 'refused', 'refused', 'refused', 'refused', 'refused', 'applied']); // ontem o hábito ainda não existia
    assert.deepEqual((await other.call<OfflineDto>('GET', '/api/assistant/offline')).days[0]!.done, []);
  });
  await t.test('a IA falha: os hábitos seguem sem os jeitos de dizer, e o resto funciona', async () => {
    modelAnswer = 'não sei';
    assert.deepEqual(await call('POST', '/api/assistant/offline/phrases', {}), { taught: 0 });
    assert.equal((await copy()).untaught, 1);
  });
});
