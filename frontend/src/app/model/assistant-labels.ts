import { t } from '../core/i18n/translator';
import type { ToolUse } from './api.types';

/** nomes das ferramentas da IA (consultar, criar, marcar_feito) em português de gente */
const NOUNS: Record<string, string> = {
  acoes: 'ações', acao: 'ação', vicios: 'vícios', vicio: 'vício', financas: 'finanças', diario: 'diário', habitos: 'hábitos', habito: 'hábito',
  lancamento: 'lançamento', lancamentos: 'lançamentos', bloco_rotina: 'bloco da rotina', revisao_semana: 'revisão da semana', fluir: 'Fluir', canalizacao: 'Fluir', modulos: 'módulos',
};
/** ferramentas do cérebro local, sem IA */
const LOCAL_TOOLS: Record<string, string> = {
  get_today: 'hoje', get_progress: 'progresso', get_identity: 'identidade', list_habits: 'hábitos', complete_habit: 'checklist', list_goals: 'metas',
  get_goal: 'meta', next_actions: 'planos de ação', get_routine: 'rotina', create_reminder: 'lembretes', list_reminders: 'lembretes',
  complete_reminder: 'lembretes', search_notes: 'notas', read_note: 'notas', create_note: 'notas', append_diary: 'diário', vices_status: 'vícios',
  recent_workouts: 'treinos', finance_summary: 'finanças', finance_entries: 'lançamentos', search_everything: 'busca',
};
const noun = (key = '') => t(NOUNS[key] ?? key.replace(/_/g, ' '));

/** "consultou metas", "criou lembrete", "marcou hábito" */
export function toolText({ name, args }: ToolUse): string {
  switch (name) {
    case 'consultar': return `consultou ${noun(args?.o_que || 'dados')}`;
    case 'criar': return `criou ${noun(args?.tipo)}`;
    case 'marcar_feito': return `marcou ${noun(args?.tipo)}`;
    case 'pesquisar_web': return 'pesquisou na web';
    default: return `consultou ${t(LOCAL_TOOLS[name] ?? name)}`;
  }
}

/** O que ele está fazendo agora. A pesquisa leva uns segundos, e o aviso chega antes dela. */
export const toolStatus = (tool: ToolUse): string => tool.name === 'pesquisar_web' ? 'pesquisando na web…' : `${toolText(tool)}…`;

/** Sugestões para começar com cada modelo de persona. */
export const PERSONA_STARTERS: Record<string, string[]> = {
  professor: ['Roadmap de LLMs', 'Quero aprender RAG do zero', 'Me testa em Python'],
  personal: ['Monta meu treino da semana', 'Minha dieta bate com meu objetivo?', 'Substituto para o agachamento livre'],
  engenheiro: ['O que meus princípios dizem sobre code review?', 'Como avaliar um agente de IA?', 'Revisa este código'],
};
