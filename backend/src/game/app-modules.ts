// Módulos do app: núcleo fixo + extensões que a pessoa liga e desliga. Desligar esconde a tela e pausa as regras dela;
// os dados ficam guardados. O id é a chave da tela no app (#/diary, #/quests…), do prefixo da API e da pasta em modules/.
import type { ModuleDto, ModulePreset } from '../../../shared/api.types.ts';
import type { User } from './user.ts';

export const MODULES: ModuleDto[] = [
  { id: 'dashboard', name: 'Início', description: 'Painel do dia: checklist, rotina e o que vem a seguir.', core: true },
  { id: 'identity', name: 'Identidade', description: 'Quem você é, seus valores e princípios e como você tem estado.', core: true },
  { id: 'goals', name: 'Metas', description: 'Metas, planos de ação e a semana.', core: true },
  { id: 'vision-board', name: 'Vision board', description: 'Suas metas em imagens e frases.', core: true },
  { id: 'routine', name: 'Rotina', description: 'Blocos do dia ligados às metas.', core: true },
  { id: 'checklist', name: 'Hábitos', description: 'Checklist do dia e sequência.', core: true },
  { id: 'profile', name: 'Perfil', description: 'Conta, personalização, módulos e dados.', core: true },
  { id: 'assistant', name: 'Assistente', description: 'Chat e voz que consulta seus dados, cria lembretes e anota ideias.' },
  { id: 'diary', name: 'Diário', description: 'Escrita do dia, gratidão e emoções.' },
  { id: 'notes', name: 'Notas', description: 'Notas livres em Markdown, ligadas a metas e hábitos, com mapa.' },
  { id: 'vices', name: 'Autocontrole', description: 'As abas Vícios e Egos, em Hábitos, e o botão Fluir (a energia do impulso vai para outro lugar).' },
  { id: 'challenges', name: 'Desafios', description: 'Desafios de 30 dias com regras fixas e missões com etapas e dificuldade.' },
  { id: 'workouts', name: 'Treinos', description: 'Fichas, sessões e volume.' },
  { id: 'finance', name: 'Finanças', description: 'Entradas, saídas, recorrentes e caixinhas.' },
  { id: 'videos', name: 'Conteúdos', description: 'Vídeos dos canais escolhidos, Shorts com tempo limitado e links dos seus cursos.' },
];
const EXTENSIONS = MODULES.filter(module => !module.core);

/** Partes sem chave própria: ligam e desligam junto com o módulo. No menu, Vícios e Egos aparecem como abas de Hábitos (TABS em frontend/src/app/model/navigation.ts). */
const PARENT: Record<string, string> = { channelings: 'vices', egos: 'vices', quests: 'challenges', calendar: 'dashboard' };
/** Ids em português, de antes da tradução: continuam aceitos. */
const OLD_NAMES: Record<string, string> = {
  inicio: 'dashboard', identidade: 'identity', metas: 'goals', rotina: 'routine', perfil: 'profile', assistente: 'assistant', diario: 'diary', notas: 'notes', vicios: 'vices', canalizacao: 'channelings', fluir: 'channelings', desafios: 'challenges', treinos: 'workouts', financas: 'finance', calendario: 'calendar', visao: 'vision-board',
};

export const MODULE_PRESETS: Record<string, ModulePreset> = {
  essential: { name: 'Essencial', description: 'O núcleo (identidade, metas, vision board, rotina e hábitos) mais diário, treinos, finanças e assistente.', on: ['diary', 'workouts', 'finance', 'assistant'] },
  balanced: { name: 'Equilibrado', description: 'Núcleo + assistente, diário, notas, autocontrole, desafios, treinos e finanças.', on: ['assistant', 'diary', 'notes', 'vices', 'challenges', 'workouts', 'finance'] },
  complete: { name: 'Completo', description: 'Tudo ligado.', on: EXTENSIONS.map(module => module.id) },
};

export const currentName = (id: string): string => OLD_NAMES[id] ?? id;
/** O módulo que liga e desliga este id (a tela que contém a aba, se for uma aba). */
const switchOf = (id: string): string => PARENT[currentName(id)] ?? currentName(id);
/** O módulo e as abas dele. */
const withTabs = (id: string): string[] => [id, ...Object.keys(PARENT).filter(tab => PARENT[tab] === id)];

export const findModule = (id: string): ModuleDto | undefined => MODULES.find(module => module.id === switchOf(id));

/** Ligado se alguma das partes estava ligada (quem usava só Quests continua vendo Desafios); sem escolha, fica ligado. */
export function isModuleOn(user: User, id: string): boolean {
  const module = findModule(id), choices = user.settings.modules;
  if (!module || module.core) return true;
  return choices[module.id] !== false || withTabs(module.id).some(part => choices[part] === true);
}
export const modulesOf = (user: User) => MODULES.map(module => ({ ...module, core: !!module.core, enabled: isModuleOn(user, module.id) }));
/** O estado de cada id, incluindo as abas: é por aqui que o app esconde e mostra. */
export const moduleStates = (user: User): Record<string, boolean> =>
  Object.fromEntries([...MODULES.map(module => module.id), ...Object.keys(PARENT)].map(id => [id, isModuleOn(user, id)]));

export function setModules(user: User, choices: Record<string, unknown>): void {
  const next = { ...user.settings.modules };
  for (const [id, on] of Object.entries(choices)) {
    const module = findModule(id);
    if (module && !module.core) for (const part of withTabs(module.id)) next[part] = !!on;
  }
  user.settings.modules = next;
}
/** false se o conjunto não existe. */
export function applyPreset(user: User, name: string): boolean {
  const preset = MODULE_PRESETS[name];
  if (!preset) return false;
  user.settings.modules = Object.fromEntries(EXTENSIONS.flatMap(module => withTabs(module.id).map(part => [part, preset.on.includes(module.id)])));
  return true;
}
