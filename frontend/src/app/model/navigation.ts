import type { IconName } from '../ui/icon/icons';

export interface Screen { id: string; name: string; icon: IconName }
export interface ScreenGroup { name: string; screens: Screen[] }

/**
 * A barra lateral é uma escada fixa, do porquê ao dia a dia: quem eu sou (Identidade), o que eu quero (Metas, Vision board), o que eu repito (Rotina, Hábitos). Telas de módulos desligados somem.
 * É a mesma ordem do Tour (layout/tour) e do guia da IA (backend/server/ai/guide.ts): mudou aqui, mude lá.
 */
export const NAV_LADDER: ScreenGroup[] = [
  { name: '', screens: [{ id: 'dashboard', name: 'Início', icon: 'home' }] },
  { name: 'Quem eu sou', screens: [{ id: 'identity', name: 'Identidade', icon: 'compass' }] },
  { name: 'O que eu quero', screens: [{ id: 'goals', name: 'Metas', icon: 'target' }, { id: 'vision-board', name: 'Vision board', icon: 'image' }] },
  { name: 'O que eu repito', screens: [{ id: 'routine', name: 'Rotina', icon: 'clock' }, { id: 'checklist', name: 'Hábitos', icon: 'checksq' }] },
  { name: 'Reflexão', screens: [{ id: 'diary', name: 'Diário', icon: 'book' }, { id: 'notes', name: 'Notas', icon: 'note' }] },
  { name: 'Força', screens: [{ id: 'challenges', name: 'Desafios', icon: 'flag' }, { id: 'workouts', name: 'Treinos', icon: 'dumbbell' }] },
  { name: 'Recursos', screens: [{ id: 'finance', name: 'Finanças', icon: 'wallet' }, { id: 'videos', name: 'Conteúdos', icon: 'film' }] },
];
export const NAV_SCREENS = NAV_LADDER.flatMap(group => group.screens);

/** Telas que são abas de outra: têm rota própria, mas o menu mostra só a que as contém. Vícios e Egos ficam em Hábitos, mas ligam e desligam pelo módulo Autocontrole. */
export const TABS: Record<string, [id: string, label: string][]> = {
  dashboard: [['dashboard', 'Hoje'], ['calendar', 'Histórico']],
  checklist: [['checklist', 'Do dia'], ['vices', 'Vícios'], ['egos', 'Egos']],
  challenges: [['challenges', '30 dias'], ['quests', 'Quests']],
};
const PARENT: Record<string, string> = Object.fromEntries(Object.entries(TABS).flatMap(([menu, tabs]) => tabs.map(([id]) => [id, menu])));
/** A tela do menu que fica acesa. */
export const menuScreen = (id: string) => PARENT[id] ?? id;

const TITLES: Record<string, string> = {
  ...Object.fromEntries(NAV_SCREENS.map(screen => [screen.id, screen.name])),
  profile: 'Perfil', personas: 'Personas', calendar: 'Histórico', vices: 'Vícios', egos: 'Egos', quests: 'Quests',
};
export const screenTitle = (id: string) => TITLES[id] ?? id;
const MODULE_ICON: Record<string, IconName> = { ...Object.fromEntries(NAV_SCREENS.map(screen => [screen.id, screen.icon])), profile: 'user', assistant: 'chat', vices: 'shield' };
export const moduleIcon = (id: string): IconName => MODULE_ICON[id] ?? 'grid';

/** Endereços antigos continuam funcionando: #/financas abre #/finance. O Fluir já foi uma aba; hoje é só o botão, e o endereço dele abre Vícios. */
export const ROUTE_ALIASES: Record<string, string> = {
  inicio: 'dashboard', identidade: 'identity', metas: 'goals', rotina: 'routine', perfil: 'profile', assistente: 'assistant', diario: 'diary', notas: 'notes',
  vicios: 'vices', channelings: 'vices', canalizacao: 'vices', fluir: 'vices', desafios: 'challenges', treinos: 'workouts', financas: 'finance', calendario: 'calendar', visao: 'vision-board',
};
