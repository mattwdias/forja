// Medalhas: a lista, quando cada uma é conquistada e o que a pessoa já tem.
import type { BadgeDto, Rarity } from '../../../shared/api.types.ts';
import { column, insert, rowsOf } from '../db/db.ts';
import { statsOf, type Stats } from './stats.ts';
import type { User } from './user.ts';
import type { XpContext } from './xp.ts';

export interface Badge { id: string; name: string; description: string; category: string; rarity: Rarity }

const LIST: [id: string, name: string, description: string, category: string, rarity: Rarity, earned: (s: Stats) => boolean][] = [
  ['first-combo', 'Primeiro Fogo', 'Completou o checklist do dia pela primeira vez', 'basics', 'common', s => s.combos >= 1],
  ['streak-7', 'Sete Brasas', 'Sequência de 7 dias com o checklist completo', 'basics', 'common', s => s.best_streak >= 7],
  ['streak-30', 'Forjado em Ferro', 'Sequência de 30 dias com o checklist completo', 'basics', 'rare', s => s.best_streak >= 30],
  ['streak-100', 'Aço Temperado', 'Sequência de 100 dias com o checklist completo', 'basics', 'epic', s => s.best_streak >= 100],
  ['clean-7', 'Uma Semana Livre', '7 dias limpo de um vício', 'basics', 'common', s => s.best_clean >= 7],
  ['clean-30', 'Um Mês Livre', '30 dias limpo de um vício', 'basics', 'rare', s => s.best_clean >= 30],
  ['clean-100', 'Cem Dias Livre', '100 dias limpo de um vício', 'basics', 'legendary', s => s.best_clean >= 100],
  ['combo-7', 'Combo Sete', '7 dias com combo completo', 'basics', 'rare', s => s.combos >= 7],
  ['diary-1', 'Primeira Linha', 'Escreveu no diário pela primeira vez', 'mind', 'common', s => s.diary_entries >= 1],
  ['diary-streak-30', 'Pena Constante', '30 dias seguidos escrevendo', 'mind', 'rare', s => s.diary_best_streak >= 30],
  ['milestones-10', 'Cronista', 'Registrou 10 marcos de vida', 'mind', 'common', s => s.milestones >= 10],
  ['milestones-50', 'Lenda Escrita', 'Registrou 50 marcos de vida', 'mind', 'epic', s => s.milestones >= 50],
  ['gratitude-30', 'Grato x30', '30 dias seguidos com gratidão', 'mind', 'rare', s => s.gratitude_best_streak >= 30],
  ['diary-100', 'Cem Páginas', '100 entradas no diário', 'mind', 'epic', s => s.diary_entries >= 100],
  ['quest-1', 'Primeira Missão', 'Concluiu a primeira quest', 'quests', 'common', s => s.quests_completed >= 1],
  ['quest-10', 'Explorador', '10 quests concluídas', 'quests', 'rare', s => s.quests_completed >= 10],
  ['quest-50', 'Lenda da Ação', '50 quests concluídas', 'quests', 'epic', s => s.quests_completed >= 50],
  ['quest-created', 'Primeiro Plano', 'Criou a primeira quest', 'quests', 'common', s => s.quests_created >= 1],
  ['steps-10', 'Dez Passos', 'Completou 10 passos de quests', 'quests', 'common', s => s.quest_steps_done >= 10],
  ['channel-1', 'Impulso Domado', 'Venceu a primeira vontade no Fluir', 'quests', 'common', s => s.channelings >= 1],
  ['channel-30', 'Alquimista', '30 vontades vencidas no Fluir', 'quests', 'rare', s => s.channelings >= 30],
  ['quest-legendary', 'Lendário', 'Concluiu uma quest lendária', 'quests', 'legendary', s => s.legendary_quests >= 1],
  ['challenge-monk-mode', 'Monge', 'Concluiu o Modo Monge', 'challenges', 'epic', s => s.challenges_completed.includes('monk-mode')],
  ['challenge-screen-fast', 'Silêncio Digital', 'Concluiu o Jejum de Telas', 'challenges', 'rare', s => s.challenges_completed.includes('screen-fast')],
  ['challenge-gym-month', 'Corpo em Obra', 'Concluiu o Mês de Treino', 'challenges', 'epic', s => s.challenges_completed.includes('gym-month')],
  ['challenge-money-reset', 'Caixa Arrumado', 'Concluiu a Faxina Financeira', 'challenges', 'epic', s => s.challenges_completed.includes('money-reset')],
  ['reflection-1', 'Espelho', 'Fez a primeira reflexão', 'egos', 'common', s => s.reflections >= 1],
  ['good-streak-7', 'Semana do Lado Forte', '7 dias seguidos com o lado forte no comando', 'egos', 'rare', s => s.good_best_streak >= 7],
  ['good-streak-30', 'Mês do Lado Forte', '30 dias seguidos com o lado forte no comando', 'egos', 'epic', s => s.good_best_streak >= 30],
  ['reflection-30', 'Consciência', '30 reflexões registradas', 'egos', 'rare', s => s.reflections >= 30],
  ['identity', 'Nova Identidade', '90 dias com mais de 70% de vitórias do lado forte', 'egos', 'legendary', s => s.good_ratio_90d >= 0.7],
  ['level-5', 'Nível 5', 'Alcançou o nível 5', 'system', 'common', s => s.level >= 5 || s.prestige > 0],
  ['level-10', 'Nível 10', 'Alcançou o nível 10', 'system', 'rare', s => s.level >= 10 || s.prestige > 0],
  ['level-20', 'Nível 20', 'Alcançou o nível 20', 'system', 'epic', s => s.level >= 20 || s.prestige > 0],
  ['prestige-1', 'Ascensão I', 'Fez o primeiro prestígio', 'system', 'epic', s => s.prestige >= 1],
  ['prestige-3', 'Ascensão III', 'Chegou ao terceiro prestígio', 'system', 'legendary', s => s.prestige >= 3],
  ['no-loss-7', 'Sem Perdas x7', '7 dias ativos seguidos sem perder XP', 'system', 'common', s => s.no_loss_best_streak >= 7],
  ['active-30', 'Um Mês Aqui', '30 dias usando o app', 'system', 'rare', s => s.active_days >= 30],
  ['workouts-20', 'Atleta', '20 treinos registrados', 'system', 'rare', s => s.workouts >= 20],
  ['goal-1', 'Alvo Atingido', 'Concluiu a primeira meta', 'goals', 'rare', s => s.goals_achieved >= 1],
  ['review-4', 'Olhar para Trás', 'Fez 4 revisões semanais', 'goals', 'common', s => s.weekly_reviews >= 4],
  ['actions-25', 'Plano em Marcha', 'Concluiu 25 ações de planos', 'goals', 'rare', s => s.actions_done >= 25],
  ['savings-goal', 'Meta Batida', 'Completou uma caixinha de poupança', 'system', 'rare', s => s.savings_goals_reached >= 1],
];
export const BADGES: Badge[] = LIST.map(([id, name, description, category, rarity]) => ({ id, name, description, category, rarity }));

/** Dá as medalhas que a pessoa acabou de merecer. */
export function checkBadges({ user, badges }: XpContext): void {
  const stats = statsOf(user), have = new Set(column<string>('SELECT badge_id FROM badges WHERE user_id=?', user.id));
  LIST.forEach(([id, , , , , earned], index) => {
    if (have.has(id) || !earned(stats)) return;
    insert('badges', { user_id: user.id, badge_id: id, earned_at: Date.now() });
    badges.push(BADGES[index]!);
  });
}

export function badgesOf(user: User): BadgeDto[] {
  const earnedAt = new Map(rowsOf('badges', user).map(row => [row.badge_id, row.earned_at]));
  return BADGES.map(badge => ({ ...badge, earned: earnedAt.has(badge.id), earned_at: earnedAt.get(badge.id) ?? null }));
}
