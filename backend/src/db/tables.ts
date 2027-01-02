// O tipo de cada linha do banco (o esquema está em schema.ts). db.ts usa este mapa para conferir nomes de tabela e coluna.
import type {
  ActionStatus, BlockCategory, Day, Difficulty, EgoSide, EntryType, ExerciseDto, Frequency, HabitType, LifeArea, Pillar, QuestCategory, QuestStep, WorkoutSetDto,
} from '../../../shared/api.types.ts';
import type { Every } from '../lib/dates.ts';

/** Coluna de texto com JSON dentro: json() grava e fromJson() abre, com o tipo certo. */
export type Json<T> = string & { readonly __json?: T };
export type Flag = 0 | 1;
/** epoch em milissegundos */
export type Timestamp = number;

interface Owned { id: string; user_id: string }

export interface UserTable { id: string; email: string; name: string; password_hash: string; settings: string; created_at: Timestamp; email_verified_at: Timestamp | null }
export interface ApiToken extends Owned {
  token_hash: string; name: string; kind: 'session' | 'api' | 'app'; created_at: Timestamp; last_used_at: Timestamp | null; expires_at: Timestamp | null; vault_until: Timestamp | null;
}
/** `app` não vai por e-mail: é o código com que outro app do ecossistema recebe a conta (app-login.service.ts) */
export type MailTokenKind = 'verify' | 'reset' | 'email' | 'app';
export interface MailToken extends Owned { kind: MailTokenKind; token_hash: string; email: string | null; created_at: Timestamp; expires_at: Timestamp; used_at: Timestamp | null }
/** Biometria de um aparelho (passkey). `credential_id` e `public_key` em base64url; a chave privada nunca sai do aparelho. */
export interface Passkey extends Owned {
  credential_id: string; public_key: string; counter: number; name: string; created_at: Timestamp; last_used_at: Timestamp | null; last_challenge_at: Timestamp;
}
export interface Media extends Owned { kind: 'avatar' | 'background' | 'vision' | 'chat' | 'certificate'; mime: string; data: Buffer; created_at: Timestamp; name: string | null }

export interface XpRow extends Owned { ts: Timestamp; day: Day; amount: number; reason: string; pillar: Pillar; ref: string | null }
export interface Badge { user_id: string; badge_id: string; earned_at: Timestamp }

export interface HabitRow extends Owned {
  label: string; description: string; frequency: Frequency; times_per_week: number | null; weekdays: Json<number[]>; every_n_days: number | null; on_date: Day | null;
  start_day: Day; type: HabitType; goal: number | null; unit: string; due_time: string | null; goal_id: string | null; archived: Flag; created_at: Timestamp;
  said: string | null;
}
export interface HabitLogRow { user_id: string; habit_id: string; day: Day; value: number; ts: Timestamp }
export interface Combo { user_id: string; day: Day }
export interface DiaryRow { user_id: string; day: Day; text: string; gratitude: Json<string[]>; milestone: string; emotions: Json<string[]>; updated_at: Timestamp }

export type QuestRepeat = 'once' | 'weekly' | 'monthly' | 'yearly';
export interface QuestRow extends Owned {
  title: string; detail: string; difficulty: Difficulty; category: QuestCategory | null; repeat: QuestRepeat; steps: Json<QuestStep[]>; due_day: Day | null;
  status: 'active' | 'completed' | 'abandoned'; created_at: Timestamp; completed_at: Timestamp | null;
}
export interface ViceRow extends Owned { name: string; clean_since: Timestamp; best_streak: number; focus: Flag; created_at: Timestamp; plan: string }
export interface RelapseRow extends Owned {
  vice_id: string; ts: Timestamp; trigger: string; note: string; lesson: string; reviewed_at: Timestamp | null; prev_clean_since: Timestamp | null; prev_best: number | null;
}
export interface ChannelingRow extends Owned {
  ts: Timestamp; breathing_minutes: number; urge_before: number; urge_after: number; reason: string; action: string; note: string; vice_id: string | null;
}
export interface ReflectionRow { user_id: string; day: Day; winner: EgoSide }
export interface RoutineBlockRow extends Owned {
  name: string; start: string; end: string; category: BlockCategory; weekdays: Json<number[]>; goal_id: string | null; action_id: string | null;
}
export interface ChallengeRow extends Owned { slug: string; start_day: Day; status: 'active' | 'completed' | 'quit'; checks: Json<Record<Day, boolean[]>>; finished_at: Timestamp | null }

export interface WorkoutPlanRow extends Owned { name: string; goal: string; duration_minutes: number | null; rest_seconds: number; exercises: Json<ExerciseDto[]> }
export interface WorkoutSessionRow extends Owned { plan_id: string | null; name: string; ts: Timestamp; day: Day; duration_minutes: number; sets: Json<WorkoutSetDto[]>; volume_kg: number }

export interface FinanceEntryRow extends Owned { type: EntryType; amount: number; category: string; description: string; day: Day; recurring_id: string | null }
export interface RecurringRow extends Owned { type: EntryType; amount: number; category: string; description: string; every: Every; start_day: Day; last_day: Day | null }
export interface SavingsRow extends Owned { name: string; target: number; saved: number }

export interface GoalRow extends Owned {
  title: string; area: LifeArea; why: string; target_date: Day | null; metric_unit: string; metric_start: number | null; metric_target: number | null; metric_current: number | null;
  obstacles: string; short_term_benefits: string; mid_term_benefits: string; if_then_plan: string; expected_feeling: string;
  status: 'active' | 'achieved' | 'dropped'; created_at: Timestamp; achieved_at: Timestamp | null;
}
export interface GoalActionRow extends Owned {
  goal_id: string; title: string; how: string; due_day: Day | null; status: ActionStatus; position: number; created_at: Timestamp; done_at: Timestamp | null;
}
export interface WeeklyPlanRow {
  user_id: string; week_start: Day; priorities: Json<string[]>; focus: string; went_well: string; got_stuck: string; adjust: string; reviewed_at: Timestamp | null;
  feeling: number | null; rethink: Json<string[]>;
}
export interface VisionRow extends Owned {
  kind: 'image' | 'quote' | 'text'; title: string; text: string; author: string; media_id: string | null; image_url: string | null; area: LifeArea; goal_id: string | null;
  year: number; position: number; created_at: Timestamp;
}

export interface VideoCategoryRow extends Owned { name: string; position: number }
export interface CourseLinkRow extends Owned { title: string; url: string; platform: string; position: number; created_at: Timestamp; login: string | null; password: string | null; goal_id: string | null; done_at: Timestamp | null; certificate_id: string | null }
export interface VideoChannelRow extends Owned { category_id: string; name: string; youtube_channel_id: string; last_fetched_at: Timestamp | null; last_error: string | null }
/** Guardado pelo link, sem canal. */
export interface SavedVideoRow { user_id: string; youtube_id: string; title: string; channel_name: string; added_at: Timestamp; watched_at: Timestamp | null; favorite_at: Timestamp | null }
export interface VideoRow {
  user_id: string; youtube_id: string; channel_id: string; title: string; channel_name: string; published_at: string; is_short: Flag; watched_at: Timestamp | null; favorite_at: Timestamp | null;
}

export interface NoteRow extends Owned {
  title: string; body: string; folder: string; tags: Json<string[]>; pinned: Flag; source: string | null; source_id: string | null; created_at: Timestamp; updated_at: Timestamp; hidden: Flag;
}
export type LinkType = 'goal' | 'goal_action' | 'habit' | 'routine_block' | 'quest' | 'vice' | 'note' | 'vision_item' | 'course';
export interface NoteLinkRow { user_id: string; note_id: string; target_type: LinkType; target_id: string }

export interface ReminderRow extends Owned { text: string; due_at: Timestamp | null; source: string; created_at: Timestamp; notified_at: Timestamp | null; done_at: Timestamp | null }
export interface ConversationRow extends Owned { title: string; created_at: Timestamp; updated_at: Timestamp; summary: string | null; summary_until: Timestamp | null; persona_id: string | null }
export interface MessageRow extends Owned { conversation_id: string; role: 'user' | 'assistant'; content: string; meta: string; created_at: Timestamp }
export interface PersonaRow extends Owned { name: string; icon: string; prompt: string; template: string | null; created_at: Timestamp; updated_at: Timestamp }
export interface PersonaSourceRow { persona_id: string; user_id: string; kind: 'note' | 'folder' | 'tag'; value: string }

export interface Tables {
  users: UserTable; api_tokens: ApiToken; auth_tokens: MailToken; passkeys: Passkey; media: Media;
  xp_events: XpRow; badges: Badge;
  habits: HabitRow; habit_logs: HabitLogRow; combos: Combo; diary_entries: DiaryRow; quests: QuestRow;
  vices: ViceRow; relapses: RelapseRow; channelings: ChannelingRow; ego_reflections: ReflectionRow;
  routine_blocks: RoutineBlockRow; challenges: ChallengeRow; workout_plans: WorkoutPlanRow; workout_sessions: WorkoutSessionRow;
  finance_entries: FinanceEntryRow; finance_recurring: RecurringRow; savings_goals: SavingsRow;
  goals: GoalRow; goal_actions: GoalActionRow; weekly_plans: WeeklyPlanRow; vision_items: VisionRow;
  video_categories: VideoCategoryRow; video_channels: VideoChannelRow; videos: VideoRow; saved_videos: SavedVideoRow; course_links: CourseLinkRow;
  notes: NoteRow; note_links: NoteLinkRow; reminders: ReminderRow;
  chat_conversations: ConversationRow; chat_messages: MessageRow; personas: PersonaRow; persona_sources: PersonaSourceRow;
}
export type Table = keyof Tables;
/** Tabelas em que cada linha tem id e dono. */
export type OwnedTable = { [T in Table]: Tables[T] extends Owned ? T : never }[Table];

/** O que a pessoa tem no app, filho antes do pai: exportar, importar (na ordem inversa) e apagar tudo. */
export const USER_TABLES = [
  'persona_sources', 'personas', 'chat_messages', 'chat_conversations', 'reminders', 'xp_events', 'habit_logs', 'habits', 'combos', 'diary_entries', 'quests',
  'relapses', 'vices', 'routine_blocks', 'challenges', 'channelings', 'workout_sessions', 'workout_plans', 'finance_entries', 'finance_recurring', 'savings_goals',
  'ego_reflections', 'badges', 'note_links', 'notes', 'goal_actions', 'goals', 'weekly_plans', 'vision_items', 'course_links', 'saved_videos', 'videos', 'video_channels', 'video_categories', 'media',
] as const satisfies Table[];
