// Assistente (a barra "Fale com o Sigo" e o modo voz) e lembretes.
import type { Request, Response } from 'express';
import type { AnswerEvent } from '../../../../shared/api.types.ts';
import type { InnerApi } from '../../ai/api-client.ts';
import { dayPlan } from '../../ai/day-plan.ts';
import { runToolByName, toolDefinitions, ToolError } from '../../ai/tools.ts';
import { effectsOf } from '../../game/xp.ts';
import { moduleRoutes } from '../../http/router.ts';
import { innerCallKey, saveNow } from '../../http/store.ts';
import { anything, bool, list, number, read, required, text } from '../../http/validate.ts';
import { badRequest, HttpError, notFound } from '../../lib/errors.ts';
import { messageOf } from '../../lib/util.ts';
import * as assistant from './assistant.service.ts';
import * as attachments from './attachments.service.ts';
import * as conversations from './conversations.service.ts';
import * as offline from './offline.service.ts';
import * as reminders from './reminders.service.ts';

const route = moduleRoutes('assistant');

/* ---------- conversas ---------- */
route('GET', '/api/assistant', {
  tag: 'Assistant',
  summary: 'Como o assistente funciona agora: se a IA está ligada (e qual modelo) ou se responde o cérebro local, quantas ferramentas ele tem e o limite de tokens da conversa.',
}, ({ user }) => assistant.status(user));

route('GET', '/api/assistant/conversations', {
  tag: 'Assistant', summary: 'Conversas, da mais recente para a mais antiga.',
}, ({ user }) => conversations.conversations(user));

route('POST', '/api/assistant/conversations', {
  status: 201, tag: 'Assistant',
  summary: 'Abre uma conversa nova (vazia). persona_id (de GET /api/personas) faz a conversa ser com essa persona; sem ele, é com o Sigo, o assistente do app. A persona não muda depois.',
  body: { title: 'Planejamento da semana', persona_id: null },
}, ({ user, body }) => {
  const { title, persona_id } = read(body, { title: text, persona_id: text });
  return conversations.open(user, title, persona_id);
});

route('GET', '/api/assistant/roteiro', {
  tag: 'Assistant',
  summary: 'Roteiro de hoje: o que se faz todo dia (checklist, ações de metas com prazo até hoje, diário, rotina e revisão de recaída), em ordem de horário, com done true (feito), false (falta) ou null (sem como conferir), o próximo item e o bloco da rotina de agora. É o mesmo roteiro que o Sigo usa para guiar.',
}, ({ user }) => dayPlan(user));

route('POST', '/api/assistant/roteiro/start', {
  tag: 'Assistant',
  summary: 'Abre o dia: na primeira chamada do dia, cria uma conversa com o Sigo que começa pela mensagem do roteiro (sem chamar a IA) e devolve a conversa e a mensagem. Nas outras chamadas do mesmo dia, devolve {"started": false}. O app chama ao abrir o Assistente ou o modo voz.',
  body: {},
}, ({ user }) => {
  assistant.requireAssistant(user);
  return conversations.startDay(user);
});

route('GET', '/api/assistant/conversations/:id', {
  tag: 'Assistant', apps: ['companion'], summary: 'Uma conversa com todas as mensagens.',
}, ({ user, params }) => conversations.withMessages(user, params.id));

route('PATCH', '/api/assistant/conversations/:id', {
  tag: 'Assistant', summary: 'Renomeia a conversa.',
  body: { title: 'Ideias de carreira' },
}, ({ user, params, body }) => conversations.rename(user, params.id, read(body, { title: required(text) }).title));

route('DELETE', '/api/assistant/conversations/:id', {
  tag: 'Assistant', summary: 'Apaga a conversa, as mensagens e os anexos dela.',
}, ({ user, params }) => conversations.destroy(user, params.id));

/* ---------- mensagens ---------- */
const MESSAGE = { content: text, conversation_id: text, persona_id: text, voice: bool, attachment_ids: list, stream: bool, interrupt: bool };

route('POST', '/api/assistant/messages', {
  async: true, tag: 'Assistant', apps: ['companion'],
  summary: 'Manda uma mensagem e recebe a resposta. Com stream=true a resposta vem em NDJSON, uma linha por evento: start, asked (a pergunta foi guardada; traz o conversation_id), tool (cada ferramenta que a IA usa), ping (a cada 10 s), done (o mesmo { data, effects } do modo normal) ou error. Sem conversation_id, abre uma conversa nova, com o Sigo ou com a persona de persona_id (GET /api/personas). voice=true pede resposta curta, boa para ouvir, e a resposta traz reply.speech (frases com fonemas para a voz do aparelho). attachment_ids anexa arquivos enviados antes em /api/assistant/attachments (content pode ficar vazio); com a IA ligada, ela lê fotos, PDFs e arquivos de texto. interrupt=true, junto com conversation_id, para a resposta que ainda vinha nessa conversa: a pessoa falou por cima, e o modelo atende uma mensagem por vez. A interrompida termina com o erro interrupted e não fica na conversa, a não ser que já tenha criado ou marcado algo. Só fechar a conexão não interrompe: a resposta termina e fica guardada. A resposta diz quem respondeu (brain: ai ou local), quais ferramentas foram usadas e o que foi criado (lembretes, notas).',
  body: { content: 'Me lembra de ligar pro dentista amanhã às 10h', conversation_id: null, persona_id: null, voice: false, attachment_ids: [], interrupt: false },
}, async ({ user, xp, body, req, res }) => {
  assistant.requireAssistant(user);
  const { stream, ...message } = read(body, MESSAGE), api = innerApi(req);
  if (!stream) return assistant.answer(xp, message, api);
  return streamAnswer(res, async send => {
    const data = await assistant.answer(xp, message, api, {
      onAsked: conversation_id => send({ type: 'asked', conversation_id }), onTool: (name, args) => send({ type: 'tool', name, args }),
    });
    await saveNow();
    send({ type: 'done', data, effects: effectsOf(xp) });
  });
});
/** A IA chama a própria API com o token da pessoa, no endereço em que esta requisição chegou. */
function innerApi({ socket, headers }: Request): InnerApi {
  const host = (socket.localAddress ?? '127.0.0.1').replace(/^::ffff:/, '');
  return { authorization: headers.authorization ?? '', base: `http://${host.includes(':') ? `[${host}]` : host}:${socket.localPort}`, key: innerCallKey() };
}

const PING_EVERY = 10_000;
/** NDJSON, uma linha por evento: a resposta da IA pode passar de 60 s, e quem está no meio do caminho desiste antes se não receber nada. */
async function streamAnswer(res: Response, work: (send: (event: AnswerEvent) => void) => Promise<void>): Promise<void> {
  res.status(200).set({ 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' });
  res.flushHeaders();
  const send = (event: AnswerEvent) => { if (!res.writableEnded) res.write(JSON.stringify(event) + '\n'); };
  send({ type: 'start' });
  const ping = setInterval(() => send({ type: 'ping' }), PING_EVERY);
  try {
    await work(send);
  } catch (error) {
    send({ type: 'error', error: { code: error instanceof HttpError ? error.code : 'internal_error', message: messageOf(error) } });
    throw error;
  } finally {
    clearInterval(ping);
    res.end();
  }
}

/* ---------- sem internet ---------- */
route('GET', '/api/assistant/offline', {
  tag: 'Assistant', apps: ['companion'],
  summary: 'O que o Companion guarda no aparelho para funcionar sem internet: hoje e os próximos 6 dias (hábitos que vencem, os já feitos e a rotina), lembretes pendentes e próximas ações das metas. Cada hábito traz em said os jeitos de dizer que fez, em inglês e em português; untaught diz quantos ainda não têm.',
}, ({ user, xp }) => {
  assistant.requireAssistant(user);
  return offline.offlineCopy(xp);
});

route('POST', '/api/assistant/offline', {
  tag: 'Assistant', apps: ['companion'],
  summary: 'Recebe o que a pessoa fez sem internet: hábito feito num dia (até 7 dias atrás) ou lembrete novo, com a hora em que ela disse (said_at, em ms), de onde se conta o "tomorrow at 9". O id é de quem manda: mandar a mesma mudança de novo não repete. Cada uma volta como applied, already (já estava feito) ou refused (hábito arquivado, dia antigo demais ou formato errado), junto com a cópia atualizada. Dia que já fechou ganha o hábito no histórico, mas a sequência não é refeita.',
  body: { changes: [{ id: 'aparelho-0001', type: 'habit', habit_id: 'ID_DO_HABITO', day: '2026-12-31' }, { id: 'aparelho-0002', type: 'reminder', text: 'Call my mom tomorrow at 9', said_at: 1798740000000 }] },
}, ({ user, xp, body }) => {
  assistant.requireAssistant(user);
  return offline.applyChanges(xp, read(body, { changes: required(list) }).changes);
});

route('POST', '/api/assistant/offline/phrases', {
  async: true, tag: 'Assistant', apps: ['companion'],
  summary: 'Prepara, com a IA, os jeitos de dizer, em inglês e em português, os hábitos que ainda não têm (untaught). Uma chamada ao modelo para todos; sem nenhum faltando, ou sem IA, não faz nada.',
  body: {},
}, ({ user }) => {
  assistant.requireAssistant(user);
  return offline.teachHabits(user);
});

/* ---------- anexos e escanear ---------- */
route('POST', '/api/assistant/attachments', {
  status: 201, raw: '6mb', tag: 'Assistant', apps: ['companion'],
  summary: 'Envia um arquivo (até 4 MB; o app reduz fotos antes de enviar) para anexar numa mensagem: corpo binário, com Content-Type do arquivo e o nome em X-Filename. Devolve o id para usar em attachment_ids. Ex.: curl --data-binary @foto.jpg -H "Content-Type: image/jpeg" -H "X-Filename: foto.jpg".',
}, ({ user, req }) => {
  assistant.requireAssistant(user);
  return attachments.save(user, req.body, req.get('content-type'), req.get('x-filename'));
});

route('POST', '/api/assistant/transcribe', {
  async: true, tag: 'Assistant',
  summary: 'Escanear: transcreve fotos ou PDFs de páginas (caderno, papel, print), enviados antes em /api/assistant/attachments, e devolve o texto sem gravar nada. kind: note (Markdown, com título sugerido) ou diary (texto simples, sem título). Precisa da IA ligada. Os anexos são apagados depois da leitura. Para guardar: POST /api/notes ou PUT /api/diary/:day.',
  body: { attachment_ids: ['ID_DO_ANEXO'], kind: 'note' },
}, ({ user, body }) => {
  assistant.requireAssistant(user);
  const { attachment_ids, kind } = read(body, { attachment_ids: required(list), kind: text });
  return assistant.scan(user, attachment_ids, kind === 'diary' ? 'diary' : 'note');
});

/* ---------- ferramentas (para agentes de fora) ---------- */
route('GET', '/api/assistant/tools', {
  tag: 'Assistant', summary: 'Ferramentas que o assistente usa, com parâmetros em JSON Schema (formato de "tool use"). Só aparecem as dos módulos ligados.',
}, ({ user }) => toolDefinitions(user));

route('POST', '/api/assistant/tools/:name', {
  tag: 'Assistant', summary: 'Executa uma ferramenta direto. Ex.: /api/assistant/tools/search_notes com {"query":"entrevista"}.',
  body: { query: 'entrevista' },
}, ({ user, xp, params, body }) => {
  try {
    return { tool: params.name, result: runToolByName({ user, xp, source: 'api' }, params.name, body) };
  } catch (error) {
    if (!(error instanceof ToolError)) throw error;
    throw error.reason === 'unknown_tool' ? notFound('Tool') : badRequest(error.message);
  }
});

/* ---------- lembretes ---------- */
route('GET', '/api/reminders', {
  tag: 'Reminders',
  summary: 'Lembretes. status: pending (padrão), done ou all. due=1 traz só os que já venceram e ainda não foram avisados (o app usa para notificar).',
}, ({ user, query }) => reminders.reminders(user, query.status, !!query.due));

route('POST', '/api/reminders', {
  status: 201, tag: 'Reminders',
  summary: 'Cria um lembrete. Mande due_at (ISO) ou "when" em português ("amanhã às 10h", "daqui a 20 minutos"). A data também pode vir dentro do texto.',
  body: { text: 'Pagar a fatura', when: 'dia 15 às 9h' },
}, ({ user, body }) => reminders.create(user, read(body, { text: required(text), when: text, due_at: text, source: text })));

route('PATCH', '/api/reminders/:id', {
  tag: 'Reminders', summary: 'Edita texto ou horário (due_at ISO, when em português, ou due_at null para tirar a hora).',
  body: { when: 'sexta às 18h' },
}, ({ user, params, body }) => reminders.edit(user, params.id, { ...read(body, { text, when: text, due_at: anything }), ...(body.due_at === null ? { due_at: null } : {}) }));

route('POST', '/api/reminders/:id/done', {
  tag: 'Reminders', summary: 'Marca como feito.',
}, ({ user, params }) => reminders.mark(user, params.id, { done_at: Date.now() }));

route('POST', '/api/reminders/:id/undone', {
  tag: 'Reminders', summary: 'Volta para pendente.',
}, ({ user, params }) => reminders.mark(user, params.id, { done_at: null }));

route('POST', '/api/reminders/:id/notified', {
  tag: 'Reminders', summary: 'Registra que o app já avisou (evita aviso repetido em outro aparelho).',
}, ({ user, params }) => {
  reminders.mark(user, params.id, { notified_at: Date.now() });
  return { id: params.id, notified: true };
});

route('POST', '/api/reminders/:id/snooze', {
  tag: 'Reminders', summary: 'Adia: minutes (padrão 10) a partir de agora.',
  body: { minutes: 10 },
}, ({ user, params, body }) => reminders.snooze(user, params.id, read(body, { minutes: number }).minutes || undefined));

route('DELETE', '/api/reminders/:id', { tag: 'Reminders', summary: 'Apaga o lembrete.' }, ({ user, params }) => reminders.destroy(user, params.id));
