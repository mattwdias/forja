// Ferramenta "call_api": a IA faz pela API tudo o que a pessoa faz nas telas (o app web usa a mesma API).
// A lista de rotas vem do catálogo (GET /api), então rota nova já entra sozinha, desde que tenha summary e body de exemplo.
// A chamada vai para o próprio servidor com o token da pessoa: mesmas permissões, mesmas regras de XP.
const BLOCKED_TAGS = new Set(['Auth', 'Data', 'Meta', 'Assistant', 'Voice']); // conta, senha, tokens, apagar tudo, importar, o próprio chat
const BLOCKED = [/^GET \/api\/state$/, /^PUT \/api\/profile\/(avatar|background)$/]; // grande demais / precisa de imagem em base64
const CONFIRM = r => r.method === 'DELETE' || /prestige/.test(r.path) || /irrevers/i.test(r.summary || ''); // só depois de a pessoa confirmar
const MAX_RESULT = 12000;
// Confirmação garantida pelo servidor, não pelo modelo: a 1ª chamada só registra o pedido; a mesma chamada
// só vale numa mensagem SEGUINTE da pessoa (ela teve a chance de dizer sim ou não), em até 10 minutos.
const pending = new Map(); // id da pessoa → { key, turn, at }
const CONFIRM_MS = 10 * 60e3;

let routes = null;
function list() {
  if (routes) return routes;
  const { CATALOG } = require('../app');
  routes = CATALOG.filter(r => r.auth !== false && !r.raw && !BLOCKED_TAGS.has(r.tag) && !BLOCKED.some(re => re.test(`${r.method} ${r.path}`)))
    .map(r => ({ ...r, re: new RegExp('^' + r.path.replace(/:[a-zA-Z_]+/g, '[^/]+') + '$') }));
  return routes;
}
// texto para o prompt do sistema: uma linha por rota, agrupadas por área
function catalogText() {
  const by = {};
  for (const r of list()) (by[r.tag] = by[r.tag] || []).push(`${r.method} ${r.path}: ${(r.summary || '').trim()}${r.body ? ` Corpo: ${JSON.stringify(r.body)}` : ''}${CONFIRM(r) ? ' [confirmar antes]' : ''}`);
  return Object.entries(by).map(([tag, ls]) => `## ${tag}\n${ls.join('\n')}`).join('\n');
}

const definition = {
  name: 'call_api', module: 'assistente', mutates: true,
  description: 'Faz no app qualquer coisa que a pessoa faria nas telas, chamando a API do Forja (a lista de rotas está nas instruções). Use quando nenhuma ferramenta específica servir: criar, editar ou apagar hábitos, metas, ações, rotina, quests, treinos, finanças, notas, vícios, desafios, vídeos, música, módulos, perfil etc. Troque :id no caminho por um id de verdade, que você descobre com um GET antes. Rotas marcadas [confirmar antes] respondem needs_confirmation na primeira vez: pergunte à pessoa e, se ela disser sim na mensagem seguinte, chame de novo igual.',
  input_schema: {
    type: 'object',
    properties: {
      method: { type: 'string', enum: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] },
      path: { type: 'string', description: 'caminho da rota, começando com /api/ (ex.: /api/habits ou /api/goals/ID/actions)' },
      body: { type: 'object', description: 'corpo JSON (POST, PUT, PATCH), como no exemplo da rota', additionalProperties: true },
      query: { type: 'object', description: 'parâmetros de busca do GET, opcional', additionalProperties: true },
    },
    required: ['method', 'path'],
  },
};

const trim = v => { const s = JSON.stringify(v ?? null); return s.length > MAX_RESULT ? s.slice(0, MAX_RESULT) + '… (cortado)' : s; };

// executa; devolve o texto para a IA e, se houve XP ou medalha, junta no ctx da mensagem (o app mostra os avisos)
async function call({ api, ctx, u, turn }, a) {
  const method = String(a.method || '').toUpperCase(), path = String(a.path || '').split('?')[0];
  if (!api || !api.auth) return { error: 'API indisponível neste contexto' };
  if (!/^\/api\//.test(path) || path.includes('..')) return { error: 'O caminho precisa começar com /api/' };
  const r = list().find(x => x.method === method && x.re.test(path));
  if (!r) return { error: `Rota não permitida ou inexistente: ${method} ${path}. Use uma rota da lista.` };
  if (CONFIRM(r)) {
    const key = `${method} ${path}`, p = u && pending.get(u.id);
    if (!(p && p.key === key && p.turn !== turn && Date.now() - p.at < CONFIRM_MS)) {
      if (u) pending.set(u.id, { key, turn, at: Date.now() });
      return { needs_confirmation: true, done: false, message: 'Nada foi feito ainda. Diga à pessoa exatamente o que vai apagar ou mudar e pergunte se pode. Espere a resposta: se ela disser sim, chame de novo com o mesmo method e path.' };
    }
    pending.delete(u.id);
  }
  const qs = a.query && typeof a.query === 'object' ? '?' + new URLSearchParams(Object.entries(a.query).map(([k, v]) => [k, String(v)])) : '';
  const res = await fetch(api.base + path + qs, {
    method, signal: AbortSignal.timeout(60000),
    headers: { authorization: api.auth, ...(method === 'GET' || method === 'DELETE' ? {} : { 'content-type': 'application/json' }) },
    body: method === 'GET' || method === 'DELETE' ? undefined : JSON.stringify(a.body || {}),
  });
  const j = await res.json().catch(() => null);
  if (!res.ok) return { status: res.status, error: j?.error || j };
  if (j && j.effects && ctx) {
    (j.effects.xp_events || []).forEach(e => ctx.xp.push(e));
    (j.effects.new_badges || []).forEach(b => ctx.badges.push(b));
  }
  return { status: res.status, result: j && 'data' in j && 'effects' in j ? j.data : j };
}

module.exports = { definition, call, catalogText, trim, list };
