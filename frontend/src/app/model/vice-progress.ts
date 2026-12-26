import { addDays, dayOfTimestamp, daysSince, DAY_MS, pad, timeOf, timeOfTimestamp, today, weekStart } from '../core/dates';
import type { IconName } from '../ui/icon/icons';
import type { ChannelingDto, Day, RelapseDto, ViceDto } from './api.types';

export interface Milestone { days: number; icon: IconName; label: string }
export const MILESTONES: Milestone[] = [
  { days: 7, icon: 'link', label: '7' }, { days: 30, icon: 'flame', label: '30' }, { days: 60, icon: 'medal', label: '60' },
  { days: 100, icon: 'crown', label: '100' }, { days: 180, icon: 'gem', label: '180' }, { days: 365, icon: 'trophy', label: '1 ano' },
];
export const milestoneText = (milestone: Milestone) => (milestone.days === 365 ? milestone.label : `${milestone.days} dias`);
export const TRIGGERS = ['Ansiedade', 'Tédio', 'Frustração', 'Solidão', 'Estresse', 'Cansaço', 'Ambiente', 'Outro'];

/** cur = sequência de agora, ok = limpo antes dela, bad = recaída, fut = ainda não chegou, none = antes de rastrear. */
export type DayLook = 'cur' | 'ok' | 'bad' | 'fut' | 'none';
export interface CleanDay { day: Day; look: DayLook; /** emenda com o dia anterior da mesma semana */ joined: boolean }

const WINDOW_MS = 30 * DAY_MS, REVIEW_MS = DAY_MS, WEEKS = 5;
const hourOf = (time: string) => { const [h, m] = time.split(':').map(Number); return h + m / 60; };

/** As contas da tela de vícios em cima de um vício: sequência, marcos, calendário, gatilhos e horários. */
export class ViceProgress {
  readonly days: number;
  readonly best: number;
  readonly next: Milestone | undefined;

  constructor(readonly vice: ViceDto) {
    this.days = daysSince(vice.clean_since_ts);
    this.best = Math.max(vice.best_streak_days, this.days);
    this.next = MILESTONES.find(milestone => milestone.days > this.days);
  }

  get atRecord(): boolean { return this.days >= this.vice.best_streak_days; }
  get daysLeft(): number { return this.next ? this.next.days - this.days : 0; }
  get arrival(): Day { return addDays(today(), this.daysLeft); }
  /** De 0 a 1, até o próximo marco. */
  get ratio(): number { return this.next ? Math.min(1, this.days / this.next.days) : 1; }
  get lastRelapse(): RelapseDto | undefined { return this.vice.relapses.at(-1); }
  /** Recaída das últimas 24 h que ainda dá para revisar. */
  get toReview(): RelapseDto | undefined { return this.vice.relapses.find(relapse => !relapse.reviewed_at && Date.now() - relapse.ts < REVIEW_MS); }
  get recentLosses(): number { return this.vice.relapses.filter(relapse => relapse.ts >= Date.now() - WINDOW_MS).length; }

  /** "mais 3 h 04 min 09 s": o pedaço do dia que ainda não virou um dia inteiro. */
  clock(now: number): string {
    const seconds = Math.floor((Math.max(0, now - this.vice.clean_since_ts) % DAY_MS) / 1000);
    return `mais ${Math.floor(seconds / 3600)} h ${pad(Math.floor(seconds % 3600 / 60))} min ${pad(seconds % 60)} s`;
  }

  /** Vontades vencidas no Fluir nos últimos 30 dias. Com um vício só, as que não dizem de qual são contam para ele. */
  recentWins(channelings: ChannelingDto[], onlyVice: boolean): ChannelingDto[] {
    const since = Date.now() - WINDOW_MS;
    return channelings.filter(one => one.ts >= since && (one.vice_id === this.vice.id || (onlyVice && !one.vice_id)));
  }

  /** Cinco semanas, de segunda a domingo, terminando na semana de hoje. */
  lastFiveWeeks(): { days: CleanDay[]; tracked: number; clean: number } {
    const now = today(), start = addDays(weekStart(now), -7 * (WEEKS - 1));
    const since = dayOfTimestamp(this.vice.clean_since_ts), created = Date.parse(this.vice.created_at) || this.vice.clean_since_ts;
    const trackedSince = dayOfTimestamp(Math.min(created, this.vice.clean_since_ts));
    const relapsed = new Set(this.vice.relapses.map(relapse => dayOfTimestamp(relapse.ts)));
    const look = (day: Day): DayLook => (day > now ? 'fut' : day < trackedSince ? 'none' : relapsed.has(day) ? 'bad' : day >= since ? 'cur' : 'ok');
    const days = Array.from({ length: 7 * WEEKS }, (_, i) => ({ day: addDays(start, i), look: look(addDays(start, i)), joined: false }));
    days.forEach((day, i) => { day.joined = i % 7 > 0 && (day.look === 'cur' || day.look === 'ok') && days[i - 1].look === day.look; });
    const tracked = days.filter(day => day.look !== 'fut' && day.look !== 'none');
    return { days, tracked: tracked.length, clean: tracked.filter(day => day.look !== 'bad').length };
  }

  /** O que puxou cada recaída, do mais comum para o menos. */
  get triggers(): { name: string; count: number }[] {
    const counts = new Map<string, number>();
    for (const { trigger } of this.vice.relapses) counts.set(trigger || 'Sem gatilho', (counts.get(trigger || 'Sem gatilho') ?? 0) + 1);
    return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
  }

  get relapseHours(): number[] { return this.vice.relapses.map(relapse => hourOf(timeOfTimestamp(relapse.ts))); }
  /** Janela de três horas em que as recaídas se repetem, a partir de três registradas. */
  get pattern(): string {
    const hours = this.relapseHours;
    if (hours.length < 3) return 'Sem padrão ainda';
    const inWindow = Array.from({ length: 24 }, (_, start) => hours.filter(hour => (hour - start + 24) % 24 < 3).length);
    const most = Math.max(...inWindow), start = inWindow.indexOf(most);
    return most >= 2 ? `Mais recaídas entre ${start}h e ${(start + 3) % 24}h` : 'Sem padrão ainda';
  }
}
export const hourNow = () => hourOf(timeOf());
