// Falar por cima no modo voz: ele cala na hora, larga a resposta que vinha e ouve a frase inteira, pensando ou falando. E a própria voz, ou a
// TV, não o interrompe. Os serviços (voz, chat e API) e o ouvido são os de verdade; o navegador, os modelos e o servidor, de mentira.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http, { type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, afterEach, test } from 'node:test';
import { build } from 'esbuild';
import { calibrated, ECHO, ME, microphone, openBrowser, speaker, TV, useListener } from './fake-browser.mts';

/* ---------- o servidor: guarda cada pergunta e só responde quando o teste manda ---------- */
interface Asked { content: string; conversation_id?: string | null; interrupt?: boolean; cancelled: boolean; answer(content: string): void }
let asked: Asked[] = [];
const speech = [1, 2, 3].map(i => ({ text: `Frase ${i}.`, ps: 'a' }));
const server = http.createServer(async (request, response) => {
  let body = '';
  for await (const chunk of request) body += chunk;
  if (request.url === '/api/assistant/messages') return open(JSON.parse(body), response);
  response.end(request.url === '/api/assistant/conversations' ? '[]' : JSON.stringify({ data: { started: false } }));
});
function open(message: Omit<Asked, 'cancelled' | 'answer'>, response: ServerResponse): void {
  const conversation_id = message.conversation_id ?? 'c1', send = (event: object) => response.write(JSON.stringify(event) + '\n');
  const question: Asked = {
    ...message, cancelled: false,
    answer: content => {
      send({ type: 'done', data: { conversation_id, message: { id: `p${asked.length}`, role: 'user', content: message.content }, reply: { id: `r${asked.length}`, role: 'assistant', content, speech } }, effects: {} });
      response.end();
    },
  };
  response.on('close', () => { question.cancelled = !response.writableEnded; });
  send({ type: 'start' });
  send({ type: 'asked', conversation_id });
  asked.push(question);
}
await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
after(() => { server.closeAllConnections(); server.close(); });

/* ---------- os serviços ---------- */
openBrowser(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
const root = path.resolve(import.meta.dirname, '..'), folder = fs.mkdtempSync(path.join(os.tmpdir(), 'sigo-voz-')), app = './src/app';
after(() => fs.rmSync(folder, { recursive: true }));
await build({
  stdin: {
    contents: `import '@angular/compiler';
      export { Injector, signal } from '@angular/core';
      export { Listener } from './src/workers/listener';
      export { VoiceModeService } from '${app}/screens/dashboard/voice-mode/voice-mode.service';
      export { HomeChatService } from '${app}/screens/dashboard/home-chat/home-chat.service';
      export { ConnectionService } from '${app}/service/connection.service'; export { PersonaService } from '${app}/service/persona.service';
      export { ReminderService } from '${app}/service/reminder.service'; export { StateService } from '${app}/service/state.service';
      export { ToastService } from '${app}/service/toast.service'; export { AssistantService } from '${app}/service/assistant.service';
      export { ApiService } from '${app}/service/api.service'; export { NetworkActivity } from '${app}/core/network-activity';`,
    resolveDir: root, loader: 'ts',
  },
  bundle: true, outfile: path.join(folder, 'servicos.mjs'), format: 'esm', target: 'es2022', logLevel: 'error', tsconfig: path.join(root, 'tsconfig.app.json'),
});
const it = await import(path.join(folder, 'servicos.mjs'));
useListener(it.Listener);

const settle = () => new Promise(resolve => setTimeout(resolve, 30));
async function until(what: string, happened: () => boolean): Promise<void> {
  for (let tries = 0; tries < 200; tries++) { if (happened()) return; await new Promise(resolve => setTimeout(resolve, 5)); }
  assert.fail(`não aconteceu: ${what}`);
}
interface Voice { start(): Promise<void>; stop(): void; state(): string; reply(): string }
let voice: Voice | null = null, warnings: unknown[] = [];
afterEach(() => { voice?.stop(); voice = null; });

/** Abre o modo voz e faz a primeira pergunta. */
async function talk({ onlyMe = false } = {}) {
  asked = []; warnings = []; speaker.playing = []; speaker.started = [];
  calibrated(onlyMe);
  const warn = (what: unknown) => { warnings.push(what); }, real = [it.VoiceModeService, it.HomeChatService, it.AssistantService, it.ApiService, it.NetworkActivity];
  const injector = it.Injector.create({ providers: [
    ...real.map(useClass => ({ provide: useClass, useClass })),
    { provide: it.ConnectionService, useValue: { whenBack() {}, reached() {}, fail: () => warn('sem conexão') } },
    { provide: it.ToastService, useValue: { error: warn, show: warn } },
    { provide: it.PersonaService, useValue: { list: it.signal([]), load: async () => undefined } },
    { provide: it.StateService, useValue: { celebrate() {}, refresh: async () => undefined } },
    { provide: it.ReminderService, useValue: {} },
  ] });
  const chat = injector.get(it.HomeChatService);
  voice = injector.get(it.VoiceModeService) as Voice;
  await voice.start();
  await until('o ouvido aberto', () => voice!.state() === 'listening');
  await microphone.say(ME, 'qual é a primeira pergunta');
  await until('a primeira pergunta', () => asked.length === 1);
  await settle(); // o "asked" chega
  return { voice, chat: (): string[] => chat.messages().map(({ content }: { content: string }) => content), busy: (): boolean => chat.busy() };
}
const FIRST = 'qual é a primeira pergunta', SECOND = 'espera eu quis dizer outra coisa';

test('pensando: cancela o pedido, ouve a frase inteira, e a resposta antiga não aparece nem é falada', async () => {
  const { voice, chat, busy } = await talk(), [old] = asked;
  await microphone.say(ME, SECOND, { frames: 10 });
  await until('o cancelamento, já no começo da fala', () => old!.cancelled);
  assert.deepEqual([voice.state(), busy()], ['hearing', false]);
  await microphone.say(ME, SECOND, { skip: 10 });
  await until('a segunda pergunta', () => asked.length === 2);
  old!.answer('resposta antiga');
  await settle();
  const { content, interrupt, conversation_id } = asked[1]!;
  assert.deepEqual({ content, interrupt, conversation_id }, { content: SECOND, interrupt: true, conversation_id: 'c1' }); // o servidor para a antiga
  assert.deepEqual([chat(), speaker.started, voice.reply()], [[FIRST, SECOND], [], '']);
  asked[1]!.answer('resposta nova');
  await until('a fala da resposta nova', () => speaker.playing.length === 3);
  assert.deepEqual([chat(), warnings], [[FIRST, SECOND, 'resposta nova'], []]); // e cancelar não é ficar sem conexão
});

test('a resposta chega no meio da frase: ele cala, e a frase não perde o começo', async () => {
  const { voice } = await talk();
  await microphone.say(ME, SECOND, { frames: 5 });
  asked[0]!.answer('resposta antiga');
  await until('a fala', () => speaker.playing.length === 3);
  await microphone.say(ME, SECOND, { skip: 5, frames: 5 });
  assert.deepEqual([speaker.playing.length, voice.state()], [0, 'hearing']);
  await microphone.say(ME, SECOND, { skip: 10 });
  await until('a segunda pergunta', () => asked.length === 2);
  assert.deepEqual([asked[1]!.content, asked[1]!.interrupt], [SECOND, undefined]); // a primeira já tinha terminado
});

test('a própria voz no microfone não o interrompe, e ele volta a ouvir quando acaba', async () => {
  const { voice } = await talk();
  await microphone.say(ECHO, 'um resto de som qualquer');
  assert.equal(asked[0]!.cancelled, false);
  asked[0]!.answer('resposta');
  await until('a fala', () => speaker.playing.length === 3);
  await microphone.say(ECHO, 'a resposta dele voltando pelo microfone');
  assert.deepEqual([speaker.playing.length, voice.state(), asked.length], [3, 'speaking', 1]);
  speaker.finish();
  await until('voltar a ouvir', () => voice.state() === 'listening');
});

test('"pare de falar": cala, e nada vai para a IA', async () => {
  const { voice } = await talk();
  asked[0]!.answer('resposta');
  await until('a fala', () => speaker.playing.length === 3);
  await microphone.say(ME, 'pare de falar');
  await settle();
  assert.deepEqual([speaker.playing.length, voice.state(), asked.length], [0, 'listening', 1]);
});

test('"Só a minha voz", falando: pausa ao ouvir alguém; se era a pessoa, descarta a fila', async () => {
  const { voice } = await talk({ onlyMe: true });
  asked[0]!.answer('resposta antiga');
  await until('a fala', () => speaker.playing.length === 3);
  await microphone.say(ME, SECOND, { frames: 10 }); // 0,3 s: ainda não dá para saber quem é
  assert.deepEqual([speaker.playing.length, voice.state()], [0, 'speaking']);
  await microphone.say(ME, SECOND, { skip: 10 });
  await until('a segunda pergunta', () => asked.length === 2);
  assert.deepEqual([asked[1]!.content, speaker.started], [SECOND, [1, 2, 3]]);
});

test('"Só a minha voz", com a TV: a fala continua de onde parou, e não para de novo na mesma resposta', async () => {
  const { voice } = await talk({ onlyMe: true });
  asked[0]!.answer('resposta');
  await until('a fala', () => speaker.playing.length === 3);
  await microphone.say(TV, 'no próximo bloco', { frames: 10 });
  assert.equal(speaker.playing.length, 0);
  await microphone.say(TV, 'no próximo bloco', { skip: 10 });
  await until('a fala de volta', () => speaker.playing.length === 3);
  await microphone.say(TV, 'as notícias de hoje', { frames: 10 });
  assert.deepEqual([speaker.playing.length, voice.state(), asked.length], [3, 'speaking', 1]);
});

test('"Só a minha voz", pensando: a resposta que chega espera saber quem falou', async () => {
  for (const who of [ME, TV]) {
    const { voice } = await talk({ onlyMe: true });
    await microphone.say(who, SECOND, { frames: 10 });
    asked[0]!.answer('resposta antiga');
    await settle();
    assert.deepEqual([voice.reply(), speaker.started], ['', []]);
    await microphone.say(who, SECOND, { skip: 10 });
    if (who === TV) {
      await until('a fala, porque era a TV', () => speaker.playing.length === 3);
      assert.equal(voice.reply(), 'resposta antiga');
    } else {
      await until('a segunda pergunta', () => asked.length === 2);
      assert.deepEqual([voice.reply(), speaker.started], ['', []]);
    }
    voice.stop();
  }
});
