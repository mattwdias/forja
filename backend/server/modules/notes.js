// Módulo notes. Notas livres em Markdown: pastas, tags, fixadas, links [[Título]] entre notas,
// ligações (metadados) com metas, ações, hábitos, rotina, quests, vícios e vision board,
// mapa de relações e importação de arquivos .md (inclui o pacote vida-pessoal).
// Cofre: nota com hidden=1 some do mapa, da lista, da busca, das ligações e da IA. Só aparece com o cofre aberto,
// que abre com a senha do login, vale só para a sessão que abriu e tranca sozinho depois de 10 minutos sem uso.
const fs = require('fs');
const path = require('path');
const route = require('../app').moduleRoute('notes');
const { db } = require('../db');
const { uid, pick, bad, notFound, J, HttpError } = require('../util');
const { checkPassword } = require('../passwords');
const { limit } = require('../ratelimit');
const E = require('../engine');

const TYPES = {
  goal: { table: 'goals', label: r => r.title, screen: 'goals' },
  goal_action: { table: 'goal_actions', label: r => r.title, screen: 'goals' },
  habit: { table: 'habits', label: r => r.label, screen: 'checklist' },
  routine_block: { table: 'routine_blocks', label: r => `${r.name} · ${(J(r.weekdays) || []).map(d => ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'][d]).join(', ')} ${r.start}`, screen: 'routine' },
  quest: { table: 'quests', label: r => r.title, screen: 'quests' },
  vice: { table: 'vices', label: r => r.name, screen: 'vices' },
  note: { table: 'notes', label: r => r.title, screen: 'notes' },
  vision_item: { table: 'vision_items', label: r => r.title || r.text.slice(0, 60), screen: 'vision-board' },
};
const TYPE_ENUM = Object.keys(TYPES).join(', ');
const VAULT_MS = 10 * 60e3;
const vaultOpen = u => !!(u.token && u.token.kind === 'session' && u.token.vault_until && u.token.vault_until > Date.now());
const vaultTouch = u => { const until = Date.now() + VAULT_MS; db.prepare('UPDATE api_tokens SET vault_until=? WHERE id=?').run(until, u.token.id); u.token.vault_until = until; }; // cada uso renova os 10 minutos
const vaultLocked = () => new HttpError(403, 'vault_locked', 'Esta nota está no cofre. Abra o cofre com a senha do login (POST /api/notes/vault/unlock).');
const vaultNeed = u => { if (!vaultOpen(u)) throw vaultLocked(); vaultTouch(u); };
const own = (id, u) => { const r = db.prepare('SELECT * FROM notes WHERE id=? AND user_id=?').get(id, u.id); if (!r) throw notFound('Note'); if (r.hidden) vaultNeed(u); return r; };
const wikiTitles = body => [...String(body).matchAll(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g)].map(m => m[1].trim());
const excerpt = body => String(body).replace(/^---[\s\S]*?---/, '').replace(/[#>*_`\[\]|-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);
function target(u, type, id) {
  const T = TYPES[type]; if (!T) return null;
  const r = db.prepare(`SELECT * FROM ${T.table} WHERE id=? AND user_id=?`).get(id, u.id);
  if (r && type === 'note' && r.hidden && !vaultOpen(u)) return null; // nota do cofre não aparece como ligação com ele trancado
  return r ? { type, id, label: T.label(r), screen: T.screen } : null;
}
function noteSummary(r) {
  return { id: r.id, title: r.title, folder: r.folder, tags: J(r.tags) || [], pinned: !!r.pinned, hidden: !!r.hidden, excerpt: excerpt(r.body), words: (r.body.match(/\S+/g) || []).length, links: db.prepare('SELECT COUNT(*) n FROM note_links WHERE note_id=?').get(r.id).n, source: r.source, created_at: new Date(r.created_at).toISOString(), updated_at: new Date(r.updated_at).toISOString() };
}
function noteFull(u, r) {
  const vis = vaultOpen(u) ? '' : 'AND hidden=0'; // com o cofre trancado, as notas dele não aparecem nem como link nem como "mencionada em"
  const titles = new Map(db.prepare(`SELECT id, title FROM notes WHERE user_id=? ${vis}`).all(u.id).map(n => [n.title.toLowerCase(), n]));
  const links = db.prepare('SELECT target_type, target_id FROM note_links WHERE note_id=?').all(r.id).map(l => target(u, l.target_type, l.target_id)).filter(Boolean);
  const wiki = [...new Set(wikiTitles(r.body))].map(t => { const n = titles.get(t.toLowerCase()); return { title: t, note_id: n ? n.id : null }; });
  const backlinks = [];
  db.prepare(`SELECT n.id, n.title FROM note_links l JOIN notes n ON n.id=l.note_id WHERE l.user_id=? AND l.target_type='note' AND l.target_id=? ${vis.replace('hidden', 'n.hidden')}`).all(u.id, r.id).forEach(n => backlinks.push({ ...n, via: 'link' }));
  db.prepare(`SELECT id, title, body FROM notes WHERE user_id=? AND id!=? ${vis}`).all(u.id, r.id).forEach(n => { if (wikiTitles(n.body).some(t => t.toLowerCase() === r.title.toLowerCase()) && !backlinks.some(b => b.id === n.id)) backlinks.push({ id: n.id, title: n.title, via: 'wiki' }); });
  return { ...noteSummary(r), body: r.body, linked_items: links, wiki_links: wiki, backlinks };
}
function setLinks(u, noteId, links) {
  if (!Array.isArray(links)) throw bad('links must be an array of { type, id }');
  db.prepare('DELETE FROM note_links WHERE note_id=?').run(noteId);
  for (const l of links) {
    if (!TYPES[l.type]) throw bad(`link type must be one of: ${TYPE_ENUM}`);
    if (l.type === 'note' && l.id === noteId) continue;
    if (!target(u, l.type, l.id)) throw bad(`${l.type} ${l.id} not found`);
    db.prepare('INSERT OR IGNORE INTO note_links (user_id,note_id,target_type,target_id) VALUES (?,?,?,?)').run(u.id, noteId, l.type, String(l.id));
  }
}
const normTags = t => [...new Set((Array.isArray(t) ? t : String(t || '').split(',')).map(x => String(x).trim().replace(/^#/, '')).filter(Boolean))];

route('GET', '/api/notes', { tag: 'Notes', summary: 'Lista notas (fixadas primeiro, depois as editadas por último). Filtre por busca, pasta, tag ou item ligado. As notas do cofre só aparecem com vault=true e o cofre aberto.', query: { vault: 'true = só as notas do cofre (precisa do cofre aberto)', q: 'texto (título e conteúdo, sem acento)', folder: 'pasta', tag: 'tag', linked_type: TYPE_ENUM, linked_id: 'id do item ligado', limit: 'padrão 200' } }, ({ u, query }) => {
  const vault = query.vault === 'true'; if (vault) vaultNeed(u);
  let rows = db.prepare('SELECT * FROM notes WHERE user_id=? AND hidden=? ORDER BY pinned DESC, updated_at DESC').all(u.id, vault ? 1 : 0);
  const norm = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  if (query.q) { const q = norm(query.q); rows = rows.filter(r => norm(r.title + ' ' + r.body).includes(q)); }
  if (query.folder !== undefined && query.folder !== '') rows = rows.filter(r => r.folder === query.folder);
  if (query.tag) rows = rows.filter(r => (J(r.tags) || []).includes(query.tag));
  if (query.linked_type && query.linked_id) { const ids = new Set(db.prepare('SELECT note_id FROM note_links WHERE user_id=? AND target_type=? AND target_id=?').all(u.id, query.linked_type, query.linked_id).map(x => x.note_id)); rows = rows.filter(r => ids.has(r.id)); }
  return rows.slice(0, Math.min(1000, +query.limit || 200)).map(noteSummary);
});
route('GET', '/api/notes/folders', { tag: 'Notes', summary: 'Pastas e tags com a contagem de notas.' }, ({ u }) => {
  const rows = db.prepare('SELECT folder, tags FROM notes WHERE user_id=? AND hidden=0').all(u.id), f = {}, t = {};
  rows.forEach(r => { f[r.folder] = (f[r.folder] || 0) + 1; (J(r.tags) || []).forEach(x => t[x] = (t[x] || 0) + 1); });
  return { total: rows.length, folders: Object.entries(f).sort().map(([name, count]) => ({ name, count })), tags: Object.entries(t).sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count })) };
});
route('GET', '/api/notes/link-targets', { tag: 'Notes', summary: 'Itens que podem ser ligados a uma nota (metas, ações, hábitos, blocos de rotina, quests, vícios, notas, vision board).', query: { q: 'filtro por nome (opcional)' } }, ({ u, query }) => {
  const out = [], q = (query.q || '').toLowerCase();
  for (const [type, T] of Object.entries(TYPES)) {
    const extra = type === 'note' ? ' AND hidden=0' : type === 'habit' ? ' AND archived=0' : type === 'goal' ? " AND status!='dropped'" : type === 'quest' ? " AND status='active'" : '';
    db.prepare(`SELECT * FROM ${T.table} WHERE user_id=?${extra}`).all(u.id).forEach(r => { const label = T.label(r); if (!q || label.toLowerCase().includes(q)) out.push({ type, id: r.id, label }); });
  }
  return out;
});
route('GET', '/api/notes/graph', { tag: 'Notes', summary: 'Mapa de relações: nós (notas e itens ligados) e arestas (ligações e links [[Título]]). Use para desenhar o grafo. Notas do cofre nunca entram, nem com ele aberto.' }, ({ u }) => {
  const notes = db.prepare('SELECT id, title, folder, body FROM notes WHERE user_id=? AND hidden=0').all(u.id), byTitle = new Map(notes.map(n => [n.title.toLowerCase(), n.id]));
  const nodes = new Map(), edges = [];
  notes.forEach(n => nodes.set('note:' + n.id, { id: 'note:' + n.id, type: 'note', ref_id: n.id, label: n.title, folder: n.folder }));
  db.prepare('SELECT * FROM note_links WHERE user_id=?').all(u.id).forEach(l => {
    const key = l.target_type + ':' + l.target_id;
    if (!nodes.has('note:' + l.note_id) || (l.target_type === 'note' && !nodes.has(key))) return; // ponta no cofre: a ligação some junto
    if (!nodes.has(key)) { const t = target(u, l.target_type, l.target_id); if (!t) return; nodes.set(key, { id: key, type: l.target_type, ref_id: l.target_id, label: t.label, screen: t.screen }); }
    edges.push({ from: 'note:' + l.note_id, to: key, kind: 'link' });
  });
  notes.forEach(n => wikiTitles(n.body).forEach(t => { const id = byTitle.get(t.toLowerCase()); if (id && id !== n.id && !edges.some(e => e.from === 'note:' + n.id && e.to === 'note:' + id)) edges.push({ from: 'note:' + n.id, to: 'note:' + id, kind: 'wiki' }); }));
  return { nodes: [...nodes.values()], edges };
});
route('POST', '/api/notes', { status: 201, tag: 'Notes', summary: 'Cria uma nota em Markdown. Use [[Título]] no texto para ligar a outra nota e "links" para ligar a metas, hábitos, rotina etc. hidden: true cria já no cofre (precisa do cofre aberto).', body: { title: 'Ideias de treino', body: '## Ideias\n- Correr na praia\n\nVer também [[Metas]]', folder: 'Saúde', tags: ['treino', 'ideias'], pinned: false, links: [{ type: 'goal', id: 'ID_DA_META' }] } }, ({ u, body }) => {
  const b = pick(body, { title: 'string!', body: 'string', folder: 'string', tags: 'any', pinned: 'bool', links: 'array', hidden: 'bool' }), id = uid(), now = Date.now();
  if (b.hidden) vaultNeed(u);
  db.prepare('INSERT INTO notes (id,user_id,title,body,folder,tags,pinned,hidden,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)').run(id, u.id, b.title, b.body || '', b.folder || '', JSON.stringify(normTags(b.tags)), b.pinned ? 1 : 0, b.hidden ? 1 : 0, now, now);
  if (b.links) setLinks(u, id, b.links);
  return noteFull(u, own(id, u));
});
route('PATCH', '/api/notes/:id', { tag: 'Notes', summary: 'Edita título, conteúdo, pasta, tags, fixada, ligações (links substitui a lista inteira) ou cofre (hidden: true guarda no cofre e não precisa dele aberto; tirar precisa).', body: { body: 'Texto novo em **Markdown**', tags: ['treino'], pinned: true, hidden: false } }, ({ u, params, body }) => {
  const r = own(params.id, u), b = pick(body, { title: 'string', body: 'any', folder: 'any', tags: 'any', pinned: 'bool', links: 'array', hidden: 'bool' });
  db.prepare('UPDATE notes SET title=?, body=?, folder=?, tags=?, pinned=?, hidden=?, updated_at=? WHERE id=?').run(b.title || r.title, body.body !== undefined ? String(body.body) : r.body, body.folder !== undefined ? String(body.folder).trim() : r.folder, b.tags !== undefined ? JSON.stringify(normTags(b.tags)) : r.tags, b.pinned === undefined ? r.pinned : b.pinned ? 1 : 0, b.hidden === undefined ? r.hidden : b.hidden ? 1 : 0, Date.now(), r.id);
  if (b.links) setLinks(u, r.id, b.links);
  const after = db.prepare('SELECT * FROM notes WHERE id=?').get(r.id);
  return after.hidden && !vaultOpen(u) ? { id: after.id, title: after.title, hidden: true } : noteFull(u, own(r.id, u)); // acabou de ir para o cofre trancado: não devolve o conteúdo
});
route('PUT', '/api/notes/:id/links', { tag: 'Notes', summary: `Substitui as ligações da nota. type: ${TYPE_ENUM}.`, body: { links: [{ type: 'goal', id: 'ID_DA_META' }, { type: 'routine_block', id: 'ID_DO_BLOCO' }] } }, ({ u, params, body }) => { own(params.id, u); setLinks(u, params.id, body.links); return noteFull(u, own(params.id, u)); });
route('DELETE', '/api/notes/:id', { tag: 'Notes', summary: 'Apaga a nota.' }, ({ u, params }) => { own(params.id, u); db.prepare('DELETE FROM note_links WHERE user_id=? AND target_type=? AND target_id=?').run(u.id, 'note', params.id); db.prepare('DELETE FROM notes WHERE id=?').run(params.id); return { deleted: params.id }; });

/* ---------- cofre ---------- */
route('GET', '/api/notes/vault', { tag: 'Notes', summary: 'Estado do cofre nesta sessão: aberto ou trancado e até quando. A contagem de notas só vem com ele aberto.' }, ({ u }) => {
  const open = vaultOpen(u);
  return { open, until: open ? new Date(u.token.vault_until).toISOString() : null, count: open ? db.prepare('SELECT COUNT(*) n FROM notes WHERE user_id=? AND hidden=1').get(u.id).n : null };
});
route('POST', '/api/notes/vault/unlock', { tag: 'Notes', summary: 'Abre o cofre com a senha do login. Vale só para esta sessão e tranca depois de 10 minutos sem uso. Token de API não abre o cofre.', body: { password: 'a senha do login' } }, ({ u, body }) => {
  if (!u.token || u.token.kind !== 'session') throw new HttpError(403, 'forbidden', 'O cofre só abre numa sessão de login, não com token de API.');
  limit(`vault:${u.id}`, 10, 15 * 60e3);
  const b = pick(body, { password: 'string!' });
  if (!checkPassword(b.password, u.password_hash)) throw new HttpError(403, 'wrong_password', 'Senha errada.'); // 403, não 401: 401 derruba a sessão no app
  vaultTouch(u);
  return { open: true, until: new Date(u.token.vault_until).toISOString(), count: db.prepare('SELECT COUNT(*) n FROM notes WHERE user_id=? AND hidden=1').get(u.id).n };
});
route('POST', '/api/notes/vault/lock', { tag: 'Notes', summary: 'Tranca o cofre nesta sessão.' }, ({ u }) => { db.prepare('UPDATE api_tokens SET vault_until=NULL WHERE id=?').run(u.token.id); u.token.vault_until = null; return { open: false }; });

/* ---------- importação de .md ---------- */
// Lê o cabeçalho (--- apple-note-id ---), usa o nome do arquivo como título e a pasta como pasta.
// Links do Apple Notes (applenotes:note/<id>) viram [[Título]] quando a nota de destino foi importada junto.
function importFiles(u, files, source) {
  const parsed = files.map(f => {
    const rel = String(f.path || f.name || 'Nota.md').replace(/\\/g, '/').replace(/^\/+/, '');
    let content = String(f.content || ''), meta = {};
    const fm = content.match(/^---\n([\s\S]*?)\n---\n?/);
    if (fm) { fm[1].split('\n').forEach(l => { const m = l.match(/^([\w-]+):\s*(.*)$/); if (m) meta[m[1]] = m[2].trim(); }); content = content.slice(fm[0].length); }
    const parts = rel.split('/'), title = (meta.title || parts.pop()).replace(/\.md$/i, '').trim();
    return { title, folder: f.folder ?? parts.join('/'), body: content.replace(/^\n+/, ''), source_id: meta['apple-note-id'] || meta.id || null };
  }).filter(p => p.title);
  const byApple = new Map(parsed.filter(p => p.source_id).map(p => [p.source_id.toLowerCase(), p.title]));
  const existingTitles = new Map(db.prepare('SELECT title, source_id FROM notes WHERE user_id=? AND source_id IS NOT NULL').all(u.id).map(r => [r.source_id.toLowerCase(), r.title]));
  let created = 0, updated = 0; const now = Date.now(), ids = [];
  for (const p of parsed) {
    p.body = p.body.replace(/\[([^\]]+)\]\(applenotes:note\/([\w-]+)[^)]*\)/gi, (m, text, id) => { const t = byApple.get(id.toLowerCase()) || existingTitles.get(id.toLowerCase()); return t ? (t === text ? `[[${t}]]` : `[[${t}|${text}]]`) : text; });
    const ex = p.source_id ? db.prepare('SELECT id FROM notes WHERE user_id=? AND source_id=?').get(u.id, p.source_id) : db.prepare('SELECT id FROM notes WHERE user_id=? AND title=? AND folder=?').get(u.id, p.title, p.folder);
    if (ex) { db.prepare('UPDATE notes SET title=?, body=?, folder=?, source=COALESCE(?, source), updated_at=? WHERE id=?').run(p.title, p.body, p.folder, source, now, ex.id); updated++; ids.push(ex.id); }
    else { const id = uid(); db.prepare('INSERT INTO notes (id,user_id,title,body,folder,tags,pinned,source,source_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(id, u.id, p.title, p.body, p.folder, '[]', 0, source, p.source_id, now, now); created++; ids.push(id); }
  }
  return { created, updated, total: parsed.length, note_ids: ids };
}
route('POST', '/api/notes/import', { tag: 'Notes', summary: 'Importa arquivos .md: cada item tem "path" (vira pasta e título) e "content". Reimportar atualiza as notas em vez de duplicar.', body: { files: [{ path: 'Trabalho/Carreira.md', content: '---\napple-note-id: abc\n---\n# Carreira\n…' }], source: 'meu-vault' } }, ({ u, body }) => {
  const b = pick(body, { files: 'array!', source: 'string' }); if (!b.files.length) throw bad('files is empty');
  return importFiles(u, b.files, b.source || 'upload');
});
const BUNDLES = path.join(__dirname, '..', '..', 'import');
function readBundle(name) {
  const dir = path.join(BUNDLES, name), out = [];
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).forEach(e => { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.md$/i.test(e.name)) out.push({ path: path.relative(dir, p).split(path.sep).join('/'), content: fs.readFileSync(p, 'utf8') }); });
  if (!fs.existsSync(dir)) throw notFound('Bundle'); walk(dir); return out;
}
route('GET', '/api/notes/bundles', { tag: 'Notes', summary: 'Pacotes de notas que vieram junto com o servidor (pasta backend/import) e se já foram importados.' }, ({ u }) => (fs.existsSync(BUNDLES) ? fs.readdirSync(BUNDLES, { withFileTypes: true }).filter(e => e.isDirectory()) : []).map(e => ({ name: e.name, files: readBundle(e.name).length, imported: db.prepare('SELECT COUNT(*) n FROM notes WHERE user_id=? AND source=?').get(u.id, e.name).n })));
route('POST', '/api/notes/bundles/:name/import', { tag: 'Notes', summary: 'Importa um pacote da pasta backend/import (ex.: vida-pessoal). Pastas viram pastas; reimportar atualiza.' }, ({ u, params }) => {
  if (!/^[\w.-]+$/.test(params.name)) throw bad('Invalid bundle name');
  return importFiles(u, readBundle(params.name), params.name);
});

route('GET', '/api/notes/:id', { tag: 'Notes', summary: 'Uma nota completa: conteúdo, itens ligados, links [[Título]] resolvidos e quem menciona esta nota (backlinks).' }, ({ u, params }) => noteFull(u, own(params.id, u)));

module.exports = { TYPES, importFiles, readBundle, vaultNeed };
