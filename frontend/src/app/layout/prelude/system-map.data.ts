import type { IconName } from '../../ui/icon/icons';

export type Point = [x: number, y: number];
export interface MapNode {
  id: string; label: string; icon: IconName; screen: string; /** módulo que precisa estar ligado */ module?: string;
  /** passo em que a caixa surge */ step: number; desktop: Point; mobile: Point;
}
export interface MapLink { from: string; to: string; label: string; /** no celular as ligações laterais são curtas demais para o texto */ side?: boolean }

/** Tamanho do desenho e das caixas em cada formato. */
export const LAYOUTS = {
  desktop: { width: 1000, height: 300, box: { width: 136, height: 44 }, badge: { width: 300, text: 'Sigo IA · lê e mexe em tudo, por chat e voz' } },
  mobile: { width: 360, height: 600, box: { width: 124, height: 40 }, badge: { width: 236, text: 'Sigo IA · chat e voz em tudo' } },
};
export type Layout = keyof typeof LAYOUTS;

/** Sem gamificação, o que se faz não vira XP: fica no Histórico. */
export const PLAIN_XP: Partial<MapNode> = { label: 'Histórico', icon: 'calendar', screen: 'calendar' };
export const MAP_NODES: MapNode[] = [
  { id: 'vision', label: 'Vision board', icon: 'image', screen: 'vision-board', step: 0, desktop: [100, 78], mobile: [100, 58] },
  { id: 'goals', label: 'Metas', icon: 'target', screen: 'goals', step: 1, desktop: [280, 78], mobile: [100, 148] },
  { id: 'routine', label: 'Rotina', icon: 'clock', screen: 'routine', step: 2, desktop: [460, 78], mobile: [100, 238] },
  { id: 'checklist', label: 'Checklist', icon: 'checksq', screen: 'checklist', step: 3, desktop: [640, 78], mobile: [100, 328] },
  { id: 'xp', label: 'XP e nível', icon: 'bolt', screen: 'profile', step: 4, desktop: [880, 78], mobile: [100, 448] },
  { id: 'notes', label: 'Notas', icon: 'note', screen: 'notes', module: 'notes', step: 5, desktop: [160, 218], mobile: [265, 103] },
  { id: 'diary', label: 'Diário', icon: 'book', screen: 'diary', module: 'diary', step: 5, desktop: [340, 218], mobile: [265, 193] },
  { id: 'workouts', label: 'Treinos', icon: 'dumbbell', screen: 'workouts', module: 'workouts', step: 6, desktop: [580, 218], mobile: [265, 358] },
  { id: 'challenges', label: 'Desafios', icon: 'flag', screen: 'challenges', module: 'challenges', step: 6, desktop: [740, 218], mobile: [265, 448] },
  { id: 'vices', label: 'Autocontrole', icon: 'shield', screen: 'vices', module: 'vices', step: 6, desktop: [900, 218], mobile: [265, 538] },
];

export const MAP_LINKS: MapLink[] = [
  { from: 'vision', to: 'goals', label: 'dá o porquê' }, { from: 'goals', to: 'routine', label: 'vira ações' },
  { from: 'routine', to: 'checklist', label: 'hábitos do dia' }, { from: 'checklist', to: 'xp', label: '+XP' },
  { from: 'notes', to: 'goals', label: 'ideias', side: true }, { from: 'diary', to: 'goals', label: 'reflexão', side: true },
  { from: 'workouts', to: 'xp', label: '+XP', side: true }, { from: 'challenges', to: 'xp', label: '+XP', side: true }, { from: 'vices', to: 'xp', label: 'canalizar', side: true },
];
