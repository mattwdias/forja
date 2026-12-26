// As listas fixas do app: quanto cada ação vale em XP, áreas da vida, desafios e categorias. A API devolve em /api/rules e /api/catalog.
import type { BlockCategory, ChallengeDef, Difficulty, LifeArea, QuestCategory, Rules } from '../../../shared/api.types.ts';
import { keysOf } from '../lib/util.ts';

export const RULES: Rules = {
  habit_checked: 5, daily_combo: 10, diary_written: 10, first_channeling_of_day: 20, ego_reflection: 10,
  relapse_reviewed: 10, workout_logged: 15, challenge_day_completed: 10, challenge_completed: 60,
  quest_completed: { easy: 10, normal: 20, hard: 40, legendary: 100 },
  relapse: -20, checklist_incomplete: -15, streak_lost: -20, diary_missed: -5, quest_abandoned: -10,
  daily_loss_cap: 40, shield_every_days: 7, shield_max: 2, relapse_review_window_hours: 24, diary_backfill_days: 3,
  prestige_level: 30, prestige_max: 3, action_completed: 10, goal_achieved: 50, weekly_review: 20, max_weekly_priorities: 3,
};

export const LIFE_AREAS: Record<LifeArea, string> = { health: 'Saúde', career: 'Carreira', finance: 'Finanças', relationships: 'Relacionamentos', mind: 'Mente', learning: 'Aprendizado', leisure: 'Lazer', spirituality: 'Espiritualidade', personal: 'Pessoal' };
export const AREAS = keysOf(LIFE_AREAS);
export const DIFFICULTIES: Difficulty[] = ['easy', 'normal', 'hard', 'legendary'];
export const TIERS = [{ level: 1, name: 'Bronze' }, { level: 10, name: 'Silver' }, { level: 20, name: 'Gold' }, { level: 30, name: 'Platinum' }];

export const CHALLENGES: ChallengeDef[] = [
  { slug: 'monk-mode', name: 'Modo Monge', days: 30, description: 'Foco total: manhãs sem tela, corpo e mente em dia.', rules: ['Nada de redes sociais até o meio-dia', 'Sem conteúdo adulto', 'Treino ou caminhada', '20 páginas de leitura', 'Dormir antes da meia-noite'] },
  { slug: 'screen-fast', name: 'Jejum de Telas', days: 14, description: 'Recupere a atenção cortando o excesso de estímulo.', rules: ['Sem redes e jogos depois das 20h', 'Celular fora do quarto', '30 min de caminhada', 'Escrever no diário'] },
  { slug: 'gym-month', name: 'Mês de Treino', days: 30, description: 'Criar o hábito da academia de verdade.', rules: ['Treino do dia (ou descanso planejado)', 'Proteína na meta', 'Dormir 7h ou mais'] },
  { slug: 'money-reset', name: 'Faxina Financeira', days: 30, description: 'Saber para onde vai cada real.', rules: ['Anotar todos os gastos', 'Guardar algo na caixinha', 'Zero aposta', 'Nenhuma compra por impulso'] },
];
/** Para onde levar a energia de um impulso (Fluir). As que têm "área: ação" aparecem em destaque. */
export const CHANNELING_ACTIONS = [
  'Corpo: treinar agora, nem que sejam 10 minutos', 'Dinheiro: avançar uma tarefa do trabalho', 'Mente: estudar 15 minutos',
  'Eu: me cuidar, me arrumar, me sentir bem', 'Gente de verdade: sair, puxar conversa, flertar ao vivo',
  'Banho gelado', 'Arrumar algo da casa', 'Ler algumas páginas', 'Caminhada de 10 minutos', 'Escrever no diário', 'Ligar para alguém',
];
// categorias de quest: [nome, do que se trata] (a descrição vai para a IA em "Gerar quest")
export const QUEST_CATEGORIES: Record<QuestCategory, [name: string, about: string]> = {
  social: ['Social', 'conexão com pessoas: puxar conversa, convidar, fazer e manter amigos'],
  coragem: ['Coragem', 'desconforto de propósito: pedir, ouvir não, falar em público, dizer o que pensa'],
  corpo: ['Corpo', 'esforço físico e saúde: esporte novo, trilha, frio, resistência'],
  mente: ['Mente', 'foco e aprendizado: ler, aprender algo, ficar sem tela, refletir'],
  aventura: ['Aventura', 'novidade: lugar, comida, caminho ou programa que a pessoa nunca fez'],
  gentileza: ['Gentileza', 'servir e agradecer: ajudar, voluntariado, elogiar, ensinar'],
  responsa: ['Responsa', 'maturidade e autonomia: resolver pendência, cozinhar, consertar, cuidar do dinheiro e da saúde'],
  evento: ['Evento', 'ir a um evento presencial: feira, meetup, show, corrida de rua, workshop, jogo'],
};
export const QUEST_CATEGORY_IDS = keysOf(QUEST_CATEGORIES);
export const FINANCE_CATEGORIES = ['Alimentação', 'Transporte', 'Moradia', 'Saúde', 'Educação', 'Lazer', 'Roupas', 'Assinaturas', 'Contas', 'Salário', 'Freela', 'Outros'];
export const ROUTINE_CATEGORIES: BlockCategory[] = ['work', 'exercise', 'study', 'leisure', 'routine', 'other'];
