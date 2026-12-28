import type { NoteLinkType } from './api.types';
import type { IconName } from '../ui/icon/icons';

/** O que uma nota pode ligar: nome, ícone, cor e a tela onde mora. */
export const LINK_KIND: Record<NoteLinkType, { label: string; icon: IconName; color: string; screen: string }> = {
  goal: { label: 'Meta', icon: 'target', color: '#34d399', screen: 'goals' },
  goal_action: { label: 'Ação', icon: 'check', color: '#22c55e', screen: 'goals' },
  habit: { label: 'Hábito', icon: 'checksq', color: '#60a5fa', screen: 'checklist' },
  routine_block: { label: 'Rotina', icon: 'clock', color: '#fbbf24', screen: 'routine' },
  quest: { label: 'Quest', icon: 'sword', color: '#a78bfa', screen: 'quests' },
  vice: { label: 'Vício', icon: 'noentry', color: '#f87171', screen: 'vices' },
  note: { label: 'Nota', icon: 'note', color: '#ff7a3d', screen: 'notes' },
  vision_item: { label: 'Vision', icon: 'image', color: '#f472b6', screen: 'vision-board' },
  course: { label: 'Curso', icon: 'film', color: '#38bdf8', screen: 'videos' },
};
export const LINK_TYPES = Object.keys(LINK_KIND) as NoteLinkType[];
