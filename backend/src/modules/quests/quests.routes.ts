// Tela Quests: desafios fora da zona de conforto.
import { DIFFICULTIES, QUEST_CATEGORY_IDS } from '../../game/catalog.ts';
import { moduleRoutes } from '../../http/router.ts';
import { day, list, oneOf, read, required, text } from '../../http/validate.ts';
import { generateQuest } from './quest-generator.ts';
import * as quests from './quests.service.ts';

const route = moduleRoutes('quests');
const CATEGORIES = QUEST_CATEGORY_IDS.join(', ');
const FIELDS = {
  title: text, detail: text, difficulty: oneOf(DIFFICULTIES), category: oneOf(QUEST_CATEGORY_IDS), repeat: oneOf(['once', 'weekly', 'monthly', 'yearly']), steps: list, due_day: day,
};

route('GET', '/api/quests', {
  tag: 'Quests', summary: 'Lista quests. status: active (padrão), completed, abandoned ou all.', query: { status: 'active|completed|abandoned|all' },
}, ({ user, query }) => quests.quests(user, query.status || 'active'));

route('POST', '/api/quests', {
  status: 201, tag: 'Quests',
  summary: `Cria uma quest (desafio fora da zona de conforto). XP por dificuldade: easy 10, normal 20, hard 40, legendary 100. category (opcional): ${CATEGORIES}.`,
  body: { title: 'Puxar assunto com um estranho', detail: 'Na academia', difficulty: 'normal', category: 'social', repeat: 'once', steps: ['Escolher o lugar', 'Ir sozinho'], due_day: '2026-12-31' },
}, ({ user, body }) => quests.create(user, read(body, { ...FIELDS, title: required(text) })));

route('POST', '/api/quests/generate', {
  async: true, tag: 'Quests',
  summary: `Sugere uma quest nova, como rascunho (não salva). Com a IA ligada, ela escreve a partir da identidade, das metas, da cidade do Perfil e das últimas quests; sem IA, ou se ela falhar, sorteia uma das quests prontas (aí vem "ai_error"). A dificuldade sobe quando você vem concluindo e desce quando abandona; mande "difficulty" para escolher. category: ${CATEGORIES} (sem ela, sorteia uma diferente das últimas quests e de avoid_categories). exclude: títulos já sugeridos, para não repetir. Para aceitar, mande o rascunho para POST /api/quests. "source" diz de onde veio: ai ou local.`,
  body: { category: 'social', exclude: ['Puxar conversa com um desconhecido'], avoid_categories: ['coragem'] },
}, ({ user, body }) => generateQuest(user, read(body, { category: FIELDS.category, difficulty: FIELDS.difficulty, exclude: list, avoid_categories: list })));

route('GET', '/api/quests/:id', { tag: 'Quests', summary: 'Uma quest.' }, ({ user, params }) => quests.quest(user, params.id));

route('PATCH', '/api/quests/:id', {
  tag: 'Quests', summary: 'Edita título, detalhe, dificuldade, categoria, repetição, passos ou prazo.', body: { title: 'Novo título', steps: [{ title: 'Passo 1', done: true }] },
}, ({ user, params, body }) => quests.edit(user, params.id, read(body, FIELDS)));

route('POST', '/api/quests/:id/steps/:index/toggle', {
  tag: 'Quests', summary: 'Marca ou desmarca um passo da quest (índice começa em 0).',
}, ({ user, params }) => quests.toggleStep(user, params.id, Number(params.index)));

route('POST', '/api/quests/:id/complete', {
  tag: 'Quests', summary: 'Conclui a quest e ganha o XP da dificuldade. Quests que repetem criam a próxima rodada.',
}, ({ xp, params }) => quests.complete(xp, params.id));

route('POST', '/api/quests/:id/abandon', { tag: 'Quests', summary: 'Abandona a quest (−10 XP).' }, ({ xp, params }) => quests.abandon(xp, params.id));

route('DELETE', '/api/quests/:id', { tag: 'Quests', summary: 'Apaga a quest. Se estiver ativa, conta como abandono (−10 XP).' }, ({ xp, params }) => quests.destroy(xp, params.id));
