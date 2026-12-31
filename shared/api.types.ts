/**
 * O contrato da API: o JSON que o servidor manda e o app recebe. Os dois lados importam daqui
 * (backend/src e frontend/src/app/model/api.types.ts), então mudar um campo sem acertar o outro lado quebra a compilação.
 */

export type Day = string; // 'AAAA-MM-DD'
export type Difficulty = 'easy' | 'normal' | 'hard' | 'legendary';
export type Frequency = 'daily' | 'times_per_week' | 'weekdays' | 'every_n_days' | 'once' | 'on_date';
export type HabitType = 'check' | 'number' | 'minutes';
export type Pillar = 'basics' | 'mind' | 'quests' | 'channeling' | 'egos' | 'workout' | 'challenge' | 'goals' | 'system';
export type BlockCategory = 'work' | 'exercise' | 'study' | 'leisure' | 'routine' | 'other';
export type EgoSide = 'good' | 'bad';
export type LifeArea = 'health' | 'career' | 'finance' | 'relationships' | 'mind' | 'learning' | 'leisure' | 'spirituality' | 'personal';
export type QuestCategory = 'social' | 'coragem' | 'corpo' | 'mente' | 'aventura' | 'gentileza' | 'responsa' | 'evento';

/* ---------- pessoa e configurações ---------- */
export interface UserDto { id: string; email: string; name: string; email_verified: boolean; created_at: string }
/** Um grupo do que a pessoa sustenta, ex.: "Para minha companheira". Sem título, é a lista simples de antes. */
export interface ValueGroup { title: string; items: string[] }
export interface Identity { who_i_am: string; i_sustain: ValueGroup[]; i_reject: string[] }
export interface Emotions { cultivate: string[]; observe: string[]; reduce: string[] }
export interface MusicTrack { video_id: string; title: string; artist: string }
export interface MusicSettings { enabled: boolean; volume: number; tracks: MusicTrack[] }
export interface ShortsSettings { enabled: boolean; minutes: number; cooldown_hours: number; deck_size: number }

export interface Settings {
  timezone: string; accent_color: string; background_preset: string; background_dim: number;
  avatar_url: string | null; background_url: string | null; sounds_enabled: boolean; paper_diary: boolean; notifications: boolean;
  /** XP, nível, medalhas, combo e escudos aparecem. Desligada, os ganhos contam por trás e nada é descontado. */
  gamification: boolean;
  /** null: a pessoa nunca escolheu; vale a do navegador */
  language: 'pt' | 'en' | null;
  good_ego_name: string; bad_ego_name: string; good_ego_profile: string; bad_ego_profile: string;
  city: string; identity: Identity; emotions: Emotions; modules: Record<string, boolean>;
  music: MusicSettings; shorts: ShortsSettings; tips_seen: Record<string, boolean>;
  onboarded: boolean; start_day: Day | null; last_closed_day: Day | null;
}
/** `app`: a sessão de outro app do ecossistema, e `name` é o id dele */
export interface ApiTokenDto { id: string; name: string; kind: 'api' | 'session' | 'app'; current: boolean; created_at: string; last_used_at: string | null; expires_at: string | null }

/** Um aparelho em que a pessoa entra com biometria (passkey). */
export interface PasskeyDto { id: string; name: string; created_at: string; last_used_at: string | null }
export interface PasskeySignInOptions { challenge: string; rp_id: string; timeout_ms: number }
export interface PasskeySignUpOptions {
  challenge: string; rp: { id: string; name: string }; user: { id: string; name: string; display_name: string };
  /** passkeys que a pessoa já tem: o aparelho não cria outra */
  known: string[]; timeout_ms: number;
}

/* ---------- progresso e catálogo ---------- */
export interface Progress {
  level: number; xp_in_level: number; xp_for_next_level: number; percent: number; total: number; tier: string;
  prestige: number; can_prestige: boolean; xp_offset: number;
  /** at_risk: o último dia com itens ficou incompleto. A sequência aguenta um assim; o segundo seguido zera. */
  streak: { current: number; best: number; shields: number; shield_max: number; at_risk: boolean };
}
export interface Rules {
  habit_checked: number; daily_combo: number; diary_written: number; first_channeling_of_day: number;
  ego_reflection: number; relapse_reviewed: number; workout_logged: number; challenge_day_completed: number;
  challenge_completed: number; quest_completed: Record<Difficulty, number>; relapse: number;
  checklist_incomplete: number; streak_lost: number; diary_missed: number; quest_abandoned: number;
  daily_loss_cap: number; shield_every_days: number; shield_max: number;
  relapse_review_window_hours: number; diary_backfill_days: number; prestige_level: number; prestige_max: number;
  action_completed: number; goal_achieved: number; weekly_review: number; max_weekly_priorities: number;
}
export interface ModuleDto { id: string; name: string; description: string; core?: boolean }
/** Outro app do ecossistema, que a pessoa pode pôr no menu do Sigo. */
export interface ExtensionDto { id: string; name: string; description: string; url: string; added: boolean }
export interface ModulePreset { name: string; description: string; on: string[] }
export interface ChallengeDef { slug: string; name: string; days: number; description: string; rules: string[] }
export interface Catalog {
  modules: ModuleDto[]; module_presets: Record<string, ModulePreset>; challenges: ChallengeDef[];
  channeling_actions: string[]; finance_categories: string[];
  /** categoria: [nome, do que se trata] */
  quest_categories: Record<QuestCategory, [name: string, about: string]>;
  life_areas: Record<LifeArea, string>;
}
export interface XpEvent { id: string; at: string; ts: number; day: Day; amount: number; reason: string; pillar: Pillar; ref: string | null }
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';
export interface BadgeDto { id: string; name: string; description: string; category: string; rarity: Rarity; earned: boolean; earned_at: number | null }

/* ---------- dia a dia ---------- */
export interface HabitDto {
  id: string; label: string; description: string; frequency: Frequency; times_per_week: number | null;
  weekdays: number[]; every_n_days: number | null; on_date: Day | null; start_day: Day; type: HabitType;
  goal: number | null; unit: string; due_time: string | null; goal_id: string | null; archived: boolean; created_at: number;
}
export interface HabitLog { habit_id: string; day: Day; value: number }
export interface DiaryEntry { day: Day; text: string; gratitude: string[]; milestone: string; emotions: string[]; updated_at: string }
export interface RoutineBlockDto {
  id: string; name: string; start: string; end: string; category: BlockCategory; weekdays: number[];
  goal_id: string | null; action_id: string | null;
}
export interface ReminderDto {
  id: string; text: string; when: string; overdue: boolean; due_at: string | null; due_ts: number | null; source: string;
  created_at: string; notified_at: string | null; done_at: string | null;
}

/* ---------- quests, desafios e autocontrole ---------- */
export interface QuestStep { title: string; done: boolean }
export interface QuestDto {
  id: string; title: string; detail: string; difficulty: Difficulty; category: QuestCategory | null; xp_reward: number;
  repeat: 'once' | 'weekly' | 'monthly' | 'yearly'; steps: QuestStep[]; due_day: Day | null;
  status: 'active' | 'completed' | 'abandoned'; created_at: string; completed_at: string | null;
}
/** Rascunho da IA ou da lista pronta: só vira quest quando a pessoa aceita. */
export interface QuestDraft {
  title: string; detail: string; difficulty: Difficulty; category: QuestCategory; repeat: QuestDto['repeat']; steps: string[]; due_day: Day;
  source: 'ai' | 'local'; ai_error?: string;
}
export interface ChallengeDto {
  id: string; slug: string; name?: string; total_days?: number; rules?: string[]; start_day: Day; status: 'active' | 'completed' | 'quit';
  days_completed: number; checks: Record<Day, boolean[]>; finished_at: string | null;
}
export interface RelapseDto { id: string; vice_id: string; at: string; ts: number; trigger: string; note: string; lesson: string; reviewed_at: string | null }
export interface ViceDto {
  id: string; name: string; clean_since: string; clean_since_ts: number; clean_days: number; best_streak_days: number; focus: boolean; plan: string;
  created_at: string; relapses: RelapseDto[];
}
export interface ChannelingDto {
  id: string; vice_id: string | null; at: string; ts: number; breathing_minutes: number; urge_before: number; urge_after: number;
  reason: string; action: string; note: string;
}
export interface EgoReflectionDto { day: Day; winner: EgoSide }

/* ---------- treinos e finanças ---------- */
export type ExerciseKind = 'weight' | 'cardio';
export interface ExerciseDto { name: string; kind: ExerciseKind; sets: number; reps: number; weight_kg: number; rir: number | null }
export interface WorkoutPlanDto { id: string; name: string; goal: string; duration_minutes: number | null; rest_seconds: number; exercises: ExerciseDto[] }
export interface WorkoutSetDto { exercise: string; weight_kg: number; reps: number; done: boolean }
export interface WorkoutSessionDto {
  id: string; plan_id: string | null; name: string; at: string; ts: number; day: Day; duration_minutes: number;
  sets: WorkoutSetDto[]; volume_kg: number;
}
export type EntryType = 'income' | 'expense';
export interface FinanceEntryDto { id: string; type: EntryType; amount: number; category: string; description: string; day: Day; recurring_id: string | null }
export interface RecurringDto {
  id: string; type: EntryType; amount: number; category: string; description: string; every: 'week' | 'month' | 'year'; start_day: Day; last_day: Day | null;
}
export interface SavingsGoalDto { id: string; name: string; target: number; saved: number; remaining: number; reached: boolean }

/* ---------- metas, semana e vision board ---------- */
export interface GoalMetric { unit: string; start: number | null; target: number | null; current: number | null; percent: number | null }
export type PlanField = 'obstacles' | 'short_term_benefits' | 'mid_term_benefits' | 'if_then_plan' | 'expected_feeling';
export type ActionStatus = 'todo' | 'doing' | 'done';
export interface GoalActionDto {
  id: string; goal_id: string; title: string; how: string; due_day: Day | null; status: ActionStatus; position: number; created_at: string; done_at: string | null;
}
export interface GoalSummary {
  id: string; title: string; area: LifeArea; area_label: string; why: string; target_date: Day | null; status: 'active' | 'achieved' | 'dropped';
  metric: GoalMetric; action_plan: Record<PlanField, string>; progress_percent: number; actions_done: number; actions_total: number;
  created_at: string; achieved_at: string | null;
}
export interface GoalDto extends GoalSummary {
  actions: GoalActionDto[]; habits: { id: string; label: string }[]; routine_blocks: RoutineBlockDto[]; notes: { id: string; title: string }[];
  /** cursos ligados a esta meta */
  courses: { id: string; title: string; done_at: string | null }[];
}
export interface WeeklyPlanDto {
  week_start: Day; priorities: string[]; focus: string;
  review: {
    /** como a pessoa está, de 1 (mal) a 5 (muito bem) */
    feeling: number | null;
    went_well: string; got_stuck: string; adjust: string;
    /** ids das metas que perderam o sentido */
    rethink: string[];
    reviewed_at: string | null;
  };
}
export interface VisionItemDto {
  id: string; kind: 'image' | 'quote' | 'text'; title: string; text: string; author: string; area: LifeArea;
  goal_id: string | null; year: number; position: number; image: string | null; created_at: string;
}

/* ---------- notas ---------- */
export type NoteLinkType = 'goal' | 'goal_action' | 'habit' | 'routine_block' | 'quest' | 'vice' | 'note' | 'vision_item' | 'course';
export interface NoteLink { type: NoteLinkType; id: string; label: string; screen?: string }
export interface NoteSummary {
  id: string; title: string; folder: string; tags: string[]; pinned: boolean; hidden: boolean; excerpt: string; words: number; links: number;
  source: string | null; created_at: string; updated_at: string;
}
export interface Note extends NoteSummary {
  body: string; linked_items: NoteLink[]; wiki_links: { title: string; note_id: string | null }[]; backlinks: { id: string; title: string; via: 'link' | 'wiki' }[];
}
export interface NoteFolders { total: number; folders: { name: string; count: number }[]; tags: { name: string; count: number }[] }
/** Pasta de notas .md que veio com o servidor e pode entrar de uma vez. */
export interface NoteBundle { name: string; files: number; imported: number }
export interface NoteGraph {
  nodes: { id: string; type: NoteLinkType; ref_id: string; label: string; folder?: string; screen?: string }[];
  edges: { from: string; to: string; kind: 'wiki' | 'link' }[];
}
export interface NoteImport { created: number; updated: number; total: number; note_ids: string[] }

/* ---------- vídeos ---------- */
export interface VideoDto {
  youtube_id: string; title: string; channel: string; channel_id: string; published_at: string; url: string; thumbnail: string;
  is_short: boolean; watched: boolean; watched_at: string | null; favorite: boolean; category?: string;
}
export interface VideoChannelDto { id: string; name: string; youtube_channel_id: string; url: string; last_fetched_at: string | null; last_error: string | null; videos: number }
export interface VideoCategoryDto { id: string; name: string; position: number; channels: VideoChannelDto[] }
export interface ShortDto extends VideoDto { seen: boolean }
/** Curso: um link para uma plataforma externa, guardado pela pessoa. */
export interface CourseLinkDto {
  id: string; title: string; url: string; platform: string; position: number;
  /** meta à qual o curso está ligado, ou null */
  goal_id: string | null; goal_title: string | null;
  /** concluído quando, ou null */
  done_at: string | null;
  /** certificado anexado (PDF ou imagem), ou null */
  certificate: { id: string; name: string; url: string } | null;
}
export interface ShortsSession {
  enabled: boolean; budget_minutes: number; cooldown_hours: number; remaining_seconds: number;
  locked: boolean; locked_until: string | null; unlock_in_minutes: number; deck?: ShortDto[];
}

/* ---------- o retrato completo e as escritas ---------- */
export interface StateDto {
  user: UserDto; settings: Settings; progress: Progress; today: Day; now: string; rules: Rules; catalog: Catalog; extensions: ExtensionDto[];
  xp_events: XpEvent[]; habits: HabitDto[]; habit_logs: HabitLog[]; combos: Day[]; diary: DiaryEntry[];
  quests: QuestDto[]; vices: ViceDto[]; routine_blocks: RoutineBlockDto[]; reminders: ReminderDto[];
  challenges: ChallengeDto[]; channelings: ChannelingDto[]; workout_plans: WorkoutPlanDto[];
  workout_sessions: WorkoutSessionDto[];
  finance: { entries: FinanceEntryDto[]; recurring: RecurringDto[]; savings_goals: SavingsGoalDto[] };
  ego_reflections: EgoReflectionDto[]; badges: BadgeDto[]; goals: GoalDto[]; weekly_plans: WeeklyPlanDto[];
  vision_items: VisionItemDto[];
}

/** Toda escrita devolve { data, effects }: o que mudou e o XP, as medalhas e o nível que vieram junto. */
export interface Effects {
  xp_events: { amount: number; reason: string; pillar: Pillar }[]; xp_delta: number;
  new_badges: { id: string; name: string; rarity: Rarity }[];
  level: number; total_xp: number; level_up: { from: number; to: number } | null;
}
export interface WriteResult<T = unknown> { data: T; effects?: Effects }

/* ---------- assistente ---------- */
export interface PersonaBrief { id: string; name: string; icon: string; deleted?: boolean }
export interface ConversationDto { id: string; title: string; persona: PersonaBrief | null; created_at: string; updated_at: string; last_message: string }
export interface AttachmentDto { id: string; name: string; mime: string; size: number; url: string }
export interface ToolUse { name: string; args?: { o_que?: string; tipo?: string; [arg: string]: unknown }; result?: string }
/** Item que o assistente criou na conversa (a tela mostra o atalho para ele). */
export interface CreatedItem { type: string; id?: string; label?: string; when?: string; screen?: string }
/** Frase pronta para falar: o texto e os fonemas que o servidor calculou. */
export interface SpokenSentence { text: string; ps?: string }
export interface MessageDto {
  id: string; role: 'user' | 'assistant'; content: string; created_at?: string;
  /** na resposta: o pedido que o cérebro local entendeu ('reminder', 'fallback'…), ou 'ai' / 'persona' */
  intent?: string;
  attachments?: AttachmentDto[]; tools?: ToolUse[]; suggestions?: string[]; created?: CreatedItem[];
  /** a conversa ficou longa e o começo virou um resumo */
  context?: { compacted?: boolean };
  /** resposta por voz: as frases com os fonemas */
  speech?: SpokenSentence[];
}
export interface AssistantInfo { ai_connected: boolean; model: string | null }
export interface AnswerDto { conversation_id: string; message: MessageDto; reply: MessageDto }
export interface Question { content: string; conversation_id?: string | null; persona_id?: string; voice?: boolean; attachment_ids?: string[]; interrupt?: boolean }
export type AnswerEvent =
  | { type: 'start' } | { type: 'ping' }
  /** a pergunta está guardada, nesta conversa: já dá para interromper */
  | { type: 'asked'; conversation_id: string }
  | ({ type: 'tool' } & ToolUse)
  | { type: 'done'; data: AnswerDto; effects: Effects }
  | { type: 'error'; error: { code: string; message: string } };
/* sem internet: o que o Companion guarda no aparelho */
export interface OfflineHabit { id: string; label: string; /** jeitos de dizer que fez, em inglês (a IA prepara antes) */ said: string[] }
export interface OfflineDay { day: Day; /** ids dos hábitos que vencem no dia */ due: string[]; done: string[]; blocks: { start: string; end: string; name: string }[] }
export interface OfflineDto {
  user_id: string; timezone: string; saved_at: string;
  habits: OfflineHabit[];
  /** quantos hábitos ainda não têm os jeitos de dizer: POST /api/assistant/offline/phrases */
  untaught: number;
  /** hoje e os próximos dias */
  days: OfflineDay[];
  reminders: { id: string; text: string; due_ts: number | null }[];
  actions: { title: string; goal: string; due_day: Day | null }[];
}
/** O que a pessoa fez sem internet. `id` é de quem manda: mandar de novo não repete. */
export type OfflineChange = { id: string; type: 'habit'; habit_id: string; day: Day } | { id: string; type: 'reminder'; text: string; said_at: number };
/** `already`: já estava feito. `refused`: não dá mais (hábito arquivado, dia antigo demais ou mudança que o Sigo não entendeu). */
export interface OfflineResult { id: string; status: 'applied' | 'already' | 'refused' }
export interface OfflineSync { results: OfflineResult[]; offline: OfflineDto }

export type RoteiroStart = { started: false } | { started: true; conversation: ConversationDto; message: MessageDto };

export type SourceKind = 'note' | 'folder' | 'tag';
export interface PersonaSource { kind: SourceKind; value: string; label?: string; folder?: string | null; missing?: boolean }
export interface PersonaKnowledge { notes: number; tokens: number; budget: number; mode: 'inline' | 'search'; private_skipped: number; list?: { id: string; title: string; folder: string; tokens: number }[] }
export interface PersonaDto extends PersonaBrief {
  template: string | null; prompt_preview?: string; prompt?: string; sources: PersonaSource[]; knowledge: PersonaKnowledge;
  created_at: string; updated_at: string;
}
export interface PersonaTemplate { key: string; name: string; icon: string; description: string; prompt: string; suggested_sources: PersonaSource[] }
export interface PersonaPreview { notes: { id: string; title: string; folder: string }[]; tokens: number; budget: number; mode: 'inline' | 'search'; private_skipped: number }
export interface PersonaInput { name: string; icon: string; prompt: string; sources: Pick<PersonaSource, 'kind' | 'value'>[]; template?: string | null }
