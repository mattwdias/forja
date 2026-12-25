// Módulo personas. Personas do assistente: um prompt próprio e notas da pessoa como base de conhecimento.
// A conversa escolhe a persona ao começar (persona_id em POST /api/assistant/messages ou /conversations);
// sem persona, quem responde é a Forja, o assistente do app. Depende do módulo assistant ligado.
// Regras do prompt e das notas: agent/personas.js.
const route = require('../app').moduleRoute('personas');
const { db } = require('../db');
const E = require('../engine');
const { uid, pick, bad, HttpError } = require('../util');
const P = require('../agent/personas');

const MAX_SOURCES = 300;
const needModule = u => { if (!E.moduleOn(u, 'assistant')) throw new HttpError(409, 'module_disabled', 'Personas are part of the "assistant" module, which is turned off. Turn it on with PUT /api/modules/assistant {"enabled":true}'); };
// fontes: [{ kind: note|folder|tag, value }]; nota precisa ser da pessoa
function cleanSources(u, list) {
  if (!Array.isArray(list)) throw bad('sources must be an array of { kind, value }');
  if (list.length > MAX_SOURCES) throw bad(`At most ${MAX_SOURCES} sources`);
  const seen = new Set(), out = [];
  for (const s of list) {
    const kind = s && s.kind, value = s && typeof s.value === 'string' ? s.value.trim() : '';
    if (!P.KINDS.includes(kind)) throw bad(`source kind must be one of: ${P.KINDS.join(', ')}`);
    if (!value) throw bad('source value is required');
    if (kind === 'note' && !db.prepare('SELECT 1 FROM notes WHERE id=? AND user_id=? AND hidden=0').get(value, u.id)) throw bad(`note ${value} not found`);
    const k = kind + '\0' + value; if (!seen.has(k)) { seen.add(k); out.push({ kind, value }); }
  }
  return out;
}
function setSources(u, id, sources) {
  db.prepare('DELETE FROM persona_sources WHERE persona_id=?').run(id);
  for (const s of sources) db.prepare('INSERT INTO persona_sources (persona_id,user_id,kind,value) VALUES (?,?,?,?)').run(id, u.id, s.kind, s.value);
}
const SPEC = { name: 'string', icon: 'string', prompt: 'string', sources: 'array', template: 'string' };
const EX_SOURCES = [{ kind: 'folder', value: 'Saúde/Treino' }, { kind: 'tag', value: 'dieta' }, { kind: 'note', value: 'ID_DA_NOTA' }];

route('GET', '/api/personas', { tag: 'Personas', summary: 'Personas do assistente, com as fontes (notas, pastas, tags) e o tamanho da base de conhecimento: knowledge.mode é inline (as notas vão inteiras para a IA) ou search (passaram do espaço e a IA busca nelas). A Forja (assistente do app) é a padrão e não aparece aqui.' }, ({ u }) =>
  db.prepare('SELECT * FROM personas WHERE user_id=? ORDER BY created_at').all(u.id).map(r => P.serialize(u, r, false)));
route('GET', '/api/personas/templates', { tag: 'Personas', summary: 'Modelos prontos (professor, personal trainer, engenheiro de IA) com o prompt e as notas sugeridas (as que têm no título, na pasta ou nas tags palavras do tema).' }, ({ u }) =>
  P.TEMPLATES.map(t => ({ key: t.key, name: t.name, icon: t.icon, description: t.description, prompt: t.prompt, suggested_sources: P.suggested(u, t) })));
route('POST', '/api/personas/preview', { tag: 'Personas', summary: 'Quais notas entrariam com estas fontes, quantos tokens ocupam e se cabem inteiras (mode inline) ou vão por busca (mode search). Notas com a tag privada nunca entram (private_skipped conta quantas ficaram de fora). Não grava nada.', body: { sources: EX_SOURCES } }, ({ u, body }) => {
  const kb = P.resolve(u, cleanSources(u, body.sources || []));
  return { notes: kb.notes.map(n => ({ id: n.id, title: n.title, folder: n.folder })), tokens: kb.tokens, budget: kb.budget, mode: kb.mode, private_skipped: kb.private_skipped };
});
route('GET', '/api/personas/:id', { tag: 'Personas', summary: 'Uma persona completa: prompt, fontes e a lista das notas que entram.' }, ({ u, params }) => P.serialize(u, P.own(u, params.id), true));
route('POST', '/api/personas', { tag: 'Personas', status: 201, summary: 'Cria uma persona. name e prompt (o prompt do sistema dela); icon é um emoji. sources liga notas como base de conhecimento: kind note (value = id da nota), folder (a pasta e as subpastas) ou tag. Com template (professor, personal ou engenheiro), o que faltar vem do modelo, e sem sources entram as notas sugeridas.', body: { name: 'Personal trainer', icon: '🏋️', prompt: 'Você é meu personal trainer…', sources: EX_SOURCES, template: null } }, ({ u, body }) => {
  needModule(u);
  const b = pick(body, SPEC), t = b.template ? P.template(b.template) : null;
  if (b.template && !t) throw bad(`template must be one of: ${P.TEMPLATES.map(x => x.key).join(', ')}`);
  const name = (b.name || t?.name || '').slice(0, 60), prompt = b.prompt ?? t?.prompt ?? '';
  if (!name) throw bad('Field "name" is required');
  const sources = cleanSources(u, b.sources ?? (t ? P.suggested(u, t) : []));
  const id = uid(), now = Date.now();
  db.prepare('INSERT INTO personas (id,user_id,name,icon,prompt,template,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)').run(id, u.id, name, (b.icon ?? t?.icon ?? '').slice(0, 16), prompt.slice(0, 20000), t?.key || null, now, now);
  setSources(u, id, sources);
  return P.serialize(u, P.own(u, id), true);
});
route('PATCH', '/api/personas/:id', { tag: 'Personas', summary: 'Edita nome, ícone, prompt ou fontes (sources substitui a lista inteira). Vale a partir da próxima mensagem, inclusive nas conversas já abertas.', body: { prompt: 'Você é meu personal trainer…', sources: EX_SOURCES } }, ({ u, params, body }) => {
  const r = P.own(u, params.id), b = pick(body, SPEC);
  if (b.name !== undefined && !b.name) throw bad('name cannot be empty');
  const sources = b.sources !== undefined ? cleanSources(u, b.sources) : null;
  db.prepare('UPDATE personas SET name=?, icon=?, prompt=?, updated_at=? WHERE id=?').run((b.name ?? r.name).slice(0, 60), (b.icon ?? r.icon).slice(0, 16), (b.prompt ?? r.prompt).slice(0, 20000), Date.now(), r.id);
  if (sources) setSources(u, r.id, sources);
  return P.serialize(u, P.own(u, r.id), true);
});
route('DELETE', '/api/personas/:id', { tag: 'Personas', summary: 'Apaga a persona (as notas não mudam). As conversas com ela continuam no histórico, só para leitura.' }, ({ u, params }) => {
  const r = P.own(u, params.id);
  db.prepare('DELETE FROM personas WHERE id=?').run(r.id);
  return { deleted: r.id };
});
