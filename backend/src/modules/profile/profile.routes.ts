// Tela Perfil: nome, foto, fundo, configurações, progresso, medalhas, regras e módulos ligados.
import { BADGES, badgesOf } from '../../game/badges.ts';
import { extensionsOf } from '../../game/extensions.ts';
import { LIFE_AREAS, ROUTINE_CATEGORIES, RULES, TIERS } from '../../game/catalog.ts';
import { statsOf } from '../../game/stats.ts';
import { progressOf } from '../../game/xp.ts';
import { moduleRoutes } from '../../http/router.ts';
import { anything, bool, limitOf, list, number, oneOf, read, required, text } from '../../http/validate.ts';
import { CATALOG_LISTS } from '../core/core.service.ts';
import * as profile from './profile.service.ts';

const route = moduleRoutes('profile');

/* ---------- perfil ---------- */
route('GET', '/api/profile', { tag: 'Profile', summary: 'Nome, email e todas as configurações (fuso, cor, fundo, sons, egos).' }, ({ user }) => profile.profile(user));

route('PATCH', '/api/profile', {
  tag: 'Profile', summary: 'Altera nome e configurações. Mande só os campos que mudam. city é a cidade da pessoa (usada em Gerar quest, para eventos). gamification mostra XP, nível, medalhas, combo e escudos no app; desligada (o padrão), os ganhos contam por trás e nada é descontado. language é a língua do app (pt ou en), que vale em todo aparelho.',
  body: {
    name: 'Matheus', timezone: 'America/Sao_Paulo', city: 'São Paulo', accent_color: '#38bdf8', background_preset: 'aurora', background_dim: 0.6,
    sounds_enabled: true, paper_diary: false, notifications: true, gamification: true, language: 'pt',
  },
}, ({ user, body }) => profile.edit(user, read(body, {
  name: text, timezone: text, city: text, accent_color: text, background_preset: text, background_dim: number, sounds_enabled: bool, paper_diary: bool, notifications: bool, gamification: bool, language: oneOf(['pt', 'en']),
  good_ego_name: text, bad_ego_name: text, good_ego_profile: text, bad_ego_profile: text,
})));

const IMAGE_EXAMPLE = { data_url: 'data:image/jpeg;base64,/9j/4AAQ...' };
route('PUT', '/api/profile/avatar', {
  tag: 'Profile', summary: 'Envia a foto de perfil (imagem em base64).', body: IMAGE_EXAMPLE,
}, ({ user, body }) => profile.setImage(user, 'avatar', body.data_url));
route('DELETE', '/api/profile/avatar', { tag: 'Profile', summary: 'Remove a foto de perfil.' }, ({ user }) => profile.removeImage(user, 'avatar'));

route('PUT', '/api/profile/background', {
  tag: 'Profile', summary: 'Envia a foto de fundo do app (imagem em base64).', body: IMAGE_EXAMPLE,
}, ({ user, body }) => profile.setImage(user, 'background', body.data_url));
route('DELETE', '/api/profile/background', { tag: 'Profile', summary: 'Remove a foto de fundo do app.' }, ({ user }) => profile.removeImage(user, 'background'));

route('POST', '/api/profile/tips-seen', {
  tag: 'Profile', summary: 'Marca que o tour de dicas de uma tela já foi visto.', body: { screen: 'checklist' },
}, ({ user, body }) => profile.markTipSeen(user, read(body, { screen: required(text) }).screen));

/* ---------- progresso, medalhas e listas fixas ---------- */
route('GET', '/api/progress', { tag: 'Progress', summary: 'Nível, XP, faixa, prestígio, sequência e escudos.' }, ({ user }) => progressOf(user));

route('POST', '/api/progress/prestige', {
  tag: 'Progress', summary: 'Faz prestígio (só no nível 30): volta ao nível 1 com uma estrela. Irreversível.',
}, ({ user }) => profile.doPrestige(user));

route('GET', '/api/xp/events', {
  tag: 'Progress', summary: 'Histórico de XP, do mais novo para o mais velho.', query: { day: 'YYYY-MM-DD (opcional)', limit: 'padrão 50, máx. 1000' },
}, ({ user, query }) => profile.xpEvents(user, query.day, limitOf(query.limit, 50, 1000)));

route('GET', '/api/badges', { tag: 'Progress', summary: 'Todas as medalhas, com as conquistadas marcadas.' }, ({ user }) => badgesOf(user));

route('GET', '/api/stats', { tag: 'Progress', summary: 'Estatísticas gerais usadas pelas medalhas.' }, ({ user }) => statsOf(user));

route('GET', '/api/rules', {
  auth: false, tag: 'Meta', summary: 'Quanto XP cada ação dá ou tira, teto diário, escudos e prestígio.',
}, () => ({ rules: RULES, life_areas: LIFE_AREAS, tiers: TIERS, xp_to_next_level: 'XP do nível L para o L+1 = 50 + (L-1) × 25' }));

route('GET', '/api/catalog', {
  auth: false, tag: 'Meta', summary: 'Listas fixas: desafios, ações do Fluir, categorias de finanças, quests e rotina, áreas da vida, medalhas.',
}, () => ({ ...CATALOG_LISTS, routine_categories: ROUTINE_CATEGORIES, badges: BADGES }));

/* ---------- módulos ---------- */
route('GET', '/api/modules', {
  tag: 'Modules',
  summary: 'Módulos do app: núcleo (core, sempre ligado) e extensões que podem ser desligadas. Desligar só esconde do app e pausa as regras do módulo; os dados ficam guardados e as rotas da API continuam respondendo.',
}, ({ user }) => profile.modulesView(user));

route('PATCH', '/api/modules', {
  tag: 'Modules',
  summary: 'Liga e desliga extensões. Mande "modules" com {id: true|false} ou "preset" (essential, balanced, complete). Módulos do núcleo são ignorados.',
  body: { modules: { challenges: false, finance: true } },
}, ({ user, body }) => profile.editModules(user, read(body, { modules: anything, preset: text })));

route('PUT', '/api/modules/:id', {
  tag: 'Modules', summary: 'Liga ou desliga um módulo só.', body: { enabled: false },
}, ({ user, params, body }) => profile.switchModule(user, params.id, read(body, { enabled: required(bool) }).enabled));

/* ---------- extensões ---------- */
route('GET', '/api/extensions', {
  tag: 'Modules', summary: 'Extensões: os outros apps do ecossistema (cada um com endereço próprio e o mesmo login), e quais a pessoa adicionou ao menu do Sigo.',
}, ({ user }) => extensionsOf(user));

route('PUT', '/api/extensions/:id', {
  tag: 'Modules', summary: 'Adiciona um app ao menu do Sigo ou tira. Tirar não apaga nada: o app e os dados dele continuam no endereço próprio.', body: { added: true },
}, ({ user, params, body }) => profile.switchExtension(user, params.id, read(body, { added: required(bool) }).added));

/* ---------- primeiro acesso ---------- */
route('POST', '/api/onboarding', {
  tag: 'Data', summary: 'Configuração inicial: quem a pessoa é (identity), a primeira meta (goal), conjunto de módulos (preset), vícios a rastrear e hábitos para começar. Todos opcionais.',
  body: {
    identity: { who_i_am: 'Alguém presente e que cumpre o que promete', i_sustain: [{ title: 'Para minha família', items: ['Família', 'Saúde'] }] }, goal: { title: 'Dormir melhor', area: 'health', why: 'Ter energia para quem eu amo' },
    preset: 'balanced', vices: ['Scroll infinito'], habits: [{ label: 'Meditar 10 min', frequency: 'daily' }],
  },
}, ({ user, body }) => profile.onboard(user, read(body, { identity: anything, goal: anything, preset: text, vices: list, habits: list })));
