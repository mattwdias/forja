import type {
  ChallengeDef, ChallengeDto, Day, DiaryEntry, EgoSide, Emotions, GoalDto, HabitDto, HabitLog, ReminderDto, RoutineBlockDto, StateDto, ViceDto, VisionItemDto, WeeklyPlanDto, XpEvent,
} from './api.types';
import { addDays, dayOfTimestamp, daysBetween, daysSince, minutesOf, timeOf, today, weekdayOf, weekStart } from '../core/dates';
import { sum } from '../core/format';
import { toMissions } from '../core/missions';

export interface DaySummary { gained: number; lost: number; net: number; events: XpEvent[] }
export interface DayStatus { due: HabitDto[]; done: number; total: number; left: number; empty: boolean }
export interface EgoVote { side: EgoSide; ts: number; what: string }
export interface EmotionCount { name: string; count: number; color: string }

const EMOTION_COLOR: Record<keyof Emotions, string> = { cultivate: 'var(--good)', observe: 'var(--warn)', reduce: 'var(--bad)' };
/** Pilares que contam como voto do lado forte. */
const VOTING_PILLARS = ['basics', 'mind', 'quests', 'channeling', 'workout', 'challenge'];
/** O que só existe no jogo: não é algo que a pessoa fez. */
const GAME_ONLY = /^(Combo do dia|Checklist incompleto|Sequência zerada|Diário não escrito)/;
/** Telas do núcleo: não desligam. */
const CORE_MODULES = ['dashboard', 'identity', 'checklist', 'vision-board', 'goals', 'routine', 'profile'];

/**
 * Retrato dos dados da pessoa, como veio de GET /api/state, com as contas que as telas fazem em cima dele.
 * É só leitura: quem aplica regras e soma XP é o servidor, e cada mudança traz um retrato novo.
 */
export class LifeState {
  get user() { return this.dto.user; }
  get settings() { return this.dto.settings; }
  get progress() { return this.dto.progress; }
  get rules() { return this.dto.rules; }
  get catalog() { return this.dto.catalog; }
  get extensions() { return this.dto.extensions; }
  get quests() { return this.dto.quests; }
  get vices() { return this.dto.vices; }
  get blocks() { return this.dto.routine_blocks; }
  get goals() { return this.dto.goals; }
  get channelings() { return this.dto.channelings; }
  get plans() { return this.dto.workout_plans; }
  get sessions() { return this.dto.workout_sessions; }
  get finance() { return this.dto.finance; }
  get badges() { return this.dto.badges; }
  get vision() { return this.dto.vision_items; }
  get weeks() { return this.dto.weekly_plans; }
  get xp() { return this.dto.xp_events; }

  readonly habits: HabitDto[];
  readonly diary: Map<Day, DiaryEntry>;
  readonly reflections: Map<Day, EgoSide>;
  readonly combos: Set<Day>;
  private readonly logs: Map<string, number>;
  private readonly xpByDay: Map<Day, XpEvent[]>;

  constructor(private readonly dto: StateDto) {
    this.habits = dto.habits.filter(habit => !habit.archived);
    this.diary = new Map(dto.diary.map(entry => [entry.day, entry]));
    this.reflections = new Map(dto.ego_reflections.map(reflection => [reflection.day, reflection.winner]));
    this.combos = new Set(dto.combos);
    this.logs = new Map(dto.habit_logs.map(log => [logKey(log), log.value]));
    this.xpByDay = groupByDay(dto.xp_events);
  }

  withReminders(reminders: ReminderDto[]): LifeState { return new LifeState({ ...this.dto, reminders }); }

  /* ---------- pessoa e módulos ---------- */
  get firstName(): string { return (this.user.name || 'você').split(' ')[0]; }
  egoName(side: EgoSide): string { return side === 'good' ? this.settings.good_ego_name || 'Titã' : this.settings.bad_ego_name || 'Sombra'; }
  egoProfile(side: EgoSide): string { return (side === 'good' ? this.settings.good_ego_profile : this.settings.bad_ego_profile) || ''; }
  isOn(module: string): boolean { return CORE_MODULES.includes(module) || this.settings.modules?.[module] !== false; }
  /** XP, nível, medalhas, combo e escudos aparecem? Desligada, os ganhos continuam contando no servidor. */
  get gamified(): boolean { return this.settings.gamification; }
  /** Texto que fala de quest: sem gamificação, ela se chama missão. */
  named(text: string): string { return this.gamified ? text : toMissions(text); }
  get pendingReminders() { return this.dto.reminders.filter(reminder => !reminder.done_at); }

  /* ---------- hábitos ---------- */
  get weeklyHabits(): HabitDto[] { return this.habits.filter(habit => habit.frequency === 'times_per_week'); }
  get habitsDone(): number { return this.dto.habit_logs.length; }

  /** Vence neste dia? Hábito "X por semana" nunca vence num dia específico. */
  isDue(habit: HabitDto, day: Day): boolean {
    const age = daysBetween(habit.start_day, day);
    if (age < 0) return false;
    switch (habit.frequency) {
      case 'daily': return true;
      case 'weekdays': return habit.weekdays.includes(weekdayOf(day));
      case 'every_n_days': return age % (habit.every_n_days || 1) === 0;
      case 'once': return age === 0;
      case 'on_date': return habit.on_date === day;
      default: return false;
    }
  }
  amount(habit: HabitDto, day: Day): number { return this.logs.get(logKey({ habit_id: habit.id, day })) ?? 0; }
  isDone(habit: HabitDto, day: Day): boolean {
    const amount = this.amount(habit, day);
    return habit.type === 'check' ? !!amount : amount >= (habit.goal || 1);
  }
  isLate(habit: HabitDto): boolean {
    const now = today();
    return !!habit.due_time && this.isDue(habit, now) && !this.isDone(habit, now) && timeOf() > habit.due_time;
  }
  /** Quantas vezes foi feito na semana do dia, até o dia. */
  weekCount(habit: HabitDto, day: Day): number {
    const start = weekStart(day);
    return Array.from({ length: 7 }, (_, i) => addDays(start, i)).filter(d => d <= day && this.isDone(habit, d)).length;
  }
  dayStatus(day: Day): DayStatus {
    const due = this.habits.filter(habit => this.isDue(habit, day)), done = due.filter(habit => this.isDone(habit, day)).length;
    return { due, done, total: due.length, left: due.length - done, empty: due.length === 0 };
  }

  /* ---------- XP ---------- */
  dayXp(day: Day): DaySummary {
    const events = this.xpByDay.get(day) ?? [];
    const gained = sum(events.filter(e => e.amount > 0).map(e => e.amount)), lost = -sum(events.filter(e => e.amount < 0).map(e => e.amount));
    return { gained, lost, net: gained - lost, events };
  }
  /** O que a pessoa fez ou registrou, sem o que é só do jogo. */
  get allDid(): XpEvent[] { return this.xp.filter(isDeed); }
  did(day: Day): XpEvent[] { return (this.xpByDay.get(day) ?? []).filter(isDeed); }
  /** "Quest: correr 5 km" vira "Missão: correr 5 km" sem gamificação; o título é da pessoa e não muda. O Fluir já se chamou Canalização. */
  reasonOf({ reason }: XpEvent): string { return reason === 'Canalização' ? 'Fluir' : reason.replace(/^Quest\b/, quest => this.named(quest)); }
  /** Quantas coisas boas ela fez no dia. */
  doneCount(day: Day): number { return this.did(day).filter(event => event.amount > 0).length; }
  get activeDays(): number { return new Set([...this.xpByDay.keys(), ...this.diary.keys()]).size; }

  /* ---------- egos ---------- */
  votes(day: Day = today()): { list: EgoVote[]; good: number; bad: number } {
    const list: EgoVote[] = this.dayXp(day).events
      .filter(e => e.amount > 0 && VOTING_PILLARS.includes(e.pillar) && !/combo/i.test(e.reason))
      .map(e => ({ side: 'good', ts: e.ts, what: this.reasonOf(e) }));
    for (const vice of this.vices)
      for (const relapse of vice.relapses)
        if (dayOfTimestamp(relapse.ts) === day) list.push({ side: 'bad', ts: relapse.ts, what: 'Recaída: ' + vice.name });
    list.sort((a, b) => a.ts - b.ts);
    const good = list.filter(vote => vote.side === 'good').length;
    return { list, good, bad: list.length - good };
  }

  /* ---------- vícios ---------- */
  get focusedVice(): ViceDto | undefined { return this.vices.find(vice => vice.focus) ?? this.vices[0]; }
  get bestClean(): number { return Math.max(0, ...this.vices.map(vice => Math.max(vice.best_streak_days || 0, daysSince(vice.clean_since_ts)))); }

  /* ---------- rotina ---------- */
  blocksOn(weekday: number): RoutineBlockDto[] {
    return this.blocks.filter(block => block.weekdays.includes(weekday)).sort((a, b) => a.start.localeCompare(b.start));
  }
  currentBlock(): RoutineBlockDto | undefined {
    const now = minutesOf(timeOf());
    return this.blocksOn(weekdayOf(today())).find(block => minutesOf(block.start) <= now && now < minutesOf(block.end));
  }

  /* ---------- metas ---------- */
  goal(id: string | null | undefined): GoalDto | undefined { return this.goals.find(goal => goal.id === id); }
  get activeGoals(): GoalDto[] { return this.goals.filter(goal => goal.status === 'active'); }

  /** A última revisão, se foi desta semana ou da passada: depois disso, o que ela disse já pode ter mudado. */
  get lastReview(): WeeklyPlanDto | undefined {
    const since = addDays(weekStart(today()), -7);
    return this.weeks.filter(plan => plan.review.reviewed_at && plan.week_start >= since).sort((a, b) => b.week_start.localeCompare(a.week_start))[0];
  }

  /* ---------- emoções do diário ---------- */
  /** Quantos dias cada emoção foi marcada entre duas datas, da mais marcada para a menos. */
  emotionsBetween(from: Day, until: Day): EmotionCount[] {
    const counts = new Map<string, number>(), groups = Object.entries(this.settings.emotions) as [keyof Emotions, string[]][];
    for (const [day, { emotions }] of this.diary) if (day >= from && day <= until) for (const name of emotions) counts.set(name, (counts.get(name) ?? 0) + 1);
    const colorOf = (name: string) => { const group = groups.find(([, names]) => names.includes(name)); return group ? EMOTION_COLOR[group[0]] : 'var(--muted)'; };
    return [...counts].map(([name, count]) => ({ name, count, color: colorOf(name) })).sort((a, b) => b.count - a.count);
  }

  /** O quadro de um ano, na ordem que a pessoa deu. */
  visionOf(year: number): VisionItemDto[] { return this.dto.vision_items.filter(item => item.year === year).sort((a, b) => a.position - b.position); }

  /* ---------- desafios ---------- */
  get challenge(): ChallengeDto | undefined { return this.dto.challenges.find(challenge => challenge.status === 'active'); }
  challengeDef(slug: string): ChallengeDef | undefined { return this.catalog.challenges.find(def => def.slug === slug); }
  get challengesWon(): string[] { return this.dto.challenges.filter(challenge => challenge.status === 'completed').map(challenge => challenge.slug); }
}

const isDeed = (event: XpEvent) => !GAME_ONLY.test(event.reason);
const logKey = (log: Pick<HabitLog, 'habit_id' | 'day'>) => `${log.day}/${log.habit_id}`;
function groupByDay(events: XpEvent[]): Map<Day, XpEvent[]> {
  const days = new Map<Day, XpEvent[]>();
  for (const event of events) days.set(event.day, [...(days.get(event.day) ?? []), event]);
  return days;
}
export const blockMinutes = (block: { start: string; end: string }) => Math.max(0, minutesOf(block.end) - minutesOf(block.start));
