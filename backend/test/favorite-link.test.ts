// Favoritar um vídeo pelo link, sem o canal na curadoria. Com o servidor de verdade, no computador e como na AWS.
import assert from 'node:assert/strict';
import { type ChildProcess, spawn } from 'node:child_process';
import net, { type AddressInfo } from 'node:net';
import path from 'node:path';
import { after, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import type { VideoCategoryDto, VideoDto } from '../../shared/api.types.ts';
import { fakeDynamo } from './fake-dynamo.ts';

const running: ChildProcess[] = [], dynamo = await fakeDynamo();
after(() => { running.forEach(server => server.kill()); dynamo.close(); });

async function startSigo(env: Record<string, string>): Promise<string> {
  const probe = net.createServer().listen(0, '127.0.0.1');
  await new Promise(resolve => probe.once('listening', resolve));
  const { port } = probe.address() as AddressInfo, base = `http://127.0.0.1:${port}`;
  await new Promise(resolve => probe.close(resolve));
  running.push(spawn(process.execPath, ['--import', pathToFileURL(path.join(import.meta.dirname, 'fake-youtube.ts')).href, path.join(import.meta.dirname, '../src/server.ts')], {
    stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, PORT: String(port), FORJA_DB: ':memory:', FORJA_LLM_URL: '', FORJA_LLM_KEY: '', FORJA_ORIGIN_SECRET: '', ...env },
  }));
  for (let tries = 0; tries < 100; tries++) {
    if (await fetch(`${base}/api/health`).then(({ ok }) => ok, () => false)) return base;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error('o servidor não abriu');
}

for (const [where, env] of [['no computador', {}], ['como na AWS', dynamo.env]] as const) {
  test(`favorito pelo link, ${where}`, async () => {
    const base = await startSigo(env);
    let token = '';
    const ask = async (method: string, route: string, body?: unknown) => {
      const response = await fetch(base + route, { method, headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) }, body: body === undefined ? undefined : JSON.stringify(body) });
      return { status: response.status, answer: await response.json() as { data?: unknown; effects?: unknown } };
    };
    const ok = async <T>(method: string, route: string, body?: unknown): Promise<T> => {
      const { status, answer } = await ask(method, route, body);
      assert.ok(status < 300, `${method} ${route} ${status} ${JSON.stringify(answer)}`);
      return (answer.effects && answer.data !== undefined ? answer.data : answer) as T;
    };
    const favorites = () => ok<VideoDto[]>('GET', '/api/videos/favorites');
    const add = (url: string) => ok<VideoDto>('POST', '/api/videos/favorites', { url });
    ({ token } = await ok<{ token: string }>('POST', '/api/auth/register', { email: `link-${where.length}@exemplo.com`, password: 'segredo1', name: 'Ana' }));
    const before = (await favorites()).length;

    for (const url of ['https://youtu.be/solto000001?si=abc', 'https://www.youtube.com/watch?v=solto000001&t=30s']) await add(url); // duas vezes: um só
    const [video, ...others] = await favorites();
    assert.equal(others.length, before);
    assert.deepEqual([video!.youtube_id, video!.title, video!.channel, video!.channel_id, video!.favorite], ['solto000001', 'Como estudar melhor', 'Canal Qualquer', '', true]);
    assert.equal((await ok<VideoDto[]>('GET', '/api/videos/search?q=estudar%20qualquer'))[0]?.youtube_id, 'solto000001');

    assert.equal((await ask('POST', '/api/videos/favorites', { url: 'https://vimeo.com/123' })).status, 400);
    assert.equal((await ask('POST', '/api/videos/favorites', { url: 'https://youtu.be/sumiu000000' })).status, 404);
    assert.equal((await add('https://youtu.be/calado00000')).title, 'Vídeo do YouTube'); // o YouTube não respondeu: guarda assim mesmo
    await ok('DELETE', '/api/videos/calado00000/favorite');
    await ok('PUT', '/api/videos/solto000001/watched');
    assert.equal((await favorites()).length, before + 1);

    // o canal entra depois e traz o mesmo vídeo: fica um só, ainda favorito e visto
    const category = await ok<VideoCategoryDto>('POST', '/api/videos/categories', { name: 'Estudo' });
    const channel = await ok<{ ok: boolean; error?: string }>('POST', '/api/videos/channels', { category_id: category.id, youtube_channel: 'UC' + 'a'.repeat(22) });
    assert.ok(channel.ok, channel.error);
    const same = (await favorites()).filter(({ youtube_id }) => youtube_id === 'solto000001');
    assert.equal(same.length, 1);
    assert.ok(same[0]!.channel_id && same[0]!.watched);
    await ok('DELETE', '/api/videos/solto000001/favorite');
    assert.equal((await favorites()).length, before);
  });
}
