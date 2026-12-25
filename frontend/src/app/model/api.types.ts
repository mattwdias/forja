/** Formato do JSON da API (GET /api/state e rotas de escrita). Os nomes são os mesmos do servidor. */

export type Day = string; // 'AAAA-MM-DD'
export type Difficulty = 'easy' | 'normal' | 'hard' | 'legendary';
export type Frequency = 'daily' | 'times_per_week' | 'weekdays' | 'every_n_days' | 'once' | 'on_date';
export type HabitType = 'check' | 'number' | 'minutes';
export type Pillar = 'basics' | 'mind' | 'quests' | 'channeling' | 'egos' | 'workout' | 'challenge' | 'goals' | 'system';
export type BlockCategory = 'work' | 'exercise' | 'study' | 'leisure' | 'routine' | 'other';
export type EgoSide = 'good' | 'bad';
export type LifeArea = 'health' | 'career' | 'finance' | 'relationships' | 'mind' | 'learning' | 'leisure' | 'spirituality' | 'personal';

export interface UserDto { id: string; email: string; name: string; email_verified: boolean; created_at: string }
export interface Identity { who_i_am: string; i_sustain: string[]; i_reject: string[] }
export interface Emotions { cultivate: string[]; observe: string[]; reduce: string[] }
export interface MusicTrack { video_id: string; title: string; artist: string }
export interface MusicSettings { enabled: boolean; volume: number; tracks: MusicTrack[] }
export interface ShortsSettings { enabled: boolean; minutes: number; cooldown_hours: number; deck_size: number }

export interface Settings {
  timezone: string; accent_color: string; background_preset: string; background_dim: number;
  avatar_url: string | null; background_url: string | null; sounds_enabled: boolean; paper_diary: boolean;
  good_ego_name: string; bad_ego_name: string; good_ego_profile: string; bad_ego_profile: string;
  city: string; identity: Identity; emotions: Emotions; modules: Record<string, boolean>;
  music: MusicSettings; shorts: ShortsSettings; tips_seen: Record<string, boolean>;
  onboarded: boolean; start_day: Day;
}

export interface Progress {
  level: number; xp_in_level: number; xp_for_next_level: number; percent: number; total: number;
  prestige: number; streak: { current: number; best: number; shields: number; shield_max: number };
}

export interface Rules {
  habit_checked: number; daily_combo: number; diary_written: number; first_channeling_of_day: number;
  ego_reflection: number; relapse_reviewed: number; workout_logged: number; challenge_day_completed: number;
  challenge_completed: number; quest_completed: Record<Difficulty, number>; relapse: number;
  checklist_incomplete: number; streak_lost: number; diary_missed: number; quest_abandoned: number;
  daily_loss_cap: number; shield_every_days: number; shield_max: number; prestige_level: number;
  prestige_max: number; weekly_review: number; max_weekly_priorities: number;
}

export interface ModuleDto { id: string; name: string; description: string; core: boolean }
export interface ModulePreset { name: string; description: string; on: string[] }
export interface ChallengeDef { slug: string; name: string; days: number; description: string; rules: string[] }
export interface Catalog {
  modules: ModuleDto[]; module_presets: Record<string, ModulePreset>; challenges: ChallengeDef[];
  channeling_actions: string[]; finance_categories: string[]; quest_categories: Record<string, [string, ...string[]]>;
  life_areas: Record<LifeArea, string>;
}

export interface XpEvent { id: string; ts: number; day: Day; amount: number; reason: string; pillar: Pillar; ref: string | null }
export interface HabitDto {
  id: string; label: string; description: string; frequency: Frequency; times_per_week: number | null;
  weekdays: number[]; every_n_days: number | null; on_date: Day | null; start_day: Day; type: HabitType;
  goal: number | null; unit: string; due_time: string; goal_id: string | null; archived: boolean; created_at: number;
}
export interface HabitLog { habit_id: string; day: Day; value: number }
export interface DiaryEntry { day: Day; text: string; gratitude: string[]; milestone: string; emotions: string[]; updated_at: string }
export interface QuestStep { title: string; done: boolean }
export interface QuestDto {
  id: string; title: string; detail: string; difficulty: Difficulty; category: string | null; xp_reward: number;
  repeat: 'once' | 'weekly' | 'monthly' | 'yearly'; steps: QuestStep[]; due_day: Day | null;
  status: 'active' | 'completed' | 'abandoned'; created_at: string; completed_at: string | null;
}
export interface RelapseDto { id: string; ts: number; trigger: string; note: string; lesson: string; reviewed_at: string | null }
export interface ViceDto {
  id: string; name: string; clean_since_ts: number; best_streak_days: number; focus: boolean; plan: string;
  created_at: string; relapses: RelapseDto[];
}
export interface RoutineBlockDto {
  id: string; name: string; start: string; end: string; category: BlockCategory; weekdays: number[];
  goal_id: string | null; action_id: string | null;
}
export interface ReminderDto {
  id: string; text: string; when: string; overdue: boolean; due_at: string | null; notified_at: string | null; done_at: string | null;
}
export interface ChallengeDto {
  id: string; slug: string; start_day: Day; status: 'active' | 'completed' | 'quit'; checks: Record<Day, boolean[]>;
}
export interface ChannelingDto {
  id: string; vice_id: string | null; ts: number; breathing_minutes: number; urge_before: number; urge_after: number;
  reason: string; action: string; note: string;
}
export type ExerciseKind = 'weight' | 'cardio';
export interface ExerciseDto { name: string; kind: ExerciseKind; sets: number; reps: number; weight_kg: number; rir: number | null }
export interface WorkoutPlanDto { id: string; name: string; goal: string; duration_minutes: number | null; rest_seconds: number; exercises: ExerciseDto[] }
export interface WorkoutSetDto { exercise: string; weight_kg: number; reps: number; done: boolean }
export interface WorkoutSessionDto {
  id: string; plan_id: string | null; name: string; ts: number; day: Day; duration_minutes: number;
  sets: WorkoutSetDto[]; volume_kg: number;
}
export type EntryType = 'income' | 'expense';
export interface FinanceEntryDto { id: string; type: EntryType; amount: number; category: string; description: string; day: Day; recurring_id: string | null }
export interface RecurringDto { id: string; type: EntryType; amount: number; category: string; description: string; every: 'week' | 'month' | 'year' }
export interface SavingsGoalDto { id: string; name: string; target: number; saved: number }
export interface EgoReflectionDto { day: Day; winner: EgoSide }
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';
export interface BadgeDto { id: string; name: string; description: string; category: string; rarity: Rarity; earned: boolean }

export interface GoalMetric { unit: string; start: number | null; target: number | null; current: number | null }
export type PlanField = 'obstacles' | 'short_term_benefits' | 'mid_term_benefits' | 'if_then_plan' | 'expected_feeling';
export type ActionStatus = 'todo' | 'doing' | 'done';
export interface GoalActionDto { id: string; title: string; how: string; due_day: Day | null; status: ActionStatus }
export interface GoalDto {
  id: string; title: string; area: LifeArea; why: string; target_date: Day | null; status: 'active' | 'achieved' | 'dropped';
  metric: GoalMetric; action_plan: Partial<Record<PlanField, string>>; progress_percent: number;
  actions_done: number; actions_total: number; actions: GoalActionDto[];
  habits: { id: string; label: string }[]; routine_blocks: { id: string; name: string; weekdays: number[]; start: string }[];
  notes: { id: string; title: string }[]; created_at: string;
}
export interface WeeklyPlanDto {
  week_start: Day; priorities: string[]; focus: string; review: { reviewed_at?: string | null };
}
export interface VisionItemDto {
  id: string; kind: 'image' | 'quote' | 'text'; title: string; text: string; author: string; area: LifeArea;
  goal_id: string | null; year: number; position: number; image: string | null;
}

export interface StateDto {
  user: UserDto; settings: Settings; progress: Progress; today: Day; rules: Rules; catalog: Catalog;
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
  xp_events: { amount: number; reason: string }[]; xp_delta: number;
  new_badges: { name: string }[]; level_up: { from: number; to: number } | null;
}
export interface WriteResult<T = unknown> { data: T; effects?: Effects }
