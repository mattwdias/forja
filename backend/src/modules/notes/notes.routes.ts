// Tela Notas: notas em Markdown, ligações, mapa, cofre e importação.
import { moduleRoutes } from '../../http/router.ts';
import { anything, bool, limitOf, list, read, required, text } from '../../http/validate.ts';
import * as imports from './note-import.service.ts';
import * as links from './note-links.service.ts';
import * as notes from './notes.service.ts';
import * as vault from './vault.service.ts';

const route = moduleRoutes('notes');
const LINK_TYPES = links.LINK_TYPES.join(', ');
const FIELDS = { title: text, body: text, folder: text, tags: anything, pinned: bool, links: list, hidden: bool };

/* ---------- listas e mapa ---------- */
route('GET', '/api/notes', {
  tag: 'Notes',
  summary: 'Lista notas (fixadas primeiro, depois as editadas por último). Filtre por busca, pasta, tag ou item ligado. As notas do cofre só aparecem com vault=true e o cofre aberto.',
  query: {
    vault: 'true = só as notas do cofre (precisa do cofre aberto)', q: 'texto (título e conteúdo, sem acento)', folder: 'pasta', tag: 'tag',
    linked_type: LINK_TYPES, linked_id: 'id do item ligado', limit: 'padrão 200',
  },
}, ({ user, query }) => notes.notes(user, {
  vault: query.vault === 'true', text: query.q, folder: query.folder, tag: query.tag, linkedType: query.linked_type, linkedId: query.linked_id, limit: limitOf(query.limit, 200, 1000),
}));

route('GET', '/api/notes/folders', { tag: 'Notes', summary: 'Pastas e tags com a contagem de notas.' }, ({ user }) => notes.folders(user));

route('GET', '/api/notes/link-targets', {
  tag: 'Notes', summary: 'Itens que podem ser ligados a uma nota (metas, ações, hábitos, blocos de rotina, quests, vícios, notas, vision board).', query: { q: 'filtro por nome (opcional)' },
}, ({ user, query }) => links.linkTargets(user, query.q));

route('GET', '/api/notes/graph', {
  tag: 'Notes', summary: 'Mapa de relações: nós (notas e itens ligados) e arestas (ligações e links [[Título]]). Use para desenhar o grafo. Notas do cofre nunca entram, nem com ele aberto.',
}, ({ user }) => links.graph(user));

/* ---------- criar, editar e apagar ---------- */
route('POST', '/api/notes', {
  status: 201, tag: 'Notes',
  summary: 'Cria uma nota em Markdown. Use [[Título]] no texto para ligar a outra nota e "links" para ligar a metas, hábitos, rotina etc. hidden: true cria já no cofre (precisa do cofre aberto).',
  body: {
    title: 'Ideias de treino', body: '## Ideias\n- Correr na praia\n\nVer também [[Metas]]', folder: 'Saúde', tags: ['treino', 'ideias'], pinned: false, links: [{ type: 'goal', id: 'ID_DA_META' }],
  },
}, ({ user, body }) => notes.create(user, read(body, { ...FIELDS, title: required(text) })));

route('PATCH', '/api/notes/:id', {
  tag: 'Notes',
  summary: 'Edita título, conteúdo, pasta, tags, fixada, ligações (links substitui a lista inteira) ou cofre (hidden: true guarda no cofre e não precisa dele aberto; tirar precisa).',
  body: { body: 'Texto novo em **Markdown**', tags: ['treino'], pinned: true, hidden: false },
}, ({ user, params, body }) => notes.edit(user, params.id, {
  ...read(body, FIELDS),
  body: body.body === undefined ? undefined : String(body.body), folder: body.folder === undefined ? undefined : String(body.folder).trim(), // '' é valor: apaga
}));

route('PUT', '/api/notes/:id/links', {
  tag: 'Notes', summary: `Substitui as ligações da nota. type: ${LINK_TYPES}.`, body: { links: [{ type: 'goal', id: 'ID_DA_META' }, { type: 'routine_block', id: 'ID_DO_BLOCO' }] },
}, ({ user, params, body }) => notes.relink(user, params.id, body.links));

route('DELETE', '/api/notes/:id', { tag: 'Notes', summary: 'Apaga a nota.' }, ({ user, params }) => notes.destroy(user, params.id));

/* ---------- cofre ---------- */
route('GET', '/api/notes/vault', {
  tag: 'Notes', summary: 'Estado do cofre nesta sessão: aberto ou trancado e até quando. A contagem de notas só vem com ele aberto.',
}, ({ user }) => vault.vaultState(user));

route('POST', '/api/notes/vault/unlock', {
  tag: 'Notes', summary: 'Abre o cofre com a senha do login. Vale só para esta sessão e tranca depois de 10 minutos sem uso. Token de API não abre o cofre.', body: { password: 'a senha do login' },
}, ({ user, body }) => {
  vault.checkUnlockAttempt(user);
  return vault.unlock(user, read(body, { password: required(text) }).password);
});

route('POST', '/api/notes/vault/lock', { tag: 'Notes', summary: 'Tranca o cofre nesta sessão.' }, ({ user }) => vault.lock(user));

/* ---------- importar .md ---------- */
route('POST', '/api/notes/import', {
  tag: 'Notes', summary: 'Importa arquivos .md: cada item tem "path" (vira pasta e título) e "content". Reimportar atualiza as notas em vez de duplicar.',
  body: { files: [{ path: 'Trabalho/Carreira.md', content: '---\napple-note-id: abc\n---\n# Carreira\n…' }], source: 'meu-vault' },
}, ({ user, body }) => {
  const { files, source } = read(body, { files: required(list), source: text });
  return imports.importUpload(user, files, source);
});

route('GET', '/api/notes/bundles', {
  tag: 'Notes', summary: 'Pacotes de notas que vieram junto com o servidor (pasta backend/import) e se já foram importados.',
}, ({ user }) => imports.bundles(user));

route('POST', '/api/notes/bundles/:name/import', {
  tag: 'Notes', summary: 'Importa um pacote da pasta backend/import (ex.: vida-pessoal). Pastas viram pastas; reimportar atualiza.',
}, ({ user, params }) => imports.importBundle(user, params.name));

/* por último, para não engolir /folders, /graph, /vault… */
route('GET', '/api/notes/:id', {
  tag: 'Notes', summary: 'Uma nota completa: conteúdo, itens ligados, links [[Título]] resolvidos e quem menciona esta nota (backlinks).',
}, ({ user, params }) => notes.note(user, params.id));
