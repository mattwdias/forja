import type { BlockCategory, Difficulty, Frequency, HabitDto, LifeArea, PlanField, QuestDto, Rarity } from './api.types';
import { shortDay } from '../core/format';
import { WEEK_ORDER, WEEKDAYS } from '../core/dates';

/** Nomes e cores do que o servidor chama em inglês. As opções vêm como [valor, texto], prontas para o seletor. */
export type Option<T = string> = [value: T, label: string];

export const FREQUENCIES: Option<Frequency>[] = [
  ['daily', 'Todo dia'], ['times_per_week', 'X por semana'], ['weekdays', 'Dias fixos'], ['every_n_days', 'A cada N dias'], ['once', 'Só hoje'], ['on_date', 'Em uma data'],
];
export function frequencyText(habit: HabitDto): string {
  switch (habit.frequency) {
    case 'daily': return 'Todo dia';
    case 'times_per_week': return `${habit.times_per_week}x por semana`;
    case 'weekdays': return habit.weekdays.map(day => WEEKDAYS[day]).join(', ');
    case 'every_n_days': return `A cada ${habit.every_n_days} dias`;
    case 'once': return 'Só ' + shortDay(habit.start_day);
    case 'on_date': return 'Em ' + shortDay(habit.on_date!);
  }
}
/** Dias da semana de segunda a domingo. */
export const WEEKDAY_OPTIONS: Option<number>[] = WEEK_ORDER.map(day => [day, WEEKDAYS[day]]);
/** Dias da semana de domingo a sábado. */
export const WEEKDAY_OPTIONS_FROM_SUNDAY: Option<number>[] = WEEKDAYS.map((name, day) => [day, name]);

export const DIFFICULTIES: Option<Difficulty>[] = [['easy', 'Fácil'], ['normal', 'Normal'], ['hard', 'Difícil'], ['legendary', 'Lendário']];
export const DIFFICULTY_LABEL = Object.fromEntries(DIFFICULTIES) as Record<Difficulty, string>;
export const DIFFICULTY_COLOR: Record<Difficulty, string> = { easy: '#4ade80', normal: '#60a5fa', hard: '#fb923c', legendary: '#c084fc' };

export const REPEATS: Option<QuestDto['repeat']>[] = [['once', 'Pontual'], ['weekly', 'Semanal'], ['monthly', 'Mensal'], ['yearly', 'Anual']];
export const REPEAT_LABEL = Object.fromEntries(REPEATS) as Record<QuestDto['repeat'], string>;

export const BLOCK_CATEGORIES: Option<BlockCategory>[] = [
  ['work', 'Trabalho'], ['exercise', 'Exercício'], ['study', 'Estudo'], ['leisure', 'Lazer'], ['routine', 'Rotina'], ['other', 'Outro'],
];
export const BLOCK_COLOR: Record<BlockCategory, string> = {
  work: '#60a5fa', exercise: '#f87171', study: '#a78bfa', leisure: '#34d399', routine: '#fbbf24', other: '#94a3b8',
};

export const AREA_COLOR: Record<LifeArea, string> = {
  health: '#f87171', career: '#60a5fa', finance: '#34d399', relationships: '#f472b6', mind: '#a78bfa', learning: '#fbbf24',
  leisure: '#2dd4bf', spirituality: '#c4b5fd', personal: '#94a3b8',
};

/** Como a pessoa está, na revisão da semana. */
export const FEELINGS: Option<number>[] = [[1, 'Mal'], [2, 'Meio mal'], [3, 'Ok'], [4, 'Bem'], [5, 'Muito bem']];
export const FEELING_LABEL: Record<number, string> = Object.fromEntries(FEELINGS);
export const FEELING_COLOR: Record<number, string> = { 1: '#f87171', 2: '#fb923c', 3: '#fbbf24', 4: '#a3e635', 5: '#4ade80' };

export const PLAN_FIELDS: { key: PlanField; label: string; hint: string }[] = [
  { key: 'obstacles', label: 'Possíveis dificuldades', hint: 'O que pode atrapalhar' },
  { key: 'short_term_benefits', label: 'Benefícios a curto prazo', hint: 'Ganho imediato' },
  { key: 'mid_term_benefits', label: 'Benefícios a médio prazo', hint: 'Ganho acumulado' },
  { key: 'if_then_plan', label: 'Se acontecer X, farei Y', hint: 'Como vou lidar comigo mesmo diante do obstáculo, sem autocrítica' },
  { key: 'expected_feeling', label: 'Como vou me sentir ao concluir?', hint: 'Emoção ou sensação esperada' },
];


const FINANCE_COLORS: Record<string, string> = {
  'Alimentação': '#fb923c', Transporte: '#60a5fa', Moradia: '#a78bfa', 'Saúde': '#f87171', 'Educação': '#fbbf24', Lazer: '#34d399',
  Roupas: '#f472b6', Assinaturas: '#2dd4bf', Contas: '#94a3b8', 'Salário': '#4ade80', Freela: '#22d3ee', Outros: '#a8a29e',
};
export const financeColor = (category: string) => FINANCE_COLORS[category] ?? '#a8a29e';

export const INCOME_COLOR = '#4ade80';

export const RARITY: Record<Rarity, { label: string; css: string }> = {
  common: { label: 'Comum', css: 'comum' }, rare: { label: 'Raro', css: 'raro' }, epic: { label: 'Épico', css: 'epico' }, legendary: { label: 'Lendário', css: 'lendario' },
};
export const BADGE_CATEGORIES: Option[] = [
  ['basics', 'Base'], ['mind', 'Mente'], ['quests', 'Missões'], ['challenges', 'Desafios'], ['egos', 'Egos'], ['goals', 'Metas'], ['system', 'Sistema'],
];

export interface Tier { level: number; name: string; color: string }
export const TIERS: Tier[] = [
  { level: 1, name: 'Bronze', color: '#c48a5a' }, { level: 10, name: 'Prata', color: '#c9ced6' },
  { level: 20, name: 'Ouro', color: '#f2c14e' }, { level: 30, name: 'Platina', color: '#9be7ff' },
];
export const tierOf = (level: number) => TIERS.filter(tier => level >= tier.level).at(-1) ?? TIERS[0];
